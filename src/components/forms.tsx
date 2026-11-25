'use client'

import Link from 'next/link'
import { useActionState } from 'react'

import type { ActionState, PlaygroundState } from '@/app/(dashboard)/actions'

import { SecretOnce, SubmitButton, submitKeepingValues } from './client'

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
}: {
  action: Action
  submitLabel: string
  pendingLabel?: string
  children?: React.ReactNode
  danger?: boolean
  confirm?: string
  className?: string
  successExtra?: (s: ActionState) => React.ReactNode
}) {
  const [state, formAction, pending] = useActionState(action, {})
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
      <SubmitButton className={danger ? 'danger' : undefined} pendingLabel={pendingLabel} confirm={confirm} pending={pending}>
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
  const id = `f-${name}`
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
  const id = `f-${name}`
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
  const id = `f-${name}`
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

/** Creating a client: on success, the secret key once and a link to the new client. */
export function NewClientForm({ action }: { action: Action }) {
  return (
    <ActionForm
      action={action}
      submitLabel="Create client"
      pendingLabel="Checking the website and creating…"
      successExtra={(s) =>
        s.projectId ? (
          <p>
            <Link href={`/clients/${s.projectId}`}>Open the client →</Link>
          </p>
        ) : null
      }
    >
      <div className="form-grid">
        <Field label="Name" name="name" required />
        <Field label="Website URL" name="websiteUrl" type="url" placeholder="https://www.example.com" required help="One primary website. Only public http(s) addresses are accepted." />
        <Field label="Contact name (optional)" name="contactName" />
        <Field label="Contact email (optional)" name="contactEmail" type="email" />
      </div>
      <Checkbox label="Also crawl subdomains of this site" name="includeSubdomains" />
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
              <p className="answer">{r.answer}</p>
              {r.citations.length ? (
                <ol className="citations">
                  {r.citations.map((c) => (
                    <li key={c.id}>
                      <strong>[{c.id}]</strong> {c.title ?? c.url} —{' '}
                      <a href={c.url} target="_blank" rel="noopener noreferrer nofollow" className="ext">
                        {c.url}
                      </a>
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
