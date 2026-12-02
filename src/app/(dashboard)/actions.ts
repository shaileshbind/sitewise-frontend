'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'

import { api, errorMessage } from '@/lib/api'
import { parseCreateKey, parseInvite, parseOrigins, parseWidget, TEAM_ROW_ACTIONS, type TeamRowAction } from '@/lib/integrationForms'
import { portalLinkUrl } from '@/lib/links'
import type { SearchResult } from '@/lib/schemas'

/**
 * Dashboard server actions. Each validates its form input, calls the backend from this server with the admin's
 * token, and returns either an error message or the result to show. One-time secrets are returned to the calling
 * component only; they are never put in a URL, a cookie or a log.
 */

export type ActionState = { ok?: boolean; error?: string; message?: string; secret?: string; secretLabel?: string; projectId?: string; clientId?: string }
export type PlaygroundState = { error?: string; query?: string; result?: SearchResult }

const projectId = z.uuid()
/** A conversation token from an earlier playground answer (the backend opens and checks it). */
const conversationToken = z.string().regex(/^cv1\.[A-Za-z0-9_-]+$/).max(8192)
const clientId = z.uuid()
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

// Arguments bound to an action (`.bind(null, …)`) come back from the browser like form fields, so each is checked
// against a fixed list or pattern before it reaches a backend URL (Phase 8 review).
const planId = z.number().int().min(1).max(99_999)
const websiteVerb = z.enum(['activate', 'deactivate', 'restore'])
const crawlVerb = z.enum(['pause', 'resume', 'cancel', 'retry-failed'])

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

// --- clients (companies) -------------------------------------------------------------------------------------------

const nullableInt = (min: number, max: number) => optionalNumber(min, max).transform((v) => v ?? null)

const clientFormSchema = z.object({
  name: text(200).min(1, 'is required'),
  companyName: text(200),
  contactName: text(200),
  contactEmail: z.union([z.literal(''), z.email()]),
  contactPhone: text(40),
  planId: z.coerce.number().int().min(1, 'choose a plan'),
  monthlySearches: nullableInt(0, 1_000_000_000),
  monthlyTokens: nullableInt(0, 1e12),
  maxWebsites: nullableInt(1, 10_000),
  maxPagesPerWebsite: nullableInt(1, 1_000_000),
  minRecrawlHours: nullableInt(1, 8760),
  allowedChatModels: text(2000),
})

function clientBody(fd: FormData): { body?: Record<string, unknown>; error?: ActionState } {
  const parsed = clientFormSchema.safeParse(Object.fromEntries(Object.keys(clientFormSchema.shape).map((k) => [k, field(fd, k)])))
  if (!parsed.success) return { error: invalid(parsed.error) }
  const v = parsed.data
  const models = v.allowedChatModels
    .split(/[\n,]+/)
    .map((m) => m.trim())
    .filter(Boolean)
  return {
    body: {
      name: v.name,
      companyName: v.companyName || null,
      contactName: v.contactName || null,
      contactEmail: v.contactEmail || null,
      contactPhone: v.contactPhone || null,
      planId: v.planId,
      monthlySearches: v.monthlySearches,
      monthlyTokens: v.monthlyTokens,
      maxWebsites: v.maxWebsites,
      maxPagesPerWebsite: v.maxPagesPerWebsite,
      minRecrawlHours: v.minRecrawlHours,
      allowedChatModels: models.length ? models : null,
    },
  }
}

export async function createClientAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { body, error } = clientBody(fd)
  if (!body) return error!
  return run(
    () => api.createClient(body),
    (r) => ({ ok: true, clientId: r.client.clientId, message: `Client created as pending. Add its websites, then activate it when it should go live.` }),
    '/clients',
  )
}

export async function updateClientAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!clientId.safeParse(id).success) return { error: 'Invalid client.' }
  const { body, error } = clientBody(fd)
  if (!body) return error!
  return run(() => api.updateClient(id, body), () => ({ ok: true, message: 'Client saved.' }), `/clients/${id}`)
}

export async function clientStatusAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!clientId.safeParse(id).success) return { error: 'Invalid client.' }
  const parsed = z
    .object({ status: z.enum(['active', 'inactive', 'suspended']), reason: text(500) })
    .safeParse({ status: field(fd, 'status'), reason: field(fd, 'reason') })
  if (!parsed.success) return invalid(parsed.error)
  if (parsed.data.status === 'suspended' && parsed.data.reason.length < 3) return { error: 'reason: required to suspend a client' }
  return run(
    () => api.setClientStatus(id, parsed.data.status, parsed.data.reason || undefined),
    (r) => ({ ok: true, message: `Client is now ${r.client.status}.` }),
    `/clients/${id}`,
  )
}

export async function deleteClientAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!clientId.safeParse(id).success) return { error: 'Invalid client.' }
  const parsed = z.object({ confirmName: z.string().min(1, 'type the client name to confirm'), graceDays: optionalNumber(0, 90) }).safeParse({
    confirmName: field(fd, 'confirmName'),
    graceDays: field(fd, 'graceDays'),
  })
  if (!parsed.success) return invalid(parsed.error)
  return run(
    () => api.deleteClient(id, { confirmName: parsed.data.confirmName, graceDays: parsed.data.graceDays ?? 7 }),
    (r) => ({ ok: true, message: `Client and its websites scheduled for deletion. Data is kept until ${r.client.hardDeleteAfter ?? 'the grace period ends'}; it can be restored until then.` }),
    `/clients/${id}`,
  )
}

// --- client logins (ADR-066) ---------------------------------------------------------------------------------------

const userId = z.uuid()

/** The link goes to the admin only, to send on themselves; it is never put in a URL of this app or a log. */
const linkState = async (r: { user: { email: string }; link: { token: string; kind: 'invite' | 'reset'; expiresAt: string } }): Promise<ActionState> => ({
  ok: true,
  secret: await portalLinkUrl(r.link.token),
  secretLabel: `${r.link.kind === 'invite' ? 'Invitation' : 'Password reset'} link for ${r.user.email} (send it yourself; it works once, until ${new Date(r.link.expiresAt).toUTCString()})`,
})

export async function inviteClientUserAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!clientId.safeParse(id).success) return { error: 'Invalid client.' }
  const { body, error } = parseInvite(fd)
  if (!body) return { error }
  try {
    const r = await api.inviteClientUser(id, body)
    revalidatePath(`/clients/${id}`)
    return await linkState(r)
  } catch (err) {
    if (err && typeof err === 'object' && 'digest' in err) throw err
    return { error: errorMessage(err) }
  }
}

export async function clientUserLinkAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = field(fd, 'userId')
  if (!clientId.safeParse(id).success) return { error: 'Invalid client.' }
  if (!userId.safeParse(user).success) return { error: 'Choose a login.' }
  try {
    const r = await api.clientUserLink(user)
    revalidatePath(`/clients/${id}`)
    return await linkState(r)
  } catch (err) {
    if (err && typeof err === 'object' && 'digest' in err) throw err
    return { error: errorMessage(err) }
  }
}

export async function clientUserRowAction(id: string, user: string, action: TeamRowAction): Promise<void> {
  if (!clientId.safeParse(id).success || !userId.safeParse(user).success || !TEAM_ROW_ACTIONS.includes(action)) return
  if (action === 'make-owner' || action === 'make-member') await api.clientUserAction(user, 'role', { role: action === 'make-owner' ? 'owner' : 'member' })
  else await api.clientUserAction(user, action)
  revalidatePath(`/clients/${id}`)
}

export async function restoreClientAction(id: string): Promise<void> {
  if (!clientId.safeParse(id).success) return
  await api.restoreClient(id)
  revalidatePath(`/clients/${id}`, 'layout')
}

// --- plans ---------------------------------------------------------------------------------------------------------

const planFormSchema = z.object({
  code: z.string().trim().regex(/^[a-z0-9-]{2,40}$/, 'lowercase letters, digits and dashes'),
  name: text(100).min(1, 'is required'),
  monthlySearches: nullableInt(0, 1_000_000_000),
  monthlyTokens: nullableInt(0, 1e12),
  maxWebsites: nullableInt(1, 10_000),
  maxPagesPerWebsite: nullableInt(1, 1_000_000),
  minRecrawlHours: z.coerce.number().int().min(1).max(8760),
  allowedChatModels: text(2000),
  overQuota: z.enum(['reject', 'throttle']),
  throttlePerMinute: z.coerce.number().int().min(1).max(60),
  keyRpmSecret: z.coerce.number().int().min(1).max(100_000),
  keyRpmBrowser: z.coerce.number().int().min(1).max(100_000),
  softAlertPct: z.coerce.number().int().min(1).max(100),
})

function planBody(fd: FormData): { body?: Record<string, unknown>; error?: ActionState } {
  const parsed = planFormSchema.safeParse(Object.fromEntries(Object.keys(planFormSchema.shape).map((k) => [k, field(fd, k)])))
  if (!parsed.success) return { error: invalid(parsed.error) }
  return {
    body: {
      ...parsed.data,
      allowedChatModels: parsed.data.allowedChatModels
        .split(/[\n,]+/)
        .map((m) => m.trim())
        .filter(Boolean),
    },
  }
}

export async function createPlanAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { body, error } = planBody(fd)
  if (!body) return error!
  return run(() => api.createPlan(body), (r) => ({ ok: true, message: `Plan ${r.plan.name} created.` }), '/plans')
}

export async function updatePlanAction(id: number, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!planId.safeParse(id).success) return { error: 'Invalid plan.' }
  const { body, error } = planBody(fd)
  if (!body) return error!
  return run(() => api.updatePlan(id, { ...body, archived: fd.get('archived') === 'on' }), () => ({ ok: true, message: 'Plan saved. Clients on it use the new limits from their next check.' }), '/plans')
}

// --- websites ------------------------------------------------------------------------------------------------------

const newWebsiteSchema = z.object({
  name: text(200).min(1, 'is required'),
  websiteUrl: text(2048).min(1, 'is required'),
  contactName: text(200),
  contactEmail: z.union([z.literal(''), z.email()]),
  includeSubdomains: checkbox,
})

export async function createWebsiteAction(owner: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!clientId.safeParse(owner).success) return { error: 'Invalid client.' }
  const parsed = newWebsiteSchema.safeParse({
    name: field(fd, 'name'),
    websiteUrl: field(fd, 'websiteUrl'),
    contactName: field(fd, 'contactName'),
    contactEmail: field(fd, 'contactEmail'),
    includeSubdomains: fd.get('includeSubdomains'),
  })
  if (!parsed.success) return invalid(parsed.error)
  const v = parsed.data
  return run(
    () => api.createWebsite(owner, { name: v.name, websiteUrl: v.websiteUrl, contactName: v.contactName || null, contactEmail: v.contactEmail || null, includeSubdomains: v.includeSubdomains }),
    (r) => ({
      ok: true,
      projectId: r.website.projectId,
      secret: r.secret,
      secretLabel: 'Secret API key',
      message: `Website added. Next, prove ownership of ${r.website.websiteHost} on its Verification tab: the first crawl starts once the domain is verified.`,
    }),
    `/clients/${owner}`,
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
  missThreshold: optionalNumber(1, 10),
  textSearchConfig: z.enum(['', 'simple', 'english', 'french', 'german', 'spanish', 'italian', 'portuguese', 'dutch']),
  rendering: z.enum(['', 'static', 'auto', 'always']),
})

const compact = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''))

export async function updateWebsiteAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid website.' }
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
    // The schedule, sitemaps, subdomains and exclusions are kept by the backend (they're saved on the Crawler tab).
    indexingConfig: compact({
      maxPages: v.maxPages,
      maxDepth: v.maxDepth,
      missThreshold: v.missThreshold,
      textSearchConfig: v.textSearchConfig || undefined,
      // Static is the default, so it isn't stored.
      rendering: v.rendering === 'static' ? undefined : v.rendering || undefined,
    }),
  }
  return run(() => api.updateWebsite(id, body), () => ({ ok: true, message: 'Settings saved.' }), `/websites/${id}`)
}

export async function websiteStatusAction(id: string, action: 'activate' | 'deactivate' | 'restore'): Promise<void> {
  if (!projectId.safeParse(id).success || !websiteVerb.safeParse(action).success) return
  await api.websiteAction(id, action)
  revalidatePath(`/websites/${id}`, 'layout')
}

export async function deleteWebsiteAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid website.' }
  const parsed = z.object({ confirmName: z.string().min(1, 'type the website name to confirm'), graceDays: optionalNumber(0, 90) }).safeParse({
    confirmName: field(fd, 'confirmName'),
    graceDays: field(fd, 'graceDays'),
  })
  if (!parsed.success) return invalid(parsed.error)
  return run(
    () => api.deleteWebsite(id, { confirmName: parsed.data.confirmName, graceDays: parsed.data.graceDays ?? 7 }),
    (r) => ({ ok: true, message: `Scheduled for deletion. Data is kept until ${r.website.hardDeleteAfter ?? 'the grace period ends'}; it can be restored until then.` }),
    `/websites/${id}`,
  )
}

// --- keys and origins ----------------------------------------------------------------------------------------------

export async function createCredentialAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid website.' }
  const { body, error } = parseCreateKey(fd)
  if (!body) return { error }
  return run(
    () => api.createCredential(id, body),
    (r) => ({ ok: true, secret: r.secret, secretLabel: r.credential.kind === 'secret' ? 'New secret key' : 'New publishable key' }),
    `/websites/${id}/security`,
  )
}

/** The key comes from the form, so one form outside the key table survives the table's refresh with the new secret. */
export async function rotateCredentialAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const credentialId = field(fd, 'credentialId')
  if (!projectId.safeParse(id).success) return { error: 'Invalid website.' }
  if (!numericId.safeParse(credentialId).success) return { error: 'Choose the key to rotate.' }
  const parsed = optionalNumber(0, 168).safeParse(field(fd, 'overlapHours'))
  if (!parsed.success) return invalid(parsed.error)
  return run(
    () => api.rotateCredential(credentialId, parsed.data ?? 24),
    (r) => ({ ok: true, secret: r.secret, secretLabel: 'Replacement key', message: `The old key keeps working for ${parsed.data ?? 24} hours.` }),
    `/websites/${id}/security`,
  )
}

export async function revokeCredentialAction(id: string, credentialId: string): Promise<void> {
  if (!projectId.safeParse(id).success || !numericId.safeParse(credentialId).success) return
  await api.revokeCredential(credentialId)
  revalidatePath(`/websites/${id}/security`)
}

export async function saveOriginsAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid website.' }
  const { body: origins, error } = parseOrigins(fd)
  if (!origins) return { error }
  return run(() => api.setOrigins(id, origins), (r) => ({ ok: true, message: `Saved ${r.website.allowedOrigins.length} origin(s).` }), `/websites/${id}/security`)
}

// --- widget --------------------------------------------------------------------------------------------------------

export async function saveWidgetAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid website.' }
  const { body, error } = parseWidget(fd)
  if (!body) return { error }
  return run(() => api.setWidget(id, body), () => ({ ok: true, message: 'Widget settings saved. Sites pick them up on their next page load.' }), `/websites/${id}/integration`)
}

// --- domain verification -------------------------------------------------------------------------------------------

/** "Check now": the worker runs the check within seconds; the page refreshes until it has. */
export async function checkVerificationAction(id: string, verificationId: string | null, _prev: ActionState): Promise<ActionState> {
  if (!projectId.safeParse(id).success || (verificationId !== null && !numericId.safeParse(verificationId).success)) return { error: 'Invalid website.' }
  return run(() => api.checkVerification(id, verificationId ?? undefined), () => ({ ok: true, message: 'Check queued. The result appears here in a few seconds.' }), `/websites/${id}/verification`)
}

export async function overrideVerificationAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid website.' }
  const reason = z.string().trim().min(10, 'reason: at least 10 characters').max(500, 'reason: at most 500 characters').safeParse(field(fd, 'reason'))
  if (!reason.success) return { error: reason.error.issues[0]!.message }
  return run(
    () => api.overrideVerification(id, reason.data),
    (r) => ({ ok: true, message: r.crawl ? 'Verified by override. The first crawl has been queued.' : 'Verified by override.' }),
    `/websites/${id}`,
  )
}

export async function revokeVerificationAction(id: string, verificationId: string): Promise<void> {
  if (!projectId.safeParse(id).success || !numericId.safeParse(verificationId).success) return
  await api.revokeVerification(id, verificationId)
  revalidatePath(`/websites/${id}`, 'layout')
}

// --- crawler -------------------------------------------------------------------------------------------------------

const lines = (fd: FormData, name: string) =>
  field(fd, name)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

export async function saveCrawlRulesAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid website.' }
  const preset = field(fd, 'schedule')
  const hours = preset === 'custom' ? optionalNumber(0, 8760).safeParse(field(fd, 'customHours')) : z.coerce.number().int().min(0).max(8760).safeParse(preset)
  if (!hours.success || hours.data === undefined) return { error: 'Schedule: choose an interval, or enter a whole number of hours (0 = off).' }
  const sitemapUrls = lines(fd, 'sitemapUrls')
  const allowedSubdomains = lines(fd, 'allowedSubdomains')
  if (sitemapUrls.length > 10) return { error: 'At most 10 sitemaps.' }
  if (allowedSubdomains.length > 20) return { error: 'At most 20 subdomains.' }
  return run(
    () => api.setCrawlRules(id, { recrawlIntervalHours: hours.data!, sitemapUrls, allowedSubdomains }),
    (r) => ({
      ok: true,
      message: r.website.verification.verified
        ? 'Crawl rules saved.'
        : `Crawl rules saved. Still to verify before crawling: ${r.website.verification.missing.join(', ')} (Verification tab).`,
    }),
    `/websites/${id}`,
  )
}

export async function rotateSiteWebhookAction(id: string, _prev: ActionState): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid website.' }
  return run(
    () => api.rotateSiteWebhook(id),
    (r) => ({ ok: true, secret: r.webhookSecret, secretLabel: 'Webhook secret', message: 'Any previous secret stopped working. Put this one in the site that sends page updates.' }),
    `/websites/${id}/crawler`,
  )
}

export async function startCrawlAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid website.' }
  const kind = z.enum(['full', 'incremental']).safeParse(field(fd, 'kind'))
  if (!kind.success) return invalid(kind.error)
  return run(() => api.startCrawl(id, kind.data), () => ({ ok: true, message: 'Crawl queued. The worker starts it within a few seconds.' }), `/websites/${id}/crawler`)
}

export async function crawlControlAction(id: string, crawlId: string, action: 'pause' | 'resume' | 'cancel' | 'retry-failed'): Promise<void> {
  if (!projectId.safeParse(id).success || !numericId.safeParse(crawlId).success || !crawlVerb.safeParse(action).success) return
  await api.crawlAction(crawlId, action)
  revalidatePath(`/websites/${id}/crawler`)
}

// --- documents -----------------------------------------------------------------------------------------------------

export async function reindexWebsiteAction(id: string, _prev: ActionState): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid website.' }
  return run(() => api.reindexWebsite(id), (r) => ({ ok: true, message: `${r.documents} document(s) queued for re-indexing. Unchanged chunks keep their vectors.` }), `/websites/${id}`)
}

// --- pages: exclusions ------------------------------------------------------------------------------------------------

export async function saveExclusionsAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid website.' }
  const patterns = field(fd, 'patterns')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  if (patterns.length > 100) return { error: 'At most 100 rules.' }
  return run(
    () => api.setExclusions(id, patterns),
    (r) => ({ ok: true, message: `Saved ${patterns.length} rule(s). ${r.removedPages} page(s) removed from search.` }),
    `/websites/${id}`,
  )
}

/** "Exclude this page": adds the page's exact URL to the website's rules, which removes it from search at once. */
export async function excludePageAction(id: string, url: string): Promise<void> {
  // The backend checks the rule against the website too; this keeps junk out of the request.
  if (!projectId.safeParse(id).success || !z.url({ protocol: /^https?$/ }).max(2048).safeParse(url).success) return
  const website = await api.getWebsite(id)
  const rules = website.indexingConfig.excludePatterns ?? []
  if (!rules.includes(url)) await api.setExclusions(id, [...rules, url])
  revalidatePath(`/websites/${id}`, 'layout')
  redirect(`/websites/${id}/documents`)
}

export async function reindexDocumentAction(id: string, documentId: string): Promise<void> {
  if (!projectId.safeParse(id).success || !numericId.safeParse(documentId).success) return
  await api.reindexDocument(documentId)
  revalidatePath(`/websites/${id}/documents`, 'layout')
}

// --- CMS -----------------------------------------------------------------------------------------------------------

export async function configureCmsAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid website.' }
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
    `/websites/${id}/cms`,
  )
}

export async function testCmsAction(id: string, _prev: ActionState): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid website.' }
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
  if (!projectId.safeParse(id).success) return { error: 'Invalid website.' }
  return run(() => api.rotateWebhookSecret(id), (r) => ({ ok: true, secret: r.webhookSecret, secretLabel: 'New webhook secret', message: "The old secret stopped working. Update the website's CMS now." }), `/websites/${id}/cms`)
}

export async function startCmsSyncAction(id: string, _prev: ActionState): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid website.' }
  return run(() => api.startCmsSync(id), () => ({ ok: true, message: 'Backfill queued.' }), `/websites/${id}/cms`)
}

export async function disconnectCmsAction(id: string, _websiteName: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid website.' }
  // The name to type is read here, not taken from the browser.
  const website = await api.getWebsite(id).catch(() => null)
  if (!website || field(fd, 'confirmName') !== website.name) return { error: 'Type the website name exactly to confirm.' }
  return run(() => api.disconnectCms(id), (r) => ({ ok: true, message: `Disconnected. ${r.removedDocuments} CMS document(s) removed from search.` }), `/websites/${id}/cms`)
}

// --- playground ----------------------------------------------------------------------------------------------------

export async function playgroundAction(id: string, _prev: PlaygroundState, fd: FormData): Promise<PlaygroundState> {
  if (!projectId.safeParse(id).success) return { error: 'Invalid website.' }
  const query = field(fd, 'query').trim()
  if (!query) return { error: 'Enter a question.' }
  if (query.length > 500) return { error: 'Questions can be at most 500 characters.', query }
  // A follow-up continues the previous answer's conversation, as the widget does.
  const conversation = fd.get('followUp') === 'on' ? field(fd, 'conversation') : ''
  if (conversation && !conversationToken.safeParse(conversation).success) return { error: 'Invalid conversation.', query }
  try {
    return { query, result: await api.playground(id, query, conversation || undefined) }
  } catch (err) {
    if (err && typeof err === 'object' && 'digest' in err) throw err
    return { query, error: errorMessage(err) }
  }
}

// --- analytics and model prices --------------------------------------------------------------------------------------

export async function refreshAnalyticsAction(_prev: ActionState): Promise<ActionState> {
  return run(
    () => api.refreshAnalytics(),
    () => ({ ok: true, message: 'Analytics recomputed for today and yesterday.' }),
    '/',
  )
}

const usdPer1M = z
  .string()
  .min(1, 'is required')
  .transform(Number)
  .pipe(z.number('must be a number').min(0).max(1000))
const priceRow = z.object({
  provider: text(50).min(1, 'is required'),
  model: text(200).min(1, 'is required'),
  effectiveFrom: z.iso.date('must be a date'),
  inputUsdPer1M: usdPer1M,
  outputUsdPer1M: usdPer1M,
})

/** One row per index; rows marked for removal, and spare rows with no date or price entered, are left out. */
export async function saveModelPricesAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const col = (name: string) => fd.getAll(name).map((v) => v.toString().trim())
  const [providers, models, dates, inputs, outputs] = ['provider', 'model', 'effectiveFrom', 'inputUsdPer1M', 'outputUsdPer1M'].map(col)
  const removed = new Set(col('remove'))
  const rows: z.infer<typeof priceRow>[] = []
  for (let i = 0; i < providers!.length; i++) {
    const raw = { provider: providers![i], model: models![i], effectiveFrom: dates![i], inputUsdPer1M: inputs![i], outputUsdPer1M: outputs![i] }
    if (removed.has(String(i)) || (!raw.effectiveFrom && !raw.inputUsdPer1M && !raw.outputUsdPer1M)) continue
    const parsed = priceRow.safeParse(raw)
    if (!parsed.success) return { error: `Row ${i + 1}: ${parsed.error.issues.map((x) => `${x.path.join('.')} ${x.message}`).join('; ')}` }
    rows.push(parsed.data)
  }
  return run(
    () => api.setModelPrices(rows),
    (r) => ({ ok: true, message: r.repricedFrom ? `Saved. Daily costs from ${r.repricedFrom} were recalculated.` : 'No changes.' }),
    '/settings',
  )
}
