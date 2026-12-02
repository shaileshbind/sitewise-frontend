'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'

import { BackendError, backendFetch, loginResponseSchema } from '@/lib/backend'
import { clearSessionToken, getSessionToken, setSessionToken } from '@/lib/session'
import { visitorIp } from '@/lib/visitorIp'

/** Server actions. Next.js rejects cross-origin action calls, so these can't be triggered from another site. */

export type LoginState = { error: string | null }

const credentialsSchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(1).max(1000),
})

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const parsed = credentialsSchema.safeParse({ email: form.get('email'), password: form.get('password') })
  if (!parsed.success) return { error: 'Enter your email address and password.' }

  try {
    const { token, exp } = await backendFetch('/api/users/login', loginResponseSchema, { method: 'POST', body: parsed.data, forwardedFor: await visitorIp() })
    await setSessionToken(token, new Date(exp * 1000))
  } catch (err) {
    if (err instanceof BackendError && err.status === 429) return { error: 'Too many sign-in attempts. Wait 15 minutes and try again.' }
    if (err instanceof BackendError && err.status === 401) return { error: 'Email or password is incorrect, or the account is locked.' }
    if (err instanceof BackendError && err.status === 503) return { error: 'The platform is not reachable right now. Try again shortly.' }
    return { error: 'Sign-in failed. Try again.' }
  }
  redirect('/')
}

export async function logout(): Promise<void> {
  const token = await getSessionToken()
  if (token) {
    // Ends the session on the backend too, so a copied token stops working. Best effort: the cookie goes regardless.
    await backendFetch('/api/users/logout', z.unknown(), { method: 'POST', token }).catch(() => {})
  }
  await clearSessionToken()
  redirect('/login')
}
