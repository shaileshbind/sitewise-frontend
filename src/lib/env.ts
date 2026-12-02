import 'server-only'

import { z } from 'zod'

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  BACKEND_URL: z
    .string()
    .url()
    .transform((v) => v.replace(/\/+$/, '')),
  // Proxies in front of the dashboard that append to X-Forwarded-For. 0 = don't read the header.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
  // The dashboard's public address, for the invitation and reset links it shows (ADR-066). Without it, the address
  // the request came to is used, which is right unless a proxy rewrites the host.
  PUBLIC_DASHBOARD_URL: z
    .string()
    .url()
    .transform((v) => v.replace(/\/+$/, ''))
    .optional(),
})

let cached: z.infer<typeof schema> | undefined

/** Server-only configuration, validated on first use. Reports variable names, never values. */
export function env(): z.infer<typeof schema> {
  if (cached) return cached
  const result = schema.safeParse({
    NODE_ENV: process.env.NODE_ENV,
    BACKEND_URL: process.env.BACKEND_URL,
    TRUST_PROXY_HOPS: process.env.TRUST_PROXY_HOPS || undefined,
    PUBLIC_DASHBOARD_URL: process.env.PUBLIC_DASHBOARD_URL || undefined,
  })
  if (!result.success) {
    throw new Error(`Invalid environment: ${result.error.issues.map((i) => i.path.join('.')).join(', ')}`)
  }
  cached = result.data
  return cached
}
