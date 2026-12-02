import { z } from 'zod'

import { breakdownSchema, credentialSchema, daySchema, figuresSchema, healthPageSchema, questionsSchema, widgetSchema } from '../schemas'

/**
 * Responses of the backend's client dashboard API (ADR-066), validated like the admin API's. Analytics carry no cost
 * figures: those are the platform's own.
 */

const iso = z.string()
const nullableIso = z.string().nullable()

export const sessionGrantSchema = z.object({ token: z.string().regex(/^rag_cs_[A-Za-z0-9_-]{43}$/), expiresAt: iso })

export const linkInfoSchema = z.object({
  link: z.object({ kind: z.enum(['invite', 'reset']), email: z.string(), name: z.string().nullable(), clientName: z.string(), expiresAt: iso }),
})
export type LinkInfo = z.infer<typeof linkInfoSchema>['link']

export const meSchema = z.object({
  user: z.object({ id: z.string(), email: z.string(), name: z.string().nullable(), role: z.enum(['owner', 'member']) }),
  client: z.object({ clientId: z.string(), name: z.string(), status: z.string() }),
})
export type Me = z.infer<typeof meSchema>

export const portalWebsiteSchema = z.object({
  websiteId: z.string(),
  name: z.string(),
  websiteUrl: z.string(),
  websiteHost: z.string(),
  includeSubdomains: z.boolean(),
  status: z.string(),
  publicSearch: z.boolean(),
  allowedOrigins: z.array(z.string()),
  verification: z.object({ status: z.string(), verified: z.boolean() }),
  createdAt: iso,
})
export type PortalWebsite = z.infer<typeof portalWebsiteSchema>

const limit = z.number().nullable()
export const overviewSchema = z.object({
  client: z.object({
    clientId: z.string(),
    name: z.string(),
    status: z.string(),
    plan: z.object({ name: z.string() }),
    limits: z.object({ monthlySearches: limit, monthlyTokens: limit, maxWebsites: limit, maxPagesPerWebsite: limit }),
  }),
  usage: z.object({ period: z.string(), searches: z.number(), tokens: z.number() }),
  websites: z.array(portalWebsiteSchema.extend({ pages: z.record(z.string(), z.number()), lastCrawl: z.object({ state: z.string(), finishedAt: nullableIso }).nullable() })),
})

export const websiteDetailSchema = z.object({
  website: portalWebsiteSchema,
  health: z.object({
    pages: z.record(z.string(), z.number()),
    stalePages: z.array(healthPageSchema),
    failedPages: z.array(healthPageSchema),
    lastCrawl: z
      .object({
        kind: z.string(),
        state: z.string(),
        counts: z.object({ total: z.number(), processed: z.number(), unchanged: z.number(), failed: z.number(), skipped: z.number() }),
        startedAt: nullableIso,
        finishedAt: nullableIso,
        error: z.string().nullable(),
        failedUrls: z.array(z.object({ url: z.string(), status: z.string(), httpStatus: z.number().nullable(), reason: z.string().nullable() })),
      })
      .nullable(),
  }),
  schedule: z.object({ effectiveHours: z.number(), lastCompletedAt: nullableIso, nextRunAt: nullableIso, blockedBy: z.string().nullable() }),
})
export type WebsiteDetail = z.infer<typeof websiteDetailSchema>

export const pagesSchema = z.object({
  items: z.array(
    z.object({ id: z.string(), url: z.string(), title: z.string().nullable(), status: z.string(), language: z.string().nullable(), lastIndexedAt: nullableIso, updatedAt: iso }),
  ),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
})

export const analyticsSchema = z.object({
  range: z.object({ from: z.string(), to: z.string() }),
  days: z.array(daySchema.omit({ costUsd: true })),
  totals: figuresSchema.omit({ costUsd: true }),
  byKey: z.array(breakdownSchema.omit({ costUsd: true })),
})

export { questionsSchema, widgetSchema }

export const keySchema = credentialSchema.extend({ createdByTeam: z.boolean() })
export type Key = z.infer<typeof keySchema>

export const clientUserSchema = z.object({
  id: z.string(),
  clientId: z.string(),
  email: z.string(),
  name: z.string().nullable(),
  role: z.enum(['owner', 'member']),
  status: z.enum(['invited', 'active', 'disabled']),
  lastLoginAt: nullableIso,
  createdAt: iso,
  openLink: z.object({ kind: z.enum(['invite', 'reset']), expiresAt: iso }).nullable(),
  activeSessions: z.number(),
})
export type ClientUser = z.infer<typeof clientUserSchema>

export const issuedLinkSchema = z.object({ user: clientUserSchema, link: z.object({ token: z.string().regex(/^rag_cl_[A-Za-z0-9_-]{43}$/), kind: z.enum(['invite', 'reset']), expiresAt: iso }) })
