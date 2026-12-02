import 'server-only'

import { redirect } from 'next/navigation'
import { z } from 'zod'

import { BackendError, backendFetch } from '../backend'
import { credentialSchema } from '../schemas'
import { visitorIp } from '../visitorIp'
import { requireClientUser } from './auth'
import * as s from './schemas'

/**
 * Typed calls to the backend's client dashboard API, made from this app's server with the signed-in client user's
 * session token. The browser never sees the token or the backend URL.
 */

type Method = 'GET' | 'POST' | 'PUT'

async function call<S extends z.ZodType>(method: Method, path: string, schema: S, body?: unknown): Promise<z.infer<S>> {
  const { token } = await requireClientUser()
  try {
    // The visitor's IP goes along: the backend's per-IP limits and the audit log use it.
    return await backendFetch(path, schema, { method, bearer: token, body, forwardedFor: await visitorIp() })
  } catch (err) {
    if (err instanceof BackendError && err.status === 401) redirect('/portal/login?expired=1')
    throw err
  }
}

const w = (websiteId: string) => `/api/portal/v1/websites/${encodeURIComponent(websiteId)}`
const qs = (params: Record<string, string | number | undefined>) => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v))
  const str = q.toString()
  return str ? `?${str}` : ''
}

export type TeamAction = 'link' | 'role' | 'enable' | 'disable' | 'remove' | 'end-sessions'

export const portalApi = {
  overview: () => call('GET', '/api/portal/v1/overview', s.overviewSchema),
  website: (id: string) => call('GET', w(id), s.websiteDetailSchema),
  pages: (id: string, q: { status?: string; q?: string; page?: number }) => call('GET', `${w(id)}/pages${qs({ ...q, pageSize: 25 })}`, s.pagesSchema),
  analytics: (id: string, days: number) => call('GET', `${w(id)}/analytics${qs({ days })}`, s.analyticsSchema),
  questions: (id: string, days: number) => call('GET', `${w(id)}/questions${qs({ days })}`, s.questionsSchema),

  keys: (id: string) => call('GET', `${w(id)}/credentials`, z.object({ items: z.array(s.keySchema) })).then((r) => r.items),
  createKey: (id: string, body: unknown) => call('POST', `${w(id)}/credentials`, z.object({ credential: s.keySchema, secret: z.string() }), body),
  rotateKey: (id: string, credentialId: string, overlapHours: number) =>
    call('POST', `${w(id)}/credentials/${encodeURIComponent(credentialId)}/rotate`, z.object({ credential: s.keySchema, secret: z.string() }), { overlapHours }),
  revokeKey: (id: string, credentialId: string) => call('POST', `${w(id)}/credentials/${encodeURIComponent(credentialId)}/revoke`, z.object({ credential: credentialSchema }), {}),
  setOrigins: (id: string, origins: string[]) => call('PUT', `${w(id)}/origins`, z.object({ website: s.portalWebsiteSchema }), { origins }),
  widget: (id: string) => call('GET', `${w(id)}/widget`, s.widgetSchema),
  setWidget: (id: string, body: unknown) => call('PUT', `${w(id)}/widget`, s.widgetSchema, body),

  team: () => call('GET', '/api/portal/v1/team', z.object({ items: z.array(s.clientUserSchema) })).then((r) => r.items),
  invite: (body: { email: string; name?: string; role: 'owner' | 'member' }) => call('POST', '/api/portal/v1/team', s.issuedLinkSchema, body),
  teamLink: (userId: string) => call('POST', `/api/portal/v1/team/${encodeURIComponent(userId)}/link`, s.issuedLinkSchema, {}),
  teamAction: (userId: string, action: Exclude<TeamAction, 'link'>, body: unknown = {}) =>
    call('POST', `/api/portal/v1/team/${encodeURIComponent(userId)}/${action}`, z.unknown(), body),

  changePassword: (body: { currentPassword: string; newPassword: string }) => call('POST', '/api/portal/v1/me/password', z.object({ sessionsEnded: z.number() }), body),
  endOtherSessions: () => call('POST', '/api/portal/v1/me/sessions/end-others', z.object({ sessionsEnded: z.number() }), {}),
}
