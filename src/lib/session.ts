import 'server-only'

import { cookies } from 'next/headers'

import { env } from './env'

/**
 * Sessions live in httpOnly cookies on the dashboard's own origin. Browser scripts can't read them, and the browser
 * never sends them to the backend: this app's server forwards the token (`JWT <token>` for an administrator's
 * Payload session, `Bearer rag_cs_…` for a client user's session, ADR-066).
 *
 * The two kinds use separate cookies, so signing in as one never touches the other.
 */

// In production the __Host- prefix makes the browser refuse the cookie unless it is Secure, host-only and path=/,
// so a sibling subdomain can't set or overwrite it. Plain http on localhost can't use the prefix.
const cookieName = (base: string) => (process.env.NODE_ENV === 'production' ? `__Host-${base}` : base)

function sessionCookie(base: string) {
  const name = cookieName(base)
  return {
    get: async (): Promise<string | null> => (await cookies()).get(name)?.value ?? null,
    /** Server actions and route handlers only (Next.js forbids setting cookies while rendering). */
    set: async (token: string, expiresAt: Date): Promise<void> => {
      ;(await cookies()).set(name, token, { httpOnly: true, secure: env().NODE_ENV === 'production', sameSite: 'strict', path: '/', expires: expiresAt })
    },
    /**
     * Expires the cookie with the same attributes it was set with. A bare delete() sends no `Secure`, and browsers
     * ignore a `__Host-` cookie without it, so in production the session would have survived sign-out (Phase 8 review).
     */
    clear: async (): Promise<void> => {
      ;(await cookies()).set(name, '', { httpOnly: true, secure: env().NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: 0 })
    },
  }
}

const admin = sessionCookie('rag_admin_session')
export const getSessionToken = admin.get
export const setSessionToken = admin.set
export const clearSessionToken = admin.clear

/** A client user's dashboard session (ADR-066). */
export const clientSession = sessionCookie('rag_client_session')
