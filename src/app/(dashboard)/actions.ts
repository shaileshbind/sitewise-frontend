'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { api, errorMessage } from '@/lib/api'
import type { SearchResult } from '@/lib/schemas'

/**
 * Dashboard server actions. Each validates its form input, calls the backend from this server with the admin's
 * token, and returns either an error message or the result to show. One-time secrets are returned to the calling
 * component only; they are never put in a URL, a cookie or a log.
 */

export type ActionState = { ok?: boolean; error?: string; message?: string; secret?: string; secretLabel?: string; projectId?: string }
export type PlaygroundState = { error?: string; query?: string; result?: SearchResult }

const projectId = z.uuid()
const numericId = z.string().regex(/^\d{1,18}$/)
const text = (max: number) => z.string().trim().max(max)
const optionalNumber = (min: number, max: number, int = true) =>
  z
    .string()
    .trim()
    .transform((v) => (v === '' ? undefined : Number(v)))
    .pipe(z.number().min(min).max(max).refine((n) => !int || Number.isInteger(n), 'must be a whole number').optional())
const checkbox = z.preprocess((v) => v === 'on' || v === 'true', z.boolean())
const field = (fd: FormData, name: string) => (fd.get(name) ?? '').toString()

function invalid(err: z.ZodError): ActionState {
  return { error: err.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ') }
}

async function run<T>(fn: () => Promise<T>, onOk: (r: T) => ActionState, revalidate?: string): Promise<ActionState> {
  try {
    const r = await fn()
    if (revalidate) revalidatePath(revalidate, 'layout')
    return onOk(r)
  } catch (err) {
    // redirect() throws a control-flow error that must propagate.
    if (err && typeof err === 'object' && 'digest' in err) throw err
    return { error: errorMessage(err) }
  }
}

// --- clients -------------------------------------------------------------------------------------------------------

const newClientSchema = z.object({
  name: text(200).min(1, 'is required'),
  websiteUrl: text(2048).min(1, 'is required'),
  contactName: text(200),
  contactEmail: z.union([z.literal(''), z.email()]),
  includeSubdomains: checkbox,
})

export async function createClientAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = newClientSchema.safeParse({
    name: field(fd, 'name'),
    websiteUrl: field(fd, 'websiteUrl'),
    contactName: field(fd, 'contactName'),
    contactEmail: field(fd, 'contactEmail'),
    includeSubdomains: fd.get('includeSubdomains'),
  })
  if (!parsed.success) return invalid(parsed.error)
  const v = parsed.data
  return run(
    () => api.createClient({ name: v.name, websiteUrl: v.websiteUrl, contactName: v.contactName || null, contactEmail: v.contactEmail || null, includeSubdomains: v.includeSubdomains }),
    (r) => ({ ok: true, projectId: r.client.projectId, secret: r.secret, secretLabel: 'Secret API key', message: `Client created. The first crawl of ${r.client.websiteUrl} has been queued.` }),
    '/clients',
  )
}

const settingsSchema = z.object({
  name: text(200).min(1, 'is required'),
  websiteUrl: text(2048).min(1, 'is required'),
  contactName: text(200),
  contactEmail: z.union([z.literal(''), z.email()]),
  includeSubdomains: checkbox,
  storeAnswers: checkbox,
  quotaMonthlyRequests: optionalNumber(0, 1_000_000_000),
  quotaMonthlyTokens: optionalNumber(0, 1e12),
  quotaSoftPct: optionalNumber(1, 100),
  chatModel: text(100),
  temperature: optionalNumber(0, 1, false),
  maxAnswerTokens: optionalNumber(64, 4096),
  extraInstructions: text(2000),
  similarityThreshold: optionalNumber(0, 1, false),
  topK: optionalNumber(1, 20),
  perDocumentLimit: optionalNumber(1, 5),
  maxPages: optionalNumber(1, 100_000),
  maxDepth: optionalNumber(0, 50),
  recrawlIntervalHours: optionalNumber(0, 8760),
  missThreshold: optionalNumber(1, 10),
  textSearchConfig: z.enum(['', 'simple', 'english', 'french', 'german', 'spanish', 'italian', 'portuguese', 'dutch']),
})

const compact = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''))

export async function updateClientAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid client.' }
  const raw = Object.fromEntries([...Object.keys(settingsSchema.shape)].map((k) => [k, k === 'includeSubdomains' || k === 'storeAnswers' ? fd.get(k) : field(fd, k)]))
  const parsed = settingsSchema.safeParse(raw)
  if (!parsed.success) return invalid(parsed.error)
  const v = parsed.data
  // The backend re-checks the URL (including DNS) whenever it is sent, so only send it when it changed.
  const websiteChanged = v.websiteUrl !== field(fd, 'originalWebsiteUrl').trim()
  const body = {
    name: v.name,
    ...(websiteChanged ? { websiteUrl: v.websiteUrl } : {}),
    contactName: v.contactName || null,
    contactEmail: v.contactEmail || null,
    includeSubdomains: v.includeSubdomains,
    storeAnswers: v.storeAnswers,
    quotaMonthlyRequests: v.quotaMonthlyRequests ?? null,
    quotaMonthlyTokens: v.quotaMonthlyTokens ?? null,
    ...(v.quotaSoftPct !== undefined ? { quotaSoftPct: v.quotaSoftPct } : {}),
    aiConfig: compact({ chatModel: v.chatModel || undefined, temperature: v.temperature, maxAnswerTokens: v.maxAnswerTokens, extraInstructions: v.extraInstructions || undefined }),
    retrievalConfig: compact({ similarityThreshold: v.similarityThreshold, topK: v.topK, perDocumentLimit: v.perDocumentLimit }),
    indexingConfig: compact({ maxPages: v.maxPages, maxDepth: v.maxDepth, recrawlIntervalHours: v.recrawlIntervalHours, missThreshold: v.missThreshold, textSearchConfig: v.textSearchConfig || undefined }),
  }
  return run(() => api.updateClient(id, body), () => ({ ok: true, message: 'Settings saved.' }), `/clients/${id}`)
}

export async function clientStatusAction(id: string, action: 'activate' | 'deactivate' | 'restore'): Promise<void> {
  if (!projectId.safeParse(id).success) return
  await api.clientAction(id, action)
  revalidatePath(`/clients/${id}`, 'layout')
}

export async function deleteClientAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid client.' }
  const parsed = z.object({ confirmName: z.string().min(1, 'type the client name to confirm'), graceDays: optionalNumber(0, 90) }).safeParse({
    confirmName: field(fd, 'confirmName'),
    graceDays: field(fd, 'graceDays'),
  })
  if (!parsed.success) return invalid(parsed.error)
  return run(
    () => api.deleteClient(id, { confirmName: parsed.data.confirmName, graceDays: parsed.data.graceDays ?? 7 }),
    (r) => ({ ok: true, message: `Scheduled for deletion. Data is kept until ${r.client.hardDeleteAfter ?? 'the grace period ends'}; it can be restored until then.` }),
    `/clients/${id}`,
  )
}

// --- keys and origins ----------------------------------------------------------------------------------------------

export async function createCredentialAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid client.' }
  const parsed = z
    .object({ kind: z.enum(['secret', 'publishable']), label: text(100), expiresAt: z.string().trim() })
    .safeParse({ kind: field(fd, 'kind'), label: field(fd, 'label'), expiresAt: field(fd, 'expiresAt') })
  if (!parsed.success) return invalid(parsed.error)
  const expires = parsed.data.expiresAt ? new Date(`${parsed.data.expiresAt}T23:59:59Z`) : null
  if (expires && Number.isNaN(expires.getTime())) return { error: 'expiresAt: not a valid date' }
  return run(
    () => api.createCredential(id, { kind: parsed.data.kind, label: parsed.data.label || undefined, expiresAt: expires?.toISOString() }),
    (r) => ({ ok: true, secret: r.secret, secretLabel: r.credential.kind === 'secret' ? 'New secret key' : 'New publishable key' }),
    `/clients/${id}/security`,
  )
}

/** The key comes from the form, so one form outside the key table survives the table's refresh with the new secret. */
export async function rotateCredentialAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const credentialId = field(fd, 'credentialId')
  if (!projectId.safeParse(id).success) return { error: 'Invalid client.' }
  if (!numericId.safeParse(credentialId).success) return { error: 'Choose the key to rotate.' }
  const parsed = optionalNumber(0, 168).safeParse(field(fd, 'overlapHours'))
  if (!parsed.success) return invalid(parsed.error)
  return run(
    () => api.rotateCredential(credentialId, parsed.data ?? 24),
    (r) => ({ ok: true, secret: r.secret, secretLabel: 'Replacement key', message: `The old key keeps working for ${parsed.data ?? 24} hours.` }),
    `/clients/${id}/security`,
  )
}

export async function revokeCredentialAction(id: string, credentialId: string): Promise<void> {
  if (!projectId.safeParse(id).success || !numericId.safeParse(credentialId).success) return
  await api.revokeCredential(credentialId)
  revalidatePath(`/clients/${id}/security`)
}

export async function saveOriginsAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid client.' }
  const origins = field(fd, 'origins')
    .split(/[\n,]+/)
    .map((o) => o.trim())
    .filter(Boolean)
  if (origins.length > 50) return { error: 'At most 50 origins.' }
  return run(() => api.setOrigins(id, origins), (r) => ({ ok: true, message: `Saved ${r.client.allowedOrigins.length} origin(s).` }), `/clients/${id}/security`)
}

// --- crawler -------------------------------------------------------------------------------------------------------

export async function startCrawlAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid client.' }
  const kind = z.enum(['full', 'incremental']).safeParse(field(fd, 'kind'))
  if (!kind.success) return invalid(kind.error)
  return run(() => api.startCrawl(id, kind.data), () => ({ ok: true, message: 'Crawl queued. The worker starts it within a few seconds.' }), `/clients/${id}/crawler`)
}

export async function crawlControlAction(id: string, crawlId: string, action: 'pause' | 'resume' | 'cancel' | 'retry-failed'): Promise<void> {
  if (!projectId.safeParse(id).success || !numericId.safeParse(crawlId).success) return
  await api.crawlAction(crawlId, action)
  revalidatePath(`/clients/${id}/crawler`)
}

// --- documents -----------------------------------------------------------------------------------------------------

export async function reindexClientAction(id: string, _prev: ActionState): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid client.' }
  return run(() => api.reindexClient(id), (r) => ({ ok: true, message: `${r.documents} document(s) queued for re-indexing. Unchanged chunks keep their vectors.` }), `/clients/${id}`)
}

export async function reindexDocumentAction(id: string, documentId: string): Promise<void> {
  if (!projectId.safeParse(id).success || !numericId.safeParse(documentId).success) return
  await api.reindexDocument(documentId)
  revalidatePath(`/clients/${id}/documents`, 'layout')
}

// --- CMS -----------------------------------------------------------------------------------------------------------

export async function configureCmsAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid client.' }
  let collections: unknown
  try {
    collections = JSON.parse(field(fd, 'collections'))
  } catch {
    return { error: 'collections: not valid JSON' }
  }
  const apiKey = field(fd, 'apiKey').trim()
  const body = {
    config: { baseUrl: field(fd, 'baseUrl').trim(), authCollection: field(fd, 'authCollection').trim() || 'users', collections },
    ...(apiKey ? { apiKey } : {}),
    enabled: fd.get('enabled') === 'on',
  }
  return run(
    () => api.configureCms(id, body),
    (r) =>
      r.webhookSecret
        ? { ok: true, secret: r.webhookSecret, secretLabel: 'Webhook secret', message: `Connected. Put the secret and the webhook URL (${r.source.webhookPath}) in the client CMS.` }
        : { ok: true, message: 'CMS settings saved.' },
    `/clients/${id}/cms`,
  )
}

export async function testCmsAction(id: string, _prev: ActionState): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid client.' }
  return run(
    () => api.testCms(id),
    (results) => ({
      ok: results.every((r) => r.ok),
      message: results
        .map((r) =>
          r.ok
            ? `${r.collection}: ${r.publishedCount} published${r.sample ? (r.sample.indexable ? `, first record maps to ${r.sample.url} (${r.sample.bodyChars} characters)` : `, first record not indexable (${r.sample.reason})`) : ''}`
            : `${r.collection}: ${r.error}`,
        )
        .join('\n'),
    }),
  )
}

export async function rotateWebhookSecretAction(id: string, _prev: ActionState): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid client.' }
  return run(() => api.rotateWebhookSecret(id), (r) => ({ ok: true, secret: r.webhookSecret, secretLabel: 'New webhook secret', message: 'The old secret stopped working. Update the client CMS now.' }), `/clients/${id}/cms`)
}

export async function startCmsSyncAction(id: string, _prev: ActionState): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid client.' }
  return run(() => api.startCmsSync(id), () => ({ ok: true, message: 'Backfill queued.' }), `/clients/${id}/cms`)
}

export async function disconnectCmsAction(id: string, clientName: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid client.' }
  if (field(fd, 'confirmName') !== clientName) return { error: 'Type the client name exactly to confirm.' }
  return run(() => api.disconnectCms(id), (r) => ({ ok: true, message: `Disconnected. ${r.removedDocuments} CMS document(s) removed from search.` }), `/clients/${id}/cms`)
}

// --- playground ----------------------------------------------------------------------------------------------------

export async function playgroundAction(id: string, _prev: PlaygroundState, fd: FormData): Promise<PlaygroundState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid client.' }
  const query = field(fd, 'query').trim()
  if (!query) return { error: 'Enter a question.' }
  if (query.length > 500) return { error: 'Questions can be at most 500 characters.', query }
  try {
    return { query, result: await api.playground(id, query) }
  } catch (err) {
    if (err && typeof err === 'object' && 'digest' in err) throw err
    return { query, error: errorMessage(err) }
  }
}
