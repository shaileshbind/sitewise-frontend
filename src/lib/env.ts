import 'server-only'

import { z } from 'zod'

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  BACKEND_URL: z
    .string()
    .url()
    .transform((v) => v.replace(/\/+$/, '')),
})

let cached: z.infer<typeof schema> | undefined

/** Server-only configuration, validated on first use. Reports variable names, never values. */
export function env(): z.infer<typeof schema> {
  if (cached) return cached
  const result = schema.safeParse({ NODE_ENV: process.env.NODE_ENV, BACKEND_URL: process.env.BACKEND_URL })
  if (!result.success) {
    throw new Error(`Invalid environment: ${result.error.issues.map((i) => i.path.join('.')).join(', ')}`)
  }
  cached = result.data
  return cached
}
