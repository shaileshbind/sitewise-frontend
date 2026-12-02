'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'

import type { ActionState } from '@/app/(dashboard)/actions'
import type { LoginState } from '@/app/actions'
import { errorMessage } from '@/lib/api'
import { BackendError, backendFetch } from '@/lib/backend'
import { parseCreateKey, parseInvite, parseOrigins, parseOverlap, parseWidget, TEAM_ROW_ACTIONS, type TeamRowAction } from '@/lib/integrationForms'
import { portalLinkUrl } from '@/lib/links'
import { portalApi } from '@/lib/portal/api'
import { linkInfoSchema, sessionGrantSchema, type LinkInfo } from '@/lib/portal/schemas'
import { clientSession } from '@/lib/session'
import { visitorIp } from '@/lib/visitorIp'

/**
 * Client dashboard server actions (ADR-066). Like the admin ones: each checks its input, calls the backend from this
 * server with the client user's session, and returns an error or the result to show. Next.js refuses cross-origin
 * action calls. One-time keys and links go only to the component that asked; never into a URL, cookie or log.
 */

const websiteId = z.uuid()
const userId = z.uuid()
const numericId = z.string().regex(/^\d{1,18}$/)
const LINK_RE = /^rag_cl_[A-Za-z0-9_-]{43}$/
const BAD_LINK = 'This link is invalid, was already used or has expired. Ask for a new one.'
const INACTIVE = 'Your organisation’s account is not active. Contact your platform administrator.'
const field = (fd: FormData, name: string) => (fd.get(name) ?? '').toString()

async function run<T>(fn: () => Promise<T>, onOk: (r: T) => ActionState | Promise<ActionState>, revalidate?: string): Promise<ActionState> {
  try {
    const r = await fn()
    if (revalidate) revalidatePath(revalidate, 'layout')
    return await onOk(r)
  } catch (err) {
    // redirect() throws a control-flow error that must propagate.
    if (err && typeof err === 'object' && 'digest' in err) throw err
    return { error: errorMessage(err) }
  }
}

// --- sign-in, links, sign-out --------------------------------------------------------------------------------------

const credentialsSchema = z.object({ email: z.string().trim().email().max(320), password: z.string().min(1).max(1000) })

export async function portalLogin(_prev: LoginState, form: FormData): Promise<LoginState> {
  const parsed = credentialsSchema.safeParse({ email: form.get('email'), password: form.get('password') })
  if (!parsed.success) return { error: 'Enter your email address and password.' }
  try {
    const grant = await backendFetch('/api/portal/v1/auth/login', sessionGrantSchema, { method: 'POST', body: parsed.data, forwardedFor: await visitorIp() })
    await clientSession.set(grant.token, new Date(grant.expiresAt))
  } catch (err) {
    if (err instanceof BackendError && err.status === 429) return { error: 'Too many failed sign-in attempts. Wait 15 minutes and try again.' }
    if (err instanceof BackendError && err.status === 401) return { error: 'Email or password is incorrect, or the login is locked.' }
    if (err instanceof BackendError && err.code === 'client_inactive') return { error: INACTIVE }
    if (err instanceof BackendError && err.status === 503) return { error: 'The platform is not reachable right now. Try again shortly.' }
    return { error: 'Sign-in failed. Try again.' }
  }
  redirect('/portal')
}

export async function portalLogout(): Promise<void> {
  const token = await clientSession.get()
  // Ends the session on the backend too, so a copied cookie stops working. Best effort: the cookie goes regardless.
  if (token) await backendFetch('/api/portal/v1/auth/logout', z.unknown(), { method: 'POST', bearer: token, forwardedFor: await visitorIp() }).catch(() => {})
  await clientSession.clear()
  redirect('/portal/login')
}

function linkError(err: unknown): string {
  if (err instanceof BackendError && err.status === 404) return BAD_LINK
  if (err instanceof BackendError && err.status === 429) return 'Too many attempts. Wait 15 minutes and try again.'
  if (err instanceof BackendError && err.code === 'client_inactive') return INACTIVE
  return errorMessage(err)
}

/** What a link is for. The token comes from the link page's URL fragment, which never reached a server. */
export async function describeLinkAction(token: string): Promise<{ link?: LinkInfo; error?: string }> {
  if (typeof token !== 'string' || !LINK_RE.test(token)) return { error: BAD_LINK }
  try {
    return { link: (await backendFetch('/api/portal/v1/auth/link', linkInfoSchema, { method: 'POST', body: { token }, forwardedFor: await visitorIp() })).link }
  } catch (err) {
    return { error: linkError(err) }
  }
}

export type LinkFormState = { error?: string }

export async function acceptLinkAction(_prev: LinkFormState, fd: FormData): Promise<LinkFormState> {
  const token = field(fd, 'token')
  const password = (fd.get('password') ?? '').toString()
  const name = field(fd, 'name').trim()
  if (!LINK_RE.test(token)) return { error: BAD_LINK }
  if (password !== (fd.get('confirm') ?? '').toString()) return { error: 'The two passwords don’t match.' }
  if (password.length > 1000 || name.length > 200) return { error: 'That is too long.' }
  try {
    const grant = await backendFetch('/api/portal/v1/auth/link/use', sessionGrantSchema, {
      method: 'POST',
      body: { token, password, ...(name ? { name } : {}) },
      forwardedFor: await visitorIp(),
    })
    await clientSession.set(grant.token, new Date(grant.expiresAt))
  } catch (err) {
    // The password rules are the backend's; its message says what to change.
    if (err instanceof BackendError && err.status === 400) return { error: err.message }
    return { error: linkError(err) }
  }
  redirect('/portal')
}

// --- team (owners) -------------------------------------------------------------------------------------------------

const linkState = async (r: { user: { email: string }; link: { token: string; kind: 'invite' | 'reset'; expiresAt: string } }): Promise<ActionState> => ({
  ok: true,
  secret: await portalLinkUrl(r.link.token),
  secretLabel: `${r.link.kind === 'invite' ? 'Invitation' : 'Password reset'} link for ${r.user.email} (send it yourself; it works once, until ${new Date(r.link.expiresAt).toUTCString()})`,
})

export async function portalInviteAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { body, error } = parseInvite(fd)
  if (!body) return { error }
  return run(() => portalApi.invite(body), linkState, '/portal/team')
}

export async function portalTeamLinkAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = field(fd, 'userId')
  if (!userId.safeParse(user).success) return { error: 'Choose a login.' }
  return run(() => portalApi.teamLink(user), linkState, '/portal/team')
}

export async function portalTeamRowAction(user: string, action: TeamRowAction): Promise<void> {
  if (!userId.safeParse(user).success || !TEAM_ROW_ACTIONS.includes(action)) return
  if (action === 'make-owner' || action === 'make-member') await portalApi.teamAction(user, 'role', { role: action === 'make-owner' ? 'owner' : 'member' })
  else await portalApi.teamAction(user, action)
  revalidatePath('/portal/team')
}

// --- keys, origins, widget -----------------------------------------------------------------------------------------

const integration = (id: string) => `/portal/websites/${id}/integration`

export async function portalCreateKeyAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!websiteId.safeParse(id).success) return { error: 'Invalid website.' }
  const { body, error } = parseCreateKey(fd)
  if (!body) return { error }
  return run(
    () => portalApi.createKey(id, body),
    (r) => ({ ok: true, secret: r.secret, secretLabel: r.credential.kind === 'secret' ? 'New secret key' : 'New publishable key' }),
    integration(id),
  )
}

export async function portalRotateKeyAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const credentialId = field(fd, 'credentialId')
  if (!websiteId.safeParse(id).success) return { error: 'Invalid website.' }
  if (!numericId.safeParse(credentialId).success) return { error: 'Choose the key to rotate.' }
  const { body: hours, error } = parseOverlap(fd)
  if (hours === undefined) return { error }
  return run(
    () => portalApi.rotateKey(id, credentialId, hours),
    (r) => ({ ok: true, secret: r.secret, secretLabel: 'Replacement key', message: `The old key keeps working for ${hours} hours.` }),
    integration(id),
  )
}

export async function portalRevokeKeyAction(id: string, credentialId: string): Promise<void> {
  if (!websiteId.safeParse(id).success || !numericId.safeParse(credentialId).success) return
  await portalApi.revokeKey(id, credentialId)
  revalidatePath(integration(id))
}

export async function portalSaveOriginsAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!websiteId.safeParse(id).success) return { error: 'Invalid website.' }
  const { body: origins, error } = parseOrigins(fd)
  if (!origins) return { error }
  return run(() => portalApi.setOrigins(id, origins), (r) => ({ ok: true, message: `Saved ${r.website.allowedOrigins.length} origin(s).` }), integration(id))
}

export async function portalSaveWidgetAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!websiteId.safeParse(id).success) return { error: 'Invalid website.' }
  const { body, error } = parseWidget(fd)
  if (!body) return { error }
  return run(() => portalApi.setWidget(id, body), () => ({ ok: true, message: 'Widget settings saved. Sites pick them up on their next page load.' }), integration(id))
}

// --- account -------------------------------------------------------------------------------------------------------

export async function portalChangePasswordAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const currentPassword = (fd.get('currentPassword') ?? '').toString()
  const newPassword = (fd.get('newPassword') ?? '').toString()
  if (!currentPassword || !newPassword) return { error: 'Enter your current and your new password.' }
  if (newPassword !== (fd.get('confirm') ?? '').toString()) return { error: 'The two new passwords don’t match.' }
  if (currentPassword.length > 1000 || newPassword.length > 1000) return { error: 'That is too long.' }
  return run(
    () => portalApi.changePassword({ currentPassword, newPassword }),
    (r) => ({ ok: true, message: `Password changed.${r.sessionsEnded ? ` Signed out of ${r.sessionsEnded} other session(s).` : ''}` }),
  )
}

export async function portalEndOtherSessionsAction(_prev: ActionState): Promise<ActionState> {
  return run(
    () => portalApi.endOtherSessions(),
    (r) => ({ ok: true, message: r.sessionsEnded ? `Signed out of ${r.sessionsEnded} other session(s).` : 'There were no other sessions.' }),
  )
}
