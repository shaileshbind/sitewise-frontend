import 'server-only'

import { cookies } from 'next/headers'

import { env } from './env'

/**
 * The admin's Payload token lives in an httpOnly cookie on the dashboard's own origin. Browser scripts can't read it,
 * and the browser never sends it to the backend: this app's server forwards it as `Authorization: JWT <token>`.
 */

// In production the __Host- prefix makes the browser refuse the cookie unless it is Secure, host-only and path=/,
// so a sibling subdomain can't set or overwrite it. Plain http on localhost can't use the prefix.
const COOKIE = process.env.NODE_ENV === 'production' ? '__Host-rag_admin_session' : 'rag_admin_session'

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

/**
 * Expires the cookie with the same attributes it was set with. A bare delete() sends no `Secure`, and browsers
 * ignore a `__Host-` cookie without it, so in production the session would have survived sign-out (Phase 8 review).
 */
export async function clearSessionToken(): Promise<void> {
  ;(await cookies()).set(COOKIE, '', { httpOnly: true, secure: env().NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: 0 })
}
