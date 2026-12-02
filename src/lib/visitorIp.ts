import 'server-only'

import { headers } from 'next/headers'

import { env } from './env'

/**
 * The visitor's IP from X-Forwarded-For, trusting only the configured proxy hops; null if it can't be trusted. Sent
 * on to the backend for its per-IP sign-in limits and audit records.
 */
export async function visitorIp(): Promise<string | null> {
  const hops = env().TRUST_PROXY_HOPS
  if (hops === 0) return null
  const chain = ((await headers()).get('x-forwarded-for') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const ip = chain[chain.length - hops]
  return ip && /^[0-9a-fA-F:.]{2,45}$/.test(ip) ? ip : null
}
