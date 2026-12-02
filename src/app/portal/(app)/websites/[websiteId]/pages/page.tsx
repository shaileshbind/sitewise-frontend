import type { Metadata } from 'next'

import { Badge, Card, DateTime, EmptyState, ErrorBox, ExternalLink, Pagination, Table } from '@/components/ui'
import { errorMessage } from '@/lib/api'
import { portalApi } from '@/lib/portal/api'

export const metadata: Metadata = { title: 'Pages' }

const STATUSES = ['indexed', 'pending', 'failed', 'tombstoned'] as const

export default async function PortalPagesPage({
  params,
  searchParams,
}: {
  params: Promise<{ websiteId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { websiteId } = await params
  const sp = await searchParams
  const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)
  const status = STATUSES.find((s) => s === one(sp.status))
  const q = (one(sp.q) ?? '').slice(0, 200)
  const page = Math.min(10_000, Math.max(1, Number(one(sp.page)) || 1))
  let data
  try {
    data = await portalApi.pages(websiteId, { status, q, page })
  } catch (err) {
    return <ErrorBox message={errorMessage(err)} />
  }
  const base = `/portal/websites/${websiteId}/pages`
  return (
    <Card title={`Pages (${data.total.toLocaleString('en')})`}>
      <form method="get" action={base} className="row" style={{ marginBottom: 12 }}>
        <label className="sr-only" htmlFor="q">
          Search pages
        </label>
        <input id="q" name="q" defaultValue={q} placeholder="Title or address" />
        <label className="sr-only" htmlFor="status">
          Status
        </label>
        <select id="status" name="status" defaultValue={status ?? ''}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <button type="submit" className="secondary">
          Filter
        </button>
      </form>
      {data.items.length === 0 ? (
        <EmptyState title="No pages.">{q || status ? 'Nothing matches this filter.' : 'Pages appear here once the website has been crawled.'}</EmptyState>
      ) : (
        <Table className="data-table" caption="Pages">
          <thead>
            <tr>
              <th scope="col">Page</th>
              <th scope="col">Status</th>
              <th scope="col">Last indexed</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((d) => (
              <tr key={d.id}>
                <td className="wrap">
                  {d.title || <span className="muted">(no title)</span>}
                  <div className="small-text">
                    <ExternalLink href={d.url} />
                  </div>
                </td>
                <td>
                  <Badge value={d.status} />
                </td>
                <td className="small-text">
                  <DateTime value={d.lastIndexedAt} />
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Pagination basePath={base} params={{ q: q || undefined, status }} page={data.page} pageSize={data.pageSize} total={data.total} />
    </Card>
  )
}
