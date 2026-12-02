import Link from 'next/link'

/** Server-rendered building blocks shared by the dashboard pages. */

export function PageHeader({ title, description, actions }: { title: string; description?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {description ? <p className="muted">{description}</p> : null}
      </div>
      {actions ? <div className="actions">{actions}</div> : null}
    </div>
  )
}

export function Card({ title, children, actions }: { title?: string; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <section className="card">
      {title || actions ? (
        <div className="card-head">
          {title ? <h2>{title}</h2> : <span />}
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  )
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="card stat">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {hint ? <div className="hint muted">{hint}</div> : null}
    </div>
  )
}

const TONE: Record<string, string> = {
  active: 'good',
  verified: 'good',
  invited: 'info',
  disabled: 'warn',
  unverified: 'warn',
  indexed: 'good',
  completed: 'good',
  done: 'good',
  answered: 'good',
  running: 'info',
  queued: 'info',
  pending: 'info',
  fetching: 'info',
  expiring: 'warn',
  paused: 'warn',
  inactive: 'warn',
  unchanged: 'neutral',
  skipped: 'neutral',
  superseded: 'neutral',
  blocked: 'neutral',
  tombstoned: 'warn',
  gone: 'warn',
  pending_deletion: 'bad',
  failed: 'bad',
  cancelled: 'neutral',
  revoked: 'bad',
  expired: 'bad',
}

export function Badge({ value }: { value: string }) {
  return <span className={`badge badge-${TONE[value] ?? 'neutral'}`}>{value.replace(/_/g, ' ')}</span>
}

export function ProgressBar({ done, total, label }: { done: number; total: number; label: string }) {
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0
  return (
    <div className="progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
      <div className="progress-bar" style={{ width: `${pct}%` }} />
      <span className="progress-text">
        {done.toLocaleString('en')} / {total.toLocaleString('en')} ({pct}%)
      </span>
    </div>
  )
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="empty">
      <p>
        <strong>{title}</strong>
      </p>
      {children ? <div className="muted">{children}</div> : null}
    </div>
  )
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <p className="alert" role="alert">
      {message}
    </p>
  )
}

export function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="notice" role="status">
      {children}
    </p>
  )
}

export function DateTime({ value }: { value: string | null | undefined }) {
  if (!value) return <span className="muted">—</span>
  const d = new Date(value)
  return <time dateTime={value}>{d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC</time>
}

export function Num({ value }: { value: number }) {
  return <>{value.toLocaleString('en')}</>
}

/** Previous/next links that keep the other query parameters. */
export function Pagination({ basePath, params, page, pageSize, total }: { basePath: string; params: Record<string, string | undefined>; page: number; pageSize: number; total: number }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  if (pages <= 1) return null
  const href = (n: number) => {
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, v)
    q.set('page', String(n))
    return `${basePath}?${q}`
  }
  return (
    <nav className="pagination" aria-label="Pagination">
      {page > 1 ? <Link href={href(page - 1)}>← Previous</Link> : <span className="muted">← Previous</span>}
      <span className="muted">
        Page {page} of {pages}
      </span>
      {page < pages ? <Link href={href(page + 1)}>Next →</Link> : <span className="muted">Next →</span>}
    </nav>
  )
}

export function Table({ children, caption, className }: { children: React.ReactNode; caption: string; className?: string }) {
  return (
    <div className="table-wrap">
      <table className={className}>
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  )
}

/** External link to a client's page: opens in a new tab and sends no referrer. */
export function ExternalLink({ href, children }: { href: string; children?: React.ReactNode }) {
  const safe = /^https?:\/\//i.test(href)
  if (!safe) return <span>{children ?? href}</span>
  return (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="ext">
      {children ?? href}
    </a>
  )
}
