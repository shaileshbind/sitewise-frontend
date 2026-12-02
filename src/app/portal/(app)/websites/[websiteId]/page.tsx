import type { Metadata } from 'next'

import { Badge, Card, DateTime, ErrorBox, Num, Stat, Table } from '@/components/ui'
import { errorMessage } from '@/lib/api'
import { portalApi } from '@/lib/portal/api'
import type { WebsiteDetail } from '@/lib/portal/schemas'

export const metadata: Metadata = { title: 'Website' }

type Page = WebsiteDetail['health']['failedPages'][number]

function Pages({ rows, caption }: { rows: Page[]; caption: string }) {
  return (
    <Table className="data-table" caption={caption}>
      <thead>
        <tr>
          <th scope="col">Page</th>
          <th scope="col">Status</th>
          <th scope="col">Reason</th>
          <th scope="col">Updated</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((d) => (
          <tr key={d.id}>
            <td className="wrap">
              {d.title || d.url}
              <div className="muted small-text">{d.url}</div>
            </td>
            <td>
              <Badge value={d.status} />
            </td>
            <td className="wrap small-text">{d.reason ?? <span className="muted">—</span>}</td>
            <td className="small-text">
              <DateTime value={d.updatedAt} />
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  )
}

export default async function PortalWebsitePage({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId } = await params
  let detail
  try {
    detail = await portalApi.website(websiteId)
  } catch (err) {
    return <ErrorBox message={errorMessage(err)} />
  }
  const { health, schedule } = detail
  const p = health.pages
  return (
    <Card title="Index health">
      <section className="stats" aria-label="Pages by status" style={{ marginTop: 0 }}>
        <Stat label="Indexed" value={<Num value={p.indexed ?? 0} />} />
        <Stat label="Waiting" value={<Num value={p.pending ?? 0} />} hint="crawled, not yet indexed" />
        <Stat label="Stale" value={<Num value={p.stale ?? 0} />} hint="answers still come from an older version" />
        <Stat label="Failed" value={<Num value={p.failed ?? 0} />} />
        <Stat label="Removed" value={<Num value={p.tombstoned ?? 0} />} hint="gone from the site" />
      </section>
      <dl className="kv">
        <dt>Last crawl</dt>
        <dd>
          {health.lastCrawl ? (
            <>
              <Badge value={health.lastCrawl.state} /> {health.lastCrawl.counts.processed.toLocaleString('en')} of {health.lastCrawl.counts.total.toLocaleString('en')} pages,{' '}
              {health.lastCrawl.counts.failed.toLocaleString('en')} failed · <DateTime value={health.lastCrawl.finishedAt ?? health.lastCrawl.startedAt} />
            </>
          ) : (
            <span className="muted">not crawled yet</span>
          )}
        </dd>
        <dt>Next crawl</dt>
        <dd>
          {schedule.nextRunAt ? <DateTime value={schedule.nextRunAt} /> : <span className="muted">none scheduled{schedule.blockedBy ? ` (${schedule.blockedBy.replace(/_/g, ' ')})` : ''}</span>}
          {schedule.effectiveHours ? <span className="muted small-text"> · every {schedule.effectiveHours} h</span> : null}
        </dd>
      </dl>
      {health.failedPages.length ? (
        <>
          <h3>Failed pages</h3>
          <Pages rows={health.failedPages} caption="Failed pages" />
        </>
      ) : null}
      {health.stalePages.length ? (
        <>
          <h3>Stale pages</h3>
          <Pages rows={health.stalePages} caption="Stale pages" />
        </>
      ) : null}
      {health.lastCrawl?.failedUrls.length ? (
        <>
          <h3>Addresses the last crawl couldn’t fetch</h3>
          <Table className="data-table" caption="Addresses the last crawl couldn't fetch">
            <thead>
              <tr>
                <th scope="col">URL</th>
                <th scope="col">Status</th>
                <th scope="col">Reason</th>
              </tr>
            </thead>
            <tbody>
              {health.lastCrawl.failedUrls.map((u) => (
                <tr key={u.url}>
                  <td className="wrap small-text">{u.url}</td>
                  <td>
                    <Badge value={u.status} /> {u.httpStatus ? <span className="muted small-text">HTTP {u.httpStatus}</span> : null}
                  </td>
                  <td className="wrap small-text">{u.reason ?? <span className="muted">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </>
      ) : null}
    </Card>
  )
}
