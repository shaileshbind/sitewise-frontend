'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useActionState, useEffect, useId } from 'react'

import type { ActionState, PlaygroundState } from '@/app/(dashboard)/actions'
import type { Client, Plan } from '@/lib/schemas'

import { SecretOnce, SubmitButton, submitKeepingValues } from './client'
import { ExternalLink } from './ui'

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>

/**
 * A form bound to a server action: shows the error, the success message, or a one-time secret returned by the
 * action. The secret exists only in this component's state and is gone on reload.
 */
export function ActionForm({
  action,
  submitLabel,
  pendingLabel,
  children,
  danger,
  confirm,
  className,
  successExtra,
  redirectOnSuccess,
}: {
  action: Action
  submitLabel: string
  pendingLabel?: string
  children?: React.ReactNode
  danger?: boolean
  confirm?: string
  className?: string
  successExtra?: (s: ActionState) => React.ReactNode
  /** After a successful submit, keep the button disabled (no second submit) and go to this path. */
  redirectOnSuccess?: string
}) {
  const [state, formAction, pending] = useActionState(action, {})
  const router = useRouter()
  const redirecting = !!(state.ok && redirectOnSuccess)
  useEffect(() => {
    if (redirecting) router.replace(redirectOnSuccess!)
  }, [redirecting, redirectOnSuccess, router])
  return (
    <form action={formAction} onSubmit={submitKeepingValues(formAction)} className={className} noValidate>
      {state.error ? (
        <p className="alert" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.secret ? <SecretOnce label={state.secretLabel ?? 'Secret'} value={state.secret} /> : null}
      {state.message ? (
        <pre className="notice" role="status">
          {state.message}
        </pre>
      ) : null}
      {state.ok && successExtra ? successExtra(state) : null}
      {children}
      <SubmitButton className={danger ? 'danger' : undefined} pendingLabel={redirecting ? 'Redirecting…' : pendingLabel} confirm={confirm} pending={pending || redirecting}>
        {submitLabel}
      </SubmitButton>
    </form>
  )
}

export function Field({
  label,
  name,
  defaultValue,
  type = 'text',
  help,
  required,
  placeholder,
  min,
  max,
  step,
}: {
  label: string
  name: string
  defaultValue?: string | number | null
  type?: string
  help?: React.ReactNode
  required?: boolean
  placeholder?: string
  min?: number
  max?: number
  step?: number | string
}) {
  // Unique per instance: a page may show the same form several times (e.g. one per plan).
  const id = `f-${name}-${useId()}`
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} name={name} type={type} defaultValue={defaultValue ?? ''} required={required} placeholder={placeholder} min={min} max={max} step={step} aria-describedby={help ? `${id}-help` : undefined} />
      {help ? (
        <span id={`${id}-help`} className="help">
          {help}
        </span>
      ) : null}
    </div>
  )
}

export function TextArea({ label, name, defaultValue, help, rows = 4, code }: { label: string; name: string; defaultValue?: string; help?: React.ReactNode; rows?: number; code?: boolean }) {
  // Unique per instance: a page may show the same form several times (e.g. one per plan).
  const id = `f-${name}-${useId()}`
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} name={name} defaultValue={defaultValue ?? ''} rows={rows} className={code ? 'code' : undefined} spellCheck={!code} aria-describedby={help ? `${id}-help` : undefined} />
      {help ? (
        <span id={`${id}-help`} className="help">
          {help}
        </span>
      ) : null}
    </div>
  )
}

export function Select({ label, name, defaultValue, options, help }: { label: string; name: string; defaultValue?: string; options: [string, string][]; help?: React.ReactNode }) {
  // Unique per instance: a page may show the same form several times (e.g. one per plan).
  const id = `f-${name}-${useId()}`
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} name={name} defaultValue={defaultValue}>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
      {help ? <span className="help">{help}</span> : null}
    </div>
  )
}

export function Checkbox({ label, name, defaultChecked }: { label: string; name: string; defaultChecked?: boolean }) {
  return (
    <label className="check">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} /> {label}
    </label>
  )
}

/** Adding a website to a client: on success, the secret key once and a link to the new website. */
export function NewWebsiteForm({ action }: { action: Action }) {
  return (
    <ActionForm
      action={action}
      submitLabel="Add website"
      pendingLabel="Checking the website and creating…"
      successExtra={(s) =>
        s.projectId ? (
          <p>
            <Link href={`/websites/${s.projectId}`}>Open the website →</Link>
          </p>
        ) : null
      }
    >
      <div className="form-grid">
        <Field label="Name" name="name" required />
        <Field label="Website URL" name="websiteUrl" type="url" placeholder="https://www.example.com" required help="Only public http(s) addresses are accepted." />
        <Field label="Technical contact name (optional)" name="contactName" />
        <Field label="Technical contact email (optional)" name="contactEmail" type="email" />
      </div>
      <Checkbox label="Also crawl subdomains of this site" name="includeSubdomains" />
    </ActionForm>
  )
}

type ClientValues = Partial<Client>

/** Client details, plan and plan overrides. Empty override fields mean "use the plan's value". */
export function ClientForm({
  action,
  plans,
  client,
  submitLabel,
  redirectOnSuccess,
}: {
  action: Action
  plans: Plan[]
  client?: ClientValues
  submitLabel: string
  redirectOnSuccess?: string
}) {
  const o = client?.overrides
  return (
    <ActionForm
      action={action}
      submitLabel={submitLabel}
      redirectOnSuccess={redirectOnSuccess}
      successExtra={(s) =>
        s.clientId ? (
          <p>
            <Link href={`/clients/${s.clientId}`}>Open the client →</Link>
          </p>
        ) : null
      }
    >
      <div className="form-grid">
        <Field label="Name" name="name" defaultValue={client?.name} required />
        <Field label="Company name (optional)" name="companyName" defaultValue={client?.companyName} />
        <Field label="Contact name (optional)" name="contactName" defaultValue={client?.contactName} />
        <Field label="Contact email (optional)" name="contactEmail" type="email" defaultValue={client?.contactEmail} />
        <Field label="Contact phone (optional)" name="contactPhone" defaultValue={client?.contactPhone} />
        <Select label="Plan" name="planId" defaultValue={String(client?.plan?.id ?? plans[0]?.id ?? '')} options={plans.map((p) => [String(p.id), p.name])} />
      </div>
      <details>
        <summary>Override the plan&apos;s limits for this client</summary>
        <div className="form-grid">
          <Field label="Searches per month" name="monthlySearches" type="number" min={0} defaultValue={o?.monthlySearches} />
          <Field label="Tokens per month" name="monthlyTokens" type="number" min={0} defaultValue={o?.monthlyTokens} />
          <Field label="Websites" name="maxWebsites" type="number" min={1} defaultValue={o?.maxWebsites} />
          <Field label="Pages per website" name="maxPagesPerWebsite" type="number" min={1} defaultValue={o?.maxPagesPerWebsite} />
          <Field label="Shortest recrawl interval (hours)" name="minRecrawlHours" type="number" min={1} defaultValue={o?.minRecrawlHours} />
          <Field label="Allowed answer models" name="allowedChatModels" defaultValue={o?.allowedChatModels?.join(', ')} help="Comma-separated. Empty: the plan's list." />
        </div>
      </details>
    </ActionForm>
  )
}

/** A plan's limits. Empty number fields mean unlimited. */
export function PlanForm({ action, plan, submitLabel }: { action: Action; plan?: Plan; submitLabel: string }) {
  return (
    <ActionForm action={action} submitLabel={submitLabel}>
      <div className="form-grid">
        <Field label="Code" name="code" defaultValue={plan?.code} required help="Lowercase letters, digits, dashes." />
        <Field label="Name" name="name" defaultValue={plan?.name} required />
        <Field label="Searches per month" name="monthlySearches" type="number" min={0} defaultValue={plan?.monthlySearches} help="Empty: unlimited" />
        <Field label="Tokens per month" name="monthlyTokens" type="number" min={0} defaultValue={plan?.monthlyTokens} help="Empty: unlimited" />
        <Field label="Websites" name="maxWebsites" type="number" min={1} defaultValue={plan?.maxWebsites} help="Empty: unlimited" />
        <Field label="Pages per website" name="maxPagesPerWebsite" type="number" min={1} defaultValue={plan?.maxPagesPerWebsite} help="Empty: the server's limit" />
        <Field label="Shortest recrawl interval (hours)" name="minRecrawlHours" type="number" min={1} defaultValue={plan?.minRecrawlHours ?? 24} required />
        <Field label="Allowed answer models" name="allowedChatModels" defaultValue={plan?.allowedChatModels.join(', ')} help="Comma-separated. Empty: the platform default only." />
        <Select label="Over the monthly quota" name="overQuota" defaultValue={plan?.overQuota ?? 'reject'} options={[['reject', 'Refuse searches'], ['throttle', 'Keep serving a few a minute']]} />
        <Field label="Throttled searches per minute" name="throttlePerMinute" type="number" min={1} max={60} defaultValue={plan?.throttlePerMinute ?? 2} required />
        <Field label="Secret key requests per minute" name="keyRpmSecret" type="number" min={1} defaultValue={plan?.keyRpmSecret ?? 60} required />
        <Field label="Browser key requests per minute" name="keyRpmBrowser" type="number" min={1} defaultValue={plan?.keyRpmBrowser ?? 20} required />
        <Field label="Alert at (% of quota)" name="softAlertPct" type="number" min={1} max={100} defaultValue={plan?.softAlertPct ?? 80} required />
      </div>
      {plan ? <Checkbox label="Archived (no new clients can choose it)" name="archived" defaultChecked={!!plan.archivedAt} /> : null}
    </ActionForm>
  )
}

export function PlaygroundForm({ action }: { action: (prev: PlaygroundState, fd: FormData) => Promise<PlaygroundState> }) {
  const [state, formAction, pending] = useActionState(action, {})
  const r = state.result
  return (
    <>
      <form action={formAction} onSubmit={submitKeepingValues(formAction)} className="card">
        <div className="field">
          <label htmlFor="q">Question</label>
          <textarea id="q" name="query" rows={2} maxLength={500} defaultValue={state.query} placeholder="Ask what a visitor of this site would ask" />
        </div>
        {r?.conversation ? (
          <>
            <input key={r.conversation.token} type="hidden" name="conversation" defaultValue={r.conversation.token} />
            <Checkbox key={`f-${r.conversation.token}`} name="followUp" defaultChecked label={`Ask as a follow-up to this answer (turn ${r.conversation.turn + 1})`} />
          </>
        ) : null}
        <div className="row">
          <SubmitButton pendingLabel="Searching…" pending={pending}>
            Ask
          </SubmitButton>
          <span className="muted small-text">Uses one answer request from the AI budget when relevant content is found.</span>
        </div>
      </form>

      <div aria-live="polite" aria-busy={pending}>
        {state.error ? (
          <p className="alert" role="alert">
            {state.error}
          </p>
        ) : null}
        {r ? (
          <>
            <section className="card">
              <div className="card-head">
                <h2>Answer</h2>
                <span className={`badge ${r.grounded ? 'badge-good' : 'badge-warn'}`}>{r.grounded ? 'grounded' : 'not answered'}</span>
              </div>
              {r.conversation && r.conversation.turn > 1 ? (
                <p className="muted small-text">
                  Turn {r.conversation.turn} of a conversation{r.debug?.standaloneQuery ? <> · searched as: “{r.debug.standaloneQuery}”</> : null}
                </p>
              ) : null}
              <p className="answer">{r.answer}</p>
              {r.citations.length ? (
                <ol className="citations">
                  {r.citations.map((c) => (
                    <li key={c.id}>
                      <strong>[{c.id}]</strong> {c.title ?? c.url} —{' '}
                      <ExternalLink href={c.url} />
                      <div className="muted small-text">{c.snippet}</div>
                    </li>
                  ))}
                </ol>
              ) : null}
            </section>
            {r.debug ? (
              <section className="card">
                <div className="card-head">
                  <h2>Retrieved chunks</h2>
                  <span className="muted small-text">
                    model {r.debug.model ?? '— (not called)'} · tokens {r.debug.promptTokens} in / {r.debug.completionTokens} out · threshold{' '}
                    {r.debug.threshold ?? 'not set'} · best similarity {r.debug.topSimilarity?.toFixed(3) ?? '—'}
                  </span>
                </div>
                {r.debug.retrieved.length === 0 ? (
                  <p className="muted">Nothing relevant was retrieved, so the model wasn&apos;t called.</p>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <caption className="sr-only">Retrieved chunks and scores</caption>
                      <thead>
                        <tr>
                          <th>Id</th>
                          <th>Source</th>
                          <th>Similarity</th>
                          <th>Keyword</th>
                          <th>RRF</th>
                          <th>Snippet</th>
                        </tr>
                      </thead>
                      <tbody>
                        {r.debug.retrieved.map((c) => (
                          <tr key={c.id}>
                            <td>{c.id}</td>
                            <td className="wrap">{c.title ?? c.url}</td>
                            <td>{c.similarity?.toFixed(3) ?? '—'}</td>
                            <td>{c.keywordRank?.toFixed(3) ?? '—'}</td>
                            <td>{c.rrf.toFixed(4)}</td>
                            <td className="wrap small-text">{c.snippet}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ) : null}
          </>
        ) : null}
      </div>
    </>
  )
}
