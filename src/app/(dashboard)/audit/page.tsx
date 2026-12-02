import type { Metadata } from 'next'
import Link from 'next/link'

import { DateTime, EmptyState, ErrorBox, PageHeader, Table } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'

export const metadata: Metadata = { title: 'Audit log' }

type Search = { projectId?: string; action?: string; actorId?: string; from?: string; to?: string; before?: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DAY = /^\d{4}-\d{2}-\d{2}$/

export default async function AuditPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams
  const q = {
    projectId: sp.projectId && UUID.test(sp.projectId.trim()) ? sp.projectId.trim() : undefined,
    action: sp.action?.trim().slice(0, 100) || undefined,
    actorId: sp.actorId?.trim().slice(0, 100) || undefined,
    from: sp.from && DAY.test(sp.from) ? `${sp.from}T00:00:00Z` : undefined,
    to: sp.to && DAY.test(sp.to) ? `${sp.to}T23:59:59Z` : undefined,
    before: sp.before && /^\d{1,18}$/.test(sp.before) ? sp.before : undefined,
  }
  let data
  let error: string | null = null
  try {
    data = await api.audit(q)
  } catch (err) {
    error = errorMessage(err)
  }
  const keep = new URLSearchParams(Object.entries({ projectId: sp.projectId, action: sp.action, actorId: sp.actorId, from: sp.from, to: sp.to }).filter(([, v]) => v) as [string, string][])

  return (
    <>
      <PageHeader title="Audit log" description="Every administrative action, credential event and refused request, newest first. Entries can't be changed or deleted." />
      <form className="filters" role="search">
        <div className="field">
          <label htmlFor="projectId">Website ID</label>
          <input id="projectId" name="projectId" defaultValue={sp.projectId} placeholder="any" />
        </div>
        <div className="field">
          <label htmlFor="action">Action</label>
          <input id="action" name="action" defaultValue={sp.action} placeholder="e.g. credential.revoke" />
        </div>
        <div className="field">
          <label htmlFor="actorId">Actor ID</label>
          <input id="actorId" name="actorId" defaultValue={sp.actorId} />
        </div>
        <div className="field">
          <label htmlFor="from">From</label>
          <input id="from" name="from" type="date" defaultValue={sp.from} />
        </div>
        <div className="field">
          <label htmlFor="to">To</label>
          <input id="to" name="to" type="date" defaultValue={sp.to} />
        </div>
        <button type="submit" className="secondary">
          Filter
        </button>
      </form>
      {error ? <ErrorBox message={error} /> : null}
      {data && data.items.length === 0 ? <EmptyState title="No entries match these filters." /> : null}
      {data && data.items.length > 0 ? (
        <>
          <Table caption="Audit log">
            <thead>
              <tr>
                <th>When</th>
                <th>Action</th>
                <th>Actor</th>
                <th>Target</th>
                <th>Website</th>
                <th>Details</th>
                <th>Request</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((a) => (
                <tr key={a.id}>
                  <td>
                    <DateTime value={a.createdAt} />
                  </td>
                  <td>
                    <code>{a.action}</code>
                  </td>
                  <td>
                    {a.actorType}
                    {a.actorId ? <span className="muted"> {a.actorId}</span> : null}
                    {a.ip ? <div className="muted small-text">{a.ip}</div> : null}
                  </td>
                  <td className="wrap small-text">{a.targetType ? `${a.targetType} ${a.targetId ?? ''}` : '—'}</td>
                  <td>{a.projectId ? <Link href={`/websites/${a.projectId}`}>{a.projectId.slice(0, 8)}…</Link> : '—'}</td>
                  <td className="wrap small-text">
                    <code>{JSON.stringify(a.details)}</code>
                  </td>
                  <td className="small-text muted">{a.requestId ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          {data.nextBefore ? (
            <nav className="pagination" aria-label="Pagination">
              <Link href={`/audit?${new URLSearchParams([...keep.entries(), ['before', data.nextBefore]])}`}>Older →</Link>
            </nav>
          ) : null}
        </>
      ) : null}
    </>
  )
}
