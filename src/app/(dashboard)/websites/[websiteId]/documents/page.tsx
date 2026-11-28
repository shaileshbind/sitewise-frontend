import Link from 'next/link'

import { SubmitButton } from '@/components/client'
import { ActionForm } from '@/components/forms'
import { Badge, Card, DateTime, EmptyState, ErrorBox, Pagination, Table } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'

import { reindexWebsiteAction, reindexDocumentAction } from '../../../actions'

const STATUSES = ['pending', 'indexed', 'superseded', 'tombstoned', 'failed']

export default async function DocumentsPage({ params, searchParams }: { params: Promise<{ websiteId: string }>; searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  const { websiteId: projectId } = await params
  const sp = await searchParams
  const status = STATUSES.includes(sp.status ?? '') ? sp.status : undefined
  const page = Math.max(1, Number(sp.page) || 1)
  let data
  try {
    data = await api.documents(projectId, { q: sp.q?.slice(0, 200), status, page })
  } catch (err) {
    return <ErrorBox message={errorMessage(err)} />
  }
  const base = `/websites/${projectId}/documents`
  return (
    <Card
      title={`Pages (${data.total})`}
      actions={
        <div className="row">
          <a className="button secondary" href={`/download/websites/${projectId}`}>
            Download all as Markdown (.zip)
          </a>
          <ActionForm action={reindexWebsiteAction.bind(null, projectId)} submitLabel="Re-index all" pendingLabel="Queuing…" className="row" />
        </div>
      }
    >
      <form className="filters" role="search">
        <div className="field">
          <label htmlFor="q">Search</label>
          <input id="q" name="q" defaultValue={sp.q} placeholder="Title or URL" />
        </div>
        <div className="field">
          <label htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={status ?? ''}>
            <option value="">Any</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="secondary">
          Filter
        </button>
      </form>
      {data.items.length === 0 ? (
        <EmptyState title="No pages.">Pages appear after a crawl or a CMS sync. Pending pages are indexed by the worker.</EmptyState>
      ) : (
        <>
          <Table caption="Pages">
            <thead>
              <tr>
                <th>Title / URL</th>
                <th>Source</th>
                <th>Status</th>
                <th>Version</th>
                <th>Chunks</th>
                <th>Last indexed</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.items.map((d) => (
                <tr key={d.id}>
                  <td className="wrap">
                    <Link href={`${base}/${d.id}`}>{d.title || '(untitled)'}</Link>
                    <div className="muted small-text">{d.sourceUrl}</div>
                  </td>
                  <td>{d.sourceType === 'payload' ? 'CMS' : 'website'}</td>
                  <td>
                    <Badge value={d.status} />
                  </td>
                  <td>
                    {d.currentVersion}
                    {d.liveVersion !== null && d.liveVersion !== d.currentVersion ? (
                      <span className="muted small-text" title="Search answers from the live version until the new one is indexed">
                        {' '}
                        (live: {d.liveVersion})
                      </span>
                    ) : null}
                  </td>
                  <td>{d.chunkCount}</td>
                  <td>
                    <DateTime value={d.lastIndexedAt} />
                  </td>
                  <td>
                    {['indexed', 'failed', 'pending'].includes(d.status) ? (
                      <form action={reindexDocumentAction.bind(null, projectId, d.id)}>
                        <SubmitButton className="secondary small">Re-index</SubmitButton>
                      </form>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination basePath={base} params={{ q: sp.q, status }} page={data.page} pageSize={data.pageSize} total={data.total} />
        </>
      )}
    </Card>
  )
}
