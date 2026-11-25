import 'server-only'

import { z } from 'zod'

import { env } from './env'

/**
 * Server-side client for the backend's platform admin API. Every response is validated against a schema: the
 * backend is a separate service, so its responses are a trust boundary too.
 */

export const errorBodySchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string().optional(),
    details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
})

export class BackendError extends Error {
  override name = 'BackendError'
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId?: string,
    readonly details: { path: string; message: string }[] = [],
  ) {
    super(message)
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  token?: string | null
  body?: unknown
  /** The visitor's IP, for the backend's per-IP sign-in limit. */
  forwardedFor?: string | null
}

export async function backendFetch<S extends z.ZodType>(path: string, schema: S, opts: RequestOptions = {}): Promise<z.infer<S>> {
  const headers: Record<string, string> = { accept: 'application/json' }
  if (opts.token) headers.authorization = `JWT ${opts.token}`
  if (opts.body !== undefined) headers['content-type'] = 'application/json'
  if (opts.forwardedFor) headers['x-forwarded-for'] = opts.forwardedFor

  let res: Response
  try {
    res = await fetch(`${env().BACKEND_URL}${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    throw new BackendError(503, 'backend_unreachable', 'The platform backend is not reachable.')
  }

  const data: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    const parsed = errorBodySchema.safeParse(data)
    if (parsed.success) {
      const e = parsed.data.error
      throw new BackendError(res.status, e.code, e.message, e.requestId, e.details)
    }
    throw new BackendError(res.status, 'unexpected_response', 'The backend returned an unexpected error.')
  }
  const parsed = schema.safeParse(data)
  if (!parsed.success) throw new BackendError(502, 'unexpected_response', 'The backend returned data in an unexpected shape.')
  return parsed.data
}

// Response schemas for the endpoints this app uses ------------------------------------------------------------------

export const loginResponseSchema = z.object({ token: z.string().min(1), exp: z.number().int() })

export const meResponseSchema = z.object({
  admin: z.object({ type: z.literal('admin'), userId: z.string(), email: z.string() }),
})

export const overviewResponseSchema = z.object({
  clients: z.object({ active: z.number(), inactive: z.number(), pending_deletion: z.number(), total: z.number() }),
  activeCredentials: z.number(),
})
