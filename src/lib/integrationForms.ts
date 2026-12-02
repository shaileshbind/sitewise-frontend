import 'server-only'

import { z } from 'zod'

/**
 * Form parsing shared by the admin dashboard and the client dashboard (ADR-066) for keys, origins and widget
 * settings. Each returns the request body for the backend, or an error message for the form.
 */

type Parsed<T> = { body: T; error?: undefined } | { body?: undefined; error: string }

const text = (max: number) => z.string().trim().max(max)
const checkbox = z.preprocess((v) => v === 'on' || v === 'true', z.boolean())
const field = (fd: FormData, name: string) => (fd.get(name) ?? '').toString()

export const invalidMessage = (err: z.ZodError) => err.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ')

export function parseCreateKey(fd: FormData): Parsed<{ kind: 'secret' | 'publishable'; label?: string; expiresAt?: string }> {
  const parsed = z
    .object({ kind: z.enum(['secret', 'publishable']), label: text(100), expiresAt: z.string().trim() })
    .safeParse({ kind: field(fd, 'kind'), label: field(fd, 'label'), expiresAt: field(fd, 'expiresAt') })
  if (!parsed.success) return { error: invalidMessage(parsed.error) }
  const expires = parsed.data.expiresAt ? new Date(`${parsed.data.expiresAt}T23:59:59Z`) : null
  if (expires && Number.isNaN(expires.getTime())) return { error: 'expiresAt: not a valid date' }
  return { body: { kind: parsed.data.kind, label: parsed.data.label || undefined, expiresAt: expires?.toISOString() } }
}

export function parseOrigins(fd: FormData): Parsed<string[]> {
  const origins = field(fd, 'origins')
    .split(/[\n,]+/)
    .map((o) => o.trim())
    .filter(Boolean)
  if (origins.length > 50) return { error: 'At most 50 origins.' }
  return { body: origins }
}

const widgetFormSchema = z.object({
  assistantName: text(60).min(1, 'is required'),
  welcomeMessage: text(300),
  placeholder: text(100),
  suggestedQuestions: z.string(),
  language: z.string().trim().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}$/, 'a language tag such as en or fr-CA'),
  theme: z.enum(['light', 'dark', 'auto']),
  primaryColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'a colour such as #2f5bea'),
  logoUrl: z.union([z.literal(''), z.string().trim().url().startsWith('https://', 'must be an https URL')]),
  position: z.enum(['bottom-right', 'bottom-left', 'inline']),
  showSources: checkbox,
  feedback: checkbox,
  poweredBy: checkbox,
})

export function parseWidget(fd: FormData): Parsed<Record<string, unknown>> {
  const raw = Object.fromEntries(Object.keys(widgetFormSchema.shape).map((k) => [k, ['showSources', 'feedback', 'poweredBy'].includes(k) ? fd.get(k) : field(fd, k)]))
  const parsed = widgetFormSchema.safeParse(raw)
  if (!parsed.success) return { error: invalidMessage(parsed.error) }
  const questions = parsed.data.suggestedQuestions
    .split('\n')
    .map((q) => q.trim())
    .filter(Boolean)
  if (questions.length > 6) return { error: 'At most 6 suggested questions.' }
  return { body: { ...parsed.data, suggestedQuestions: questions, logoUrl: parsed.data.logoUrl || null } }
}

/** A key's overlap when it is rotated: hours the old key keeps working (default 24). */
export function parseOverlap(fd: FormData): Parsed<number> {
  const raw = field(fd, 'overlapHours').trim()
  const n = raw === '' ? 24 : Number(raw)
  if (!Number.isInteger(n) || n < 0 || n > 168) return { error: 'overlapHours: must be a whole number from 0 to 168' }
  return { body: n }
}

export const teamInviteSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('enter an email address')).pipe(z.string().max(320)),
  name: text(200),
  role: z.enum(['owner', 'member']),
})

export function parseInvite(fd: FormData): Parsed<{ email: string; name?: string; role: 'owner' | 'member' }> {
  const parsed = teamInviteSchema.safeParse({ email: field(fd, 'email'), name: field(fd, 'name'), role: field(fd, 'role') })
  if (!parsed.success) return { error: invalidMessage(parsed.error) }
  return { body: { email: parsed.data.email, role: parsed.data.role, ...(parsed.data.name ? { name: parsed.data.name } : {}) } }
}

export const TEAM_ROW_ACTIONS = ['make-owner', 'make-member', 'enable', 'disable', 'end-sessions', 'remove'] as const
export type TeamRowAction = (typeof TEAM_ROW_ACTIONS)[number]
