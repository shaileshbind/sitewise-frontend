import 'server-only'

import { cookies } from 'next/headers'

import { env } from './env'

/**
 * The admin's Payload token lives in an httpOnly cookie on the dashboard's own origin. Browser scripts can't read it,
 * and the browser never sends it to the backend: this app's server forwards it as `Authorization: JWT <token>`.
 */

const COOKIE = 'rag_admin_session'

export async function getSessionToken(): Promise<string | null> {
  return (await cookies()).get(COOKIE)?.value ?? null
}

/** Server actions and route handlers only (Next.js forbids setting cookies while rendering). */
export async function setSessionToken(token: string, expiresAt: Date): Promise<void> {
  ;(await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: env().NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    expires: expiresAt,
  })
}

export async function clearSessionToken(): Promise<void> {
  ;(await cookies()).delete(COOKIE)
}
