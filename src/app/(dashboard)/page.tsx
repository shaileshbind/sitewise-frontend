import type { Metadata } from 'next'

import { requireAdmin } from '@/lib/auth'
import { BackendError, backendFetch, overviewResponseSchema } from '@/lib/backend'

export const metadata: Metadata = { title: 'Overview' }

export default async function OverviewPage() {
  const admin = await requireAdmin()
  let overview: Awaited<ReturnType<typeof loadOverview>> | null = null
  let error: string | null = null
  try {
    overview = await loadOverview(admin.token)
  } catch (err) {
    error = err instanceof BackendError ? `${err.message}${err.requestId ? ` (request ${err.requestId})` : ''}` : 'Could not load the overview.'
  }

  return (
    <>
      <h1 style={{ marginBottom: 4 }}>Overview</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        Platform totals. Documents, crawls and AI usage appear here as those features are added.
      </p>
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : overview ? (
        <section className="stats" aria-label="Platform totals">
          <Stat label="Clients" value={overview.clients.total} />
          <Stat label="Active" value={overview.clients.active} />
          <Stat label="Inactive" value={overview.clients.inactive} />
          <Stat label="Pending deletion" value={overview.clients.pending_deletion} />
          <Stat label="Active credentials" value={overview.activeCredentials} />
        </section>
      ) : null}
    </>
  )
}

function loadOverview(token: string) {
  return backendFetch('/api/admin/v1/overview', overviewResponseSchema, { token })
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="card stat">
      <div className="label">{label}</div>
      <div className="value">{value.toLocaleString('en')}</div>
    </div>
  )
}
