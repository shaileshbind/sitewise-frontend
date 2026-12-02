import { z } from 'zod'

/**
 * Shapes of the backend admin API responses this app uses. Unknown fields are dropped; a response that doesn't
 * match fails loudly instead of rendering half-understood data.
 */

const iso = z.string()
const nullableIso = z.string().nullable()

const clientStatus = z.enum(['pending', 'active', 'inactive', 'suspended', 'pending_deletion'])

/** Domain verification summary: crawls and page refreshes need `verified` (PLAN_V2 §9). */
const websiteVerificationSchema = z.object({ status: z.enum(['verified', 'unverified', 'failed']), verified: z.boolean(), missing: z.array(z.string()) })

/** A website: one isolated search index, owned by a client. `projectId` is the website ID. */
export const websiteSchema = z.object({
  projectId: z.string(),
  clientId: z.string(),
  clientName: z.string().nullable(),
  clientStatus: clientStatus.nullable(),
  name: z.string(),
  contactName: z.string().nullable(),
  contactEmail: z.string().nullable(),
  websiteUrl: z.string(),
  websiteHost: z.string(),
  includeSubdomains: z.boolean(),
  status: z.enum(['active', 'inactive', 'pending_deletion']),
  allowedOrigins: z.array(z.string()),
  aiConfig: z.object({
    provider: z.string().optional(),
    chatModel: z.string().optional(),
    temperature: z.number().optional(),
    maxAnswerTokens: z.number().optional(),
    extraInstructions: z.string().optional(),
  }),
  indexingConfig: z.object({
    maxPages: z.number().optional(),
    maxDepth: z.number().optional(),
    missThreshold: z.number().optional(),
    recrawlIntervalHours: z.number().optional(),
    excludePatterns: z.array(z.string()).optional(),
    markdownVersionsKept: z.number().optional(),
    textSearchConfig: z.string().optional(),
    sitemapUrls: z.array(z.string()).optional(),
    allowedSubdomains: z.array(z.string()).optional(),
    rendering: z.enum(['static', 'auto', 'always']).optional(),
  }),
  retrievalConfig: z.object({ similarityThreshold: z.number().optional(), topK: z.number().optional(), perDocumentLimit: z.number().optional() }),
  quotaMonthlyRequests: z.number().nullable(),
  quotaMonthlyTokens: z.number().nullable(),
  quotaSoftPct: z.number(),
  storeAnswers: z.boolean(),
  activeEmbeddingSpace: z.number(),
  reembedTargetSpace: z.number().nullable(),
  logRetentionDays: z.number(),
  verification: websiteVerificationSchema,
  deletedWithClient: z.boolean(),
  deletedAt: nullableIso,
  hardDeleteAfter: nullableIso,
  createdAt: iso,
  updatedAt: iso,
})
export type Website = z.infer<typeof websiteSchema>

export const verificationRecordSchema = z.object({
  id: z.string(),
  host: z.string(),
  method: z.enum(['dns_txt', 'http_file', 'meta_tag', 'admin_override']),
  status: z.enum(['pending', 'verified', 'failed', 'revoked']),
  token: z.string(),
  coversSubdomains: z.boolean(),
  matchedRecord: z.string().nullable(),
  overrideReason: z.string().nullable(),
  createdBy: z.string(),
  checkRequestedAt: nullableIso,
  verifiedAt: nullableIso,
  lastCheckedAt: nullableIso,
  consecutiveFailures: z.number(),
  lastError: z.string().nullable(),
  revokedAt: nullableIso,
  createdAt: iso,
  instructions: z
    .object({
      token: z.string(),
      dns: z.object({ name: z.string(), value: z.string() }),
      file: z.object({ url: z.string(), content: z.string() }).nullable(),
      meta: z.object({ url: z.string(), tag: z.string() }).nullable(),
    })
    .nullable(),
})
export type VerificationRecord = z.infer<typeof verificationRecordSchema>

export const verificationSchema = z.object({
  websiteId: z.string(),
  websiteUrl: z.string(),
  status: z.enum(['verified', 'unverified', 'failed']),
  verified: z.boolean(),
  missing: z.array(z.string()),
  required: z.object({ hosts: z.array(z.string()), allSubdomains: z.boolean() }),
  checking: z.boolean(),
  records: z.array(verificationRecordSchema),
})

export const crawlRulesSchema = z.object({
  sitemapUrls: z.array(z.string()),
  allowedSubdomains: z.array(z.string()),
  schedule: z.object({
    recrawlIntervalHours: z.number(),
    effectiveHours: z.number(),
    minRecrawlHours: z.number(),
    lastCompletedAt: nullableIso,
    nextRunAt: nullableIso,
    blockedBy: z.enum(['off', 'not_verified', 'inactive', 'crawl_unfinished']).nullable(),
  }),
})
export type CrawlRules = z.infer<typeof crawlRulesSchema>

export const widgetSettingsSchema = z.object({
  assistantName: z.string(),
  welcomeMessage: z.string(),
  placeholder: z.string(),
  suggestedQuestions: z.array(z.string()),
  language: z.string(),
  theme: z.enum(['light', 'dark', 'auto']),
  primaryColor: z.string(),
  logoUrl: z.string().nullable(),
  position: z.enum(['bottom-right', 'bottom-left', 'inline']),
  showSources: z.boolean(),
  feedback: z.boolean(),
  poweredBy: z.boolean(),
})
export type WidgetSettings = z.infer<typeof widgetSettingsSchema>

export const widgetSchema = z.object({
  widget: widgetSettingsSchema,
  embed: z.object({ version: z.string(), path: z.string(), aliasPath: z.string(), integrity: z.string(), baseUrl: z.string().nullable() }).nullable(),
})

export const siteWebhookSchema = z.object({
  publicId: z.string(),
  webhookPath: z.string(),
  hasSecret: z.boolean(),
  queued: z.number(),
  limits: z.object({ eventsPerRequest: z.number(), queuedUrls: z.number() }),
})

const limitsSchema = z.object({
  monthlySearches: z.number().nullable(),
  monthlyTokens: z.number().nullable(),
  maxWebsites: z.number().nullable(),
  maxPagesPerWebsite: z.number().nullable(),
  minRecrawlHours: z.number(),
  allowedChatModels: z.array(z.string()),
  overQuota: z.enum(['reject', 'throttle']),
  throttlePerMinute: z.number(),
  keyRpmSecret: z.number(),
  keyRpmBrowser: z.number(),
  softAlertPct: z.number(),
})

/** A client: the company that owns websites, with a plan and a status. */
export const clientSchema = z.object({
  clientId: z.string(),
  name: z.string(),
  companyName: z.string().nullable(),
  contactName: z.string().nullable(),
  contactEmail: z.string().nullable(),
  contactPhone: z.string().nullable(),
  status: clientStatus,
  statusReason: z.string().nullable(),
  plan: z.object({ id: z.number(), code: z.string(), name: z.string() }),
  overrides: z.object({
    monthlySearches: z.number().nullable(),
    monthlyTokens: z.number().nullable(),
    maxWebsites: z.number().nullable(),
    maxPagesPerWebsite: z.number().nullable(),
    minRecrawlHours: z.number().nullable(),
    allowedChatModels: z.array(z.string()).nullable(),
  }),
  limits: limitsSchema,
  websiteCount: z.number(),
  monthUsage: z.object({ searches: z.number(), tokens: z.number() }).optional(),
  deletedAt: nullableIso,
  hardDeleteAfter: nullableIso,
  createdAt: iso,
  updatedAt: iso,
})
export type Client = z.infer<typeof clientSchema>

export const planSchema = z.object({
  id: z.number(),
  code: z.string(),
  name: z.string(),
  monthlySearches: z.number().nullable(),
  monthlyTokens: z.number().nullable(),
  maxWebsites: z.number().nullable(),
  maxPagesPerWebsite: z.number().nullable(),
  minRecrawlHours: z.number(),
  allowedChatModels: z.array(z.string()),
  overQuota: z.enum(['reject', 'throttle']),
  throttlePerMinute: z.number(),
  keyRpmSecret: z.number(),
  keyRpmBrowser: z.number(),
  softAlertPct: z.number(),
  archivedAt: nullableIso,
})
export type Plan = z.infer<typeof planSchema>

export const credentialSchema = z.object({
  id: z.string(),
  kind: z.enum(['secret', 'publishable']),
  lookupPrefix: z.string(),
  scopes: z.array(z.string()),
  label: z.string().nullable(),
  expiresAt: nullableIso,
  lastUsedAt: nullableIso,
  revokedAt: nullableIso,
  overlapUntil: nullableIso,
  createdAt: iso,
  status: z.enum(['active', 'expiring', 'expired', 'revoked']),
})
export type Credential = z.infer<typeof credentialSchema>

export const crawlSchema = z.object({
  id: z.string(),
  kind: z.string(),
  state: z.enum(['queued', 'running', 'paused', 'cancelled', 'completed', 'failed']),
  seedUrl: z.string(),
  maxPages: z.number(),
  robotsStatus: z.number().nullable(),
  frontierTruncated: z.boolean(),
  total: z.number(),
  processed: z.number(),
  unchanged: z.number(),
  failed: z.number(),
  skipped: z.number(),
  rendered: z.number().default(0),
  startedAt: nullableIso,
  finishedAt: nullableIso,
  error: z.string().nullable(),
  createdBy: z.string(),
  createdAt: iso,
})
export type Crawl = z.infer<typeof crawlSchema>

export const frontierRowSchema = z.object({
  id: z.string(),
  url: z.string(),
  depth: z.number(),
  status: z.string(),
  attempts: z.number(),
  httpStatus: z.number().nullable(),
  finalUrl: z.string().nullable(),
  documentId: z.string().nullable(),
  error: z.string().nullable(),
  discoveredFrom: z.string(),
  rendered: z.boolean().default(false),
  updatedAt: iso,
})

export const documentSchema = z.object({
  id: z.string(),
  sourceType: z.string(),
  sourceUrl: z.string(),
  title: z.string().nullable(),
  status: z.string(),
  language: z.string().nullable(),
  bodyChars: z.number(),
  chunkCount: z.number(),
  currentVersion: z.number(),
  liveVersion: z.number().nullable(),
  missCount: z.number(),
  lastFetchedAt: nullableIso,
  lastIndexedAt: nullableIso,
  updatedAt: iso,
})
export type DocumentSummary = z.infer<typeof documentSchema>

export const versionsSchema = z.object({
  currentVersion: z.number(),
  liveVersion: z.number().nullable(),
  items: z.array(
    z.object({ version: z.number(), format: z.string(), title: z.string().nullable(), contentHash: z.string(), chars: z.number(), sourceUrl: z.string(), fetchedAt: nullableIso, createdAt: iso }),
  ),
})

export const chunkSchema = z.object({
  id: z.string(),
  index: z.number(),
  headingContext: z.string().nullable(),
  content: z.string(),
  tokenEstimate: z.number(),
  textSearchConfig: z.string(),
})

export const indexStatusSchema = z.object({
  documents: z.record(z.string(), z.number()),
  chunks: z.number(),
  vectorsBySpace: z.record(z.string(), z.number()),
  activeEmbeddingSpace: z.number().nullable(),
  reembedTargetSpace: z.number().nullable(),
})

const usageSchema = z.object({
  period: z.string(),
  requests: z.number(),
  /** Reported by the provider. */
  inputTokens: z.number(),
  outputTokens: z.number(),
  /** Our estimate where the provider reported none (shown with "≈"). */
  estimatedInputTokens: z.number(),
  byKind: z.record(z.string(), z.object({ requests: z.number(), inputTokens: z.number(), outputTokens: z.number(), estimatedInputTokens: z.number() })),
  estimatedCostUsd: z.number(),
})

export const websiteUsageSchema = z.object({
  quota: z.object({ requests: z.number(), tokens: z.number(), softAlertedAt: nullableIso }),
  searches: z.record(z.string(), z.number()),
  usage: usageSchema,
})

export const overviewSchema = z.object({
  clients: z.object({ pending: z.number(), active: z.number(), inactive: z.number(), suspended: z.number(), pending_deletion: z.number(), total: z.number() }),
  websites: z.object({ active: z.number(), inactive: z.number(), pending_deletion: z.number(), total: z.number() }),
  documents: z.object({ total: z.number(), indexed: z.number(), pending: z.number(), failed: z.number() }),
  chunks: z.number(),
  activeCrawls: z.number(),
  failedJobs: z.object({ documents: z.number(), crawls: z.number(), cmsRuns: z.number() }),
  activeCredentials: z.number(),
  searchesThisMonth: z.number(),
  usage: usageSchema,
})
export type Overview = z.infer<typeof overviewSchema>

const cmsCollectionSchema = z.object({
  slug: z.string(),
  titleField: z.string(),
  slugField: z.string().optional(),
  bodyFields: z.array(z.string()),
  urlPattern: z.string(),
  publishedAtField: z.string().optional(),
  languageField: z.string().optional(),
  publication: z.string(),
})

export const cmsRunSchema = z.object({
  id: z.string(),
  kind: z.string(),
  state: z.string(),
  collections: z.array(z.string()),
  publishedTotal: z.number(),
  processed: z.number(),
  indexed: z.number(),
  unchanged: z.number(),
  removed: z.number(),
  failed: z.number(),
  errors: z.array(z.object({ collection: z.string(), recordId: z.string().nullable(), reason: z.string() })),
  startedAt: nullableIso,
  finishedAt: nullableIso,
  error: z.string().nullable(),
  createdAt: iso,
})
export type CmsRun = z.infer<typeof cmsRunSchema>

export const cmsSourceSchema = z.object({
  publicId: z.string(),
  webhookPath: z.string(),
  enabled: z.boolean(),
  hasApiKey: z.boolean(),
  config: z.object({ baseUrl: z.string(), authCollection: z.string(), collections: z.array(cmsCollectionSchema) }),
  lastSyncedAt: nullableIso,
  documents: z.record(z.string(), z.number()),
  latestRun: cmsRunSchema.nullable(),
})
export type CmsSource = z.infer<typeof cmsSourceSchema>

export const cmsTestSchema = z.object({
  collections: z.array(
    z.object({
      collection: z.string(),
      ok: z.boolean(),
      publishedCount: z.number().optional(),
      sample: z
        .object({ recordId: z.string(), indexable: z.boolean(), reason: z.string().optional(), title: z.string().nullable().optional(), url: z.string().optional(), bodyChars: z.number().optional() })
        .optional(),
      error: z.string().optional(),
    }),
  ),
})

export const auditRowSchema = z.object({
  id: z.string(),
  actorType: z.string(),
  actorId: z.string().nullable(),
  action: z.string(),
  targetType: z.string().nullable(),
  targetId: z.string().nullable(),
  projectId: z.string().nullable(),
  requestId: z.string().nullable(),
  ip: z.string().nullable(),
  details: z.record(z.string(), z.unknown()),
  createdAt: iso,
})
export type AuditRow = z.infer<typeof auditRowSchema>

export const searchResultSchema = z.object({
  answer: z.string(),
  /** Send `token` with the next question to ask a follow-up (ADR-065). */
  conversation: z.object({ id: z.string(), turn: z.number(), token: z.string() }).nullable().default(null),
  grounded: z.boolean(),
  citations: z.array(z.object({ id: z.string(), title: z.string().nullable(), url: z.string(), snippet: z.string() })),
  debug: z
    .object({
      retrieved: z.array(
        z.object({
          id: z.string(),
          title: z.string().nullable(),
          url: z.string(),
          similarity: z.number().nullable(),
          keywordRank: z.number().nullable(),
          rrf: z.number(),
          snippet: z.string(),
        }),
      ),
      model: z.string().nullable(),
      promptTokens: z.number(),
      completionTokens: z.number(),
      threshold: z.number().nullable(),
      topSimilarity: z.number().nullable(),
      /** A follow-up's question as rewritten for the search. */
      standaloneQuery: z.string().nullable().default(null),
    })
    .optional(),
})
export type SearchResult = z.infer<typeof searchResultSchema>

export const spaceSchema = z.object({ id: z.number(), provider: z.string(), model: z.string(), dimensions: z.number(), status: z.string() })

// --- analytics (Phase 7) --------------------------------------------------------------------------------------------

const searchesSchema = z.object({ answered: z.number(), noAnswer: z.number(), errors: z.number(), total: z.number() })
const tokensSchema = z.object({ requests: z.number(), input: z.number(), output: z.number(), estimatedInput: z.number(), unreportedRequests: z.number() })
export const figuresSchema = z.object({
  searches: searchesSchema,
  feedback: z.object({ up: z.number(), down: z.number() }),
  latency: z.object({ p50Ms: z.number().nullable(), p95Ms: z.number().nullable() }),
  tokens: tokensSchema,
  costUsd: z.number(),
})
export type Figures = z.infer<typeof figuresSchema>
export const daySchema = figuresSchema.extend({ day: z.string() })
export type DayFigures = z.infer<typeof daySchema>
export const breakdownSchema = z.object({
  key: z.string(),
  label: z.string(),
  detail: z.string().nullable(),
  searches: searchesSchema,
  feedback: z.object({ up: z.number(), down: z.number() }),
  tokens: tokensSchema,
  costUsd: z.number(),
})
export type BreakdownRow = z.infer<typeof breakdownSchema>
const byKindSchema = z.object({ kind: z.string(), via: z.string(), provider: z.string(), model: z.string(), tokens: tokensSchema, costUsd: z.number() })
export type KindRow = z.infer<typeof byKindSchema>
const seriesSchema = z.object({ range: z.object({ from: z.string(), to: z.string() }), days: z.array(daySchema), totals: figuresSchema, byKind: z.array(byKindSchema) })

export const platformAnalyticsSchema = seriesSchema.extend({
  byClient: z.array(breakdownSchema),
  byWebsite: z.array(breakdownSchema),
  problems: z.array(z.object({ websiteId: z.string(), name: z.string(), host: z.string(), clientId: z.string(), clientName: z.string().nullable(), problems: z.array(z.string()) })),
})
export const clientAnalyticsSchema = seriesSchema.extend({ byWebsite: z.array(breakdownSchema), byKey: z.array(breakdownSchema) })
export const websiteAnalyticsSchema = seriesSchema.extend({ keyId: z.string().nullable(), byKey: z.array(breakdownSchema) })

const questionSchema = z.object({ question: z.string(), asked: z.number(), answered: z.number(), noAnswer: z.number(), disliked: z.number(), lastAskedAt: z.string() })
export type QuestionRow = z.infer<typeof questionSchema>
export const questionsSchema = z.object({ days: z.number(), retentionDays: z.number(), top: z.array(questionSchema), unanswered: z.array(questionSchema) })

export const healthPageSchema = z.object({
  id: z.string(),
  url: z.string(),
  title: z.string().nullable(),
  status: z.string(),
  currentVersion: z.number(),
  liveVersion: z.number().nullable(),
  reason: z.string().nullable(),
  updatedAt: z.string(),
})
export type HealthPage = z.infer<typeof healthPageSchema>
export const healthSchema = z.object({
  pages: z.record(z.string(), z.number()),
  stalePages: z.array(healthPageSchema),
  failedPages: z.array(healthPageSchema),
  lastCrawl: z
    .object({
      id: z.string(),
      kind: z.string(),
      state: z.string(),
      counts: z.object({ total: z.number(), processed: z.number(), unchanged: z.number(), failed: z.number(), skipped: z.number() }),
      startedAt: nullableIso,
      finishedAt: nullableIso,
      error: z.string().nullable(),
      failedUrls: z.array(z.object({ url: z.string(), status: z.string(), httpStatus: z.number().nullable(), reason: z.string().nullable() })),
    })
    .nullable(),
  schedule: crawlRulesSchema.shape.schedule,
  verification: websiteVerificationSchema,
})

const modelPriceSchema = z.object({
  provider: z.string(),
  model: z.string(),
  effectiveFrom: z.string(),
  inputUsdPer1M: z.number(),
  outputUsdPer1M: z.number(),
  createdBy: z.string(),
  createdAt: z.string(),
})
export type ModelPrice = z.infer<typeof modelPriceSchema>
export const modelPricesSchema = z.object({
  prices: z.array(modelPriceSchema),
  fallback: z.object({ inputPer1M: z.number(), outputPer1M: z.number() }),
  models: z.array(z.object({ provider: z.string(), model: z.string(), lastUsedDay: z.string() })),
  repricedFrom: z.string().nullable().optional(),
})
