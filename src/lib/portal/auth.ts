import 'server-only'

import { redirect } from 'next/navigation'
import { cache } from 'react'

import { BackendError, backendFetch } from '../backend'
import { clientSession } from '../session'
import { visitorIp } from '../visitorIp'
import { meSchema, type Me } from './schemas'

export type ClientUser = Me & { token: string }

/**
 * The signed-in client user (ADR-066), checked against the backend once per request. No cookie, or a session that
 * ended (signed out, idle, expired, login disabled, client suspended), sends the visitor to the sign-in page.
 */
export const requireClientUser = cache(async (): Promise<ClientUser> => {
  const token = await clientSession.get()
  if (!token) redirect('/portal/login')
  try {
    return { ...(await backendFetch('/api/portal/v1/me', meSchema, { bearer: token, forwardedFor: await visitorIp() })), token }
  } catch (err) {
    if (err instanceof BackendError && (err.status === 401 || err.status === 403)) redirect('/portal/login?expired=1')
    throw err
  }
})
