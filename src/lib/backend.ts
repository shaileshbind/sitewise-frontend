import 'server-only'

import { z } from 'zod'

import { env } from './env'

/**
 * Server-side client for the backend's admin API and client dashboard API. Every response is validated against a
 * schema: the backend is a separate service, so its responses are a trust boundary too.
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
  /** An administrator's Payload token (admin API). */
  token?: string | null
  /** A client user's session token (client dashboard API, ADR-066). */
  bearer?: string | null
  body?: unknown
  /** The visitor's IP, for the backend's per-IP sign-in limit. */
  forwardedFor?: string | null
}

export async function backendFetch<S extends z.ZodType>(path: string, schema: S, opts: RequestOptions = {}): Promise<z.infer<S>> {
  const headers: Record<string, string> = { accept: 'application/json' }
  if (opts.token) headers.authorization = `JWT ${opts.token}`
  if (opts.bearer) headers.authorization = `Bearer ${opts.bearer}`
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

/**
 * A file from the backend (Markdown, zip) passed through to the admin's browser: the body is streamed as is, only
 * the content type and file name headers are kept. Errors become BackendError like any other call.
 */
export async function backendDownload(path: string, token: string): Promise<Response> {
  let res: Response
  try {
    res = await fetch(`${env().BACKEND_URL}${path}`, { headers: { authorization: `JWT ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(120_000) })
  } catch {
    throw new BackendError(503, 'backend_unreachable', 'The platform backend is not reachable.')
  }
  if (!res.ok) {
    const parsed = errorBodySchema.safeParse(await res.json().catch(() => null))
    if (parsed.success) throw new BackendError(res.status, parsed.data.error.code, parsed.data.error.message, parsed.data.error.requestId)
    throw new BackendError(res.status, 'unexpected_response', 'The backend returned an unexpected error.')
  }
  const headers = new Headers({ 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
  for (const h of ['content-type', 'content-disposition']) {
    const v = res.headers.get(h)
    if (v) headers.set(h, v)
  }
  return new Response(res.body, { status: 200, headers })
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
