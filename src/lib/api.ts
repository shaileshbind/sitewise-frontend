import 'server-only'

import { redirect } from 'next/navigation'
import { z } from 'zod'

import { requireAdmin } from './auth'
import { BackendError, backendFetch } from './backend'
import { clientUserSchema, issuedLinkSchema } from './portal/schemas'
import * as s from './schemas'

/**
 * Typed calls to the backend admin API, made from this app's server with the signed-in admin's token. Pages and
 * server actions use these; the browser never sees the token or the backend URL.
 */

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

async function call<S extends z.ZodType>(method: Method, path: string, schema: S, body?: unknown): Promise<z.infer<S>> {
  const { token } = await requireAdmin()
  try {
    return await backendFetch(path, schema, { method, token, body })
  } catch (err) {
    if (err instanceof BackendError && err.status === 401) redirect('/login?expired=1')
    throw err
  }
}

const p = (projectId: string) => `/api/admin/v1/websites/${encodeURIComponent(projectId)}`
const c = (clientId: string) => `/api/admin/v1/clients/${encodeURIComponent(clientId)}`
const qs = (params: Record<string, string | number | undefined>) => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v))
  const str = q.toString()
  return str ? `?${str}` : ''
}

export const api = {
  overview: () => call('GET', '/api/admin/v1/overview', s.overviewSchema),

  // Analytics (daily roll-ups) and model prices
  platformAnalytics: (days: number) => call('GET', `/api/admin/v1/analytics/overview${qs({ days })}`, s.platformAnalyticsSchema),
  refreshAnalytics: () => call('POST', '/api/admin/v1/analytics/refresh', z.object({ rows: z.number(), refreshedAt: z.string() })),
  clientAnalytics: (id: string, days: number) => call('GET', `${c(id)}/analytics${qs({ days })}`, s.clientAnalyticsSchema),
  websiteAnalytics: (id: string, days: number, keyId?: string) => call('GET', `${p(id)}/analytics${qs({ days, keyId })}`, s.websiteAnalyticsSchema),
  questions: (id: string, days?: number) => call('GET', `${p(id)}/questions${qs({ days })}`, s.questionsSchema),
  health: (id: string) => call('GET', `${p(id)}/health`, s.healthSchema),
  modelPrices: () => call('GET', '/api/admin/v1/settings/model-prices', s.modelPricesSchema),
  setModelPrices: (prices: unknown[]) => call('PUT', '/api/admin/v1/settings/model-prices', s.modelPricesSchema, { prices }),

  // Clients (companies)
  listClients: (q: { status?: string; q?: string; planId?: number; page?: number }) =>
    call('GET', `/api/admin/v1/clients${qs({ ...q, pageSize: 25 })}`, z.object({ items: z.array(s.clientSchema), total: z.number(), page: z.number(), pageSize: z.number() })),
  createClient: (body: unknown) => call('POST', '/api/admin/v1/clients', z.object({ client: s.clientSchema }), body),
  getClient: (id: string) => call('GET', c(id), z.object({ client: s.clientSchema })).then((r) => r.client),
  updateClient: (id: string, body: unknown) => call('PATCH', c(id), z.object({ client: s.clientSchema }), body),
  setClientStatus: (id: string, status: 'active' | 'inactive' | 'suspended', reason?: string) =>
    call('POST', `${c(id)}/status`, z.object({ client: s.clientSchema }), { status, ...(reason ? { reason } : {}) }),
  deleteClient: (id: string, body: { confirmName: string; graceDays: number }) => call('POST', `${c(id)}/delete`, z.object({ client: s.clientSchema }), body),
  restoreClient: (id: string) => call('POST', `${c(id)}/restore`, z.object({ client: s.clientSchema })),
  // A client's dashboard logins (ADR-066)
  clientUsers: (id: string) => call('GET', `${c(id)}/users`, z.object({ items: z.array(clientUserSchema) })).then((r) => r.items),
  inviteClientUser: (id: string, body: { email: string; name?: string; role: 'owner' | 'member' }) => call('POST', `${c(id)}/users`, issuedLinkSchema, body),
  clientUserLink: (userId: string) => call('POST', `/api/admin/v1/client-users/${encodeURIComponent(userId)}/link`, issuedLinkSchema, {}),
  clientUserAction: (userId: string, action: 'role' | 'enable' | 'disable' | 'remove' | 'end-sessions', body: unknown = {}) =>
    call('POST', `/api/admin/v1/client-users/${encodeURIComponent(userId)}/${action}`, z.unknown(), body),
  clientWebsites: (id: string) => call('GET', `${c(id)}/websites`, z.object({ items: z.array(s.websiteSchema), total: z.number() })).then((r) => r.items),
  createWebsite: (clientId: string, body: unknown) =>
    call('POST', `${c(clientId)}/websites`, z.object({ website: s.websiteSchema, credential: s.credentialSchema, secret: z.string(), verification: s.verificationSchema }), body),

  // Plans
  plans: (includeArchived = false) =>
    call('GET', `/api/admin/v1/plans${qs({ archived: includeArchived ? 'true' : undefined })}`, z.object({ items: z.array(s.planSchema) })).then((r) => r.items),
  createPlan: (body: unknown) => call('POST', '/api/admin/v1/plans', z.object({ plan: s.planSchema }), body),
  updatePlan: (id: number, body: unknown) => call('PATCH', `/api/admin/v1/plans/${encodeURIComponent(String(id))}`, z.object({ plan: s.planSchema }), body),

  // Websites
  listWebsites: (q: { clientId?: string; status?: string; q?: string; page?: number }) =>
    call('GET', `/api/admin/v1/websites${qs({ ...q, pageSize: 25 })}`, z.object({ items: z.array(s.websiteSchema), total: z.number(), page: z.number(), pageSize: z.number() })),
  getWebsite: (id: string) => call('GET', p(id), z.object({ website: s.websiteSchema })).then((r) => r.website),
  updateWebsite: (id: string, body: unknown) => call('PATCH', p(id), z.object({ website: s.websiteSchema }), body),
  websiteAction: (id: string, action: 'activate' | 'deactivate' | 'restore') => call('POST', `${p(id)}/${action}`, z.object({ website: s.websiteSchema })),
  deleteWebsite: (id: string, body: { confirmName: string; graceDays: number }) => call('POST', `${p(id)}/delete`, z.object({ website: s.websiteSchema }), body),
  setOrigins: (id: string, origins: string[]) => call('PUT', `${p(id)}/origins`, z.object({ website: s.websiteSchema }), { origins }),
  usage: (id: string) => call('GET', `${p(id)}/usage`, s.websiteUsageSchema),
  indexStatus: (id: string) => call('GET', `${p(id)}/index`, z.object({ index: s.indexStatusSchema })).then((r) => r.index),
  reindexWebsite: (id: string) => call('POST', `${p(id)}/reindex`, z.object({ documents: z.number() })),

  credentials: (id: string) => call('GET', `${p(id)}/credentials`, z.object({ items: z.array(s.credentialSchema) })).then((r) => r.items),
  createCredential: (id: string, body: unknown) => call('POST', `${p(id)}/credentials`, z.object({ credential: s.credentialSchema, secret: z.string() }), body),
  rotateCredential: (credentialId: string, overlapHours: number) =>
    call('POST', `/api/admin/v1/credentials/${encodeURIComponent(credentialId)}/rotate`, z.object({ credential: s.credentialSchema, secret: z.string() }), { overlapHours }),
  revokeCredential: (credentialId: string) => call('POST', `/api/admin/v1/credentials/${encodeURIComponent(credentialId)}/revoke`, z.object({ credential: s.credentialSchema })),

  verification: (id: string) => call('GET', `${p(id)}/verification`, z.object({ verification: s.verificationSchema })).then((r) => r.verification),
  checkVerification: (id: string, verificationId?: string) =>
    call('POST', `${p(id)}/verification/check`, z.object({ verification: s.verificationSchema }), verificationId ? { verificationId } : {}).then((r) => r.verification),
  overrideVerification: (id: string, reason: string) =>
    call('POST', `${p(id)}/verification/override`, z.object({ verification: s.verificationSchema, crawl: s.crawlSchema.nullable() }), { reason }),
  revokeVerification: (id: string, verificationId: string) =>
    call('POST', `${p(id)}/verification/${encodeURIComponent(verificationId)}/revoke`, z.object({ verification: s.verificationSchema })).then((r) => r.verification),
  crawlRules: (id: string) => call('GET', `${p(id)}/crawl-rules`, z.object({ rules: s.crawlRulesSchema })).then((r) => r.rules),
  setCrawlRules: (id: string, body: { recrawlIntervalHours: number; sitemapUrls: string[]; allowedSubdomains: string[] }) =>
    call('PUT', `${p(id)}/crawl-rules`, z.object({ website: s.websiteSchema, rules: s.crawlRulesSchema }), body),
  widget: (id: string) => call('GET', `${p(id)}/widget`, s.widgetSchema),
  setWidget: (id: string, body: unknown) => call('PUT', `${p(id)}/widget`, s.widgetSchema, body),
  siteWebhook: (id: string) => call('GET', `${p(id)}/webhook`, z.object({ webhook: s.siteWebhookSchema })).then((r) => r.webhook),
  rotateSiteWebhook: (id: string) => call('POST', `${p(id)}/webhook/rotate`, z.object({ webhookSecret: z.string() })),

  crawls: (id: string) => call('GET', `${p(id)}/crawls`, z.object({ items: z.array(s.crawlSchema) })).then((r) => r.items),
  startCrawl: (id: string, kind: 'full' | 'incremental') => call('POST', `${p(id)}/crawls`, z.object({ crawl: s.crawlSchema }), { kind }),
  crawlAction: (crawlId: string, action: 'pause' | 'resume' | 'cancel' | 'retry-failed') =>
    call('POST', `/api/admin/v1/crawls/${encodeURIComponent(crawlId)}/${action}`, z.object({ crawl: s.crawlSchema })),
  crawlUrls: (crawlId: string, q: { status?: string; page?: number }) =>
    call('GET', `/api/admin/v1/crawls/${encodeURIComponent(crawlId)}/urls${qs({ ...q, pageSize: 50 })}`, z.object({ items: z.array(s.frontierRowSchema), total: z.number(), page: z.number(), pageSize: z.number() })),

  documents: (id: string, q: { status?: string; q?: string; page?: number }) =>
    call('GET', `${p(id)}/documents${qs({ ...q, pageSize: 25 })}`, z.object({ items: z.array(s.documentSchema), total: z.number(), page: z.number(), pageSize: z.number() })),
  document: (documentId: string) =>
    call('GET', `/api/admin/v1/documents/${encodeURIComponent(documentId)}`, z.object({ document: s.documentSchema.extend({ projectId: z.string(), body: z.string() }) })).then((r) => r.document),
  versions: (documentId: string) => call('GET', `/api/admin/v1/documents/${encodeURIComponent(documentId)}/versions`, s.versionsSchema),
  setExclusions: (id: string, patterns: string[]) => call('PUT', `${p(id)}/exclusions`, z.object({ website: s.websiteSchema, removedPages: z.number() }), { patterns }),
  chunks: (documentId: string) => call('GET', `/api/admin/v1/documents/${encodeURIComponent(documentId)}/chunks`, z.object({ items: z.array(s.chunkSchema) })).then((r) => r.items),
  reindexDocument: (documentId: string) => call('POST', `/api/admin/v1/documents/${encodeURIComponent(documentId)}/reindex`, z.object({ documents: z.number() })),

  cms: (id: string) => call('GET', `${p(id)}/cms`, z.object({ source: s.cmsSourceSchema.nullable() })).then((r) => r.source),
  configureCms: (id: string, body: unknown) => call('PUT', `${p(id)}/cms`, z.object({ source: s.cmsSourceSchema, webhookSecret: z.string().optional() }), body),
  disconnectCms: (id: string) => call('DELETE', `${p(id)}/cms`, z.object({ removedDocuments: z.number() })),
  testCms: (id: string) => call('POST', `${p(id)}/cms/test`, s.cmsTestSchema).then((r) => r.collections),
  rotateWebhookSecret: (id: string) => call('POST', `${p(id)}/cms/rotate-webhook-secret`, z.object({ webhookSecret: z.string() })),
  cmsSyncs: (id: string) => call('GET', `${p(id)}/cms/syncs`, z.object({ items: z.array(s.cmsRunSchema) })).then((r) => r.items),
  startCmsSync: (id: string) => call('POST', `${p(id)}/cms/syncs`, z.object({ run: s.cmsRunSchema })),

  playground: (id: string, query: string, conversation?: string) => call('POST', `${p(id)}/playground`, s.searchResultSchema, { query, ...(conversation ? { conversation } : {}) }),
  spaces: () => call('GET', '/api/admin/v1/embedding-spaces', z.object({ items: z.array(s.spaceSchema) })).then((r) => r.items),

  audit: (q: { projectId?: string; action?: string; actorId?: string; from?: string; to?: string; before?: string }) =>
    call('GET', `/api/admin/v1/audit-logs${qs({ ...q, limit: 50 })}`, z.object({ items: z.array(s.auditRowSchema), nextBefore: z.string().nullable() })),
}

/** A user-facing message for a failed backend call (with the request ID to quote when reporting it). */
export function errorMessage(err: unknown): string {
  if (err instanceof BackendError) {
    const details = err.details.length ? `: ${err.details.map((d) => (d.path ? `${d.path}: ${d.message}` : d.message)).join('; ')}` : ''
    return `${err.message}${details}${err.requestId ? ` (request ${err.requestId})` : ''}`
  }
  return 'Something went wrong. Try again.'
}
