import 'server-only'

import { redirect } from 'next/navigation'
import { cache } from 'react'

import { BackendError, backendFetch, meResponseSchema } from './backend'
import { getSessionToken } from './session'

export type Admin = { userId: string; email: string; token: string }

/**
 * The signed-in platform administrator, checked against the backend once per request. Anything else (no cookie,
 * expired or revoked session, missing role) sends the visitor to the login page.
 */
export const requireAdmin = cache(async (): Promise<Admin> => {
  const token = await getSessionToken()
  if (!token) redirect('/login')
  try {
    const { admin } = await backendFetch('/api/admin/v1/me', meResponseSchema, { token })
    return { userId: admin.userId, email: admin.email, token }
  } catch (err) {
    if (err instanceof BackendError && (err.status === 401 || err.status === 403)) redirect('/login?expired=1')
    throw err
  }
})
