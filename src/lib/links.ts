import 'server-only'

import { headers } from 'next/headers'

import { env } from './env'

/**
 * The address of a one-time invitation or reset link (ADR-066). The token goes after `#`: browsers never send that
 * part to a server, so it stays out of request lines, proxy logs and Referer headers. The link page reads it in the
 * browser and posts it.
 */
export async function portalLinkUrl(token: string): Promise<string> {
  return `${await dashboardOrigin()}/portal/link#${token}`
}

/**
 * PUBLIC_DASHBOARD_URL when set. Otherwise the address the person creating the link is using: links are made by
 * server actions, whose Origin header Next.js has already checked against the Host.
 */
async function dashboardOrigin(): Promise<string> {
  const configured = env().PUBLIC_DASHBOARD_URL
  if (configured) return configured
  const h = await headers()
  const host = h.get('host') ?? 'localhost:3001'
  const origin = h.get('origin')
  if (origin && URL.canParse(origin) && new URL(origin).host === host) return new URL(origin).origin
  return `${env().NODE_ENV === 'production' ? 'https' : 'http'}://${host}`
}
