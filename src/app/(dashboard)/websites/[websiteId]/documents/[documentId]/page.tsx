import Link from 'next/link'
import { notFound } from 'next/navigation'

import { SubmitButton } from '@/components/client'
import { Badge, Card, DateTime, EmptyState, ErrorBox, ExternalLink, Table } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import { BackendError } from '@/lib/backend'

import { excludePageAction, reindexDocumentAction } from '../../../../actions'

export default async function DocumentPage({ params }: { params: Promise<{ websiteId: string; documentId: string }> }) {
  const { websiteId: projectId, documentId } = await params
  if (!/^\d{1,18}$/.test(documentId)) notFound()
  let data
  try {
    const [doc, chunks, versions] = await Promise.all([api.document(documentId), api.chunks(documentId), api.versions(documentId)])
    data = { doc, chunks, versions }
  } catch (err) {
    if (err instanceof BackendError && err.status === 404) notFound()
    return <ErrorBox message={errorMessage(err)} />
  }
  const { doc, chunks, versions } = data
  // A page ID from another website's URL path is not shown here.
  if (doc.projectId !== projectId) notFound()
  const stale = doc.liveVersion !== null && doc.liveVersion !== doc.currentVersion

  return (
    <>
      <p className="small-text" style={{ marginTop: 0 }}>
        <Link href={`/websites/${projectId}/documents`}>← All pages</Link>
      </p>
      <Card
        title={doc.title || '(untitled)'}
        actions={
          <div className="row">
            <a className="button secondary small" href={`/download/pages/${doc.id}`}>
              Download Markdown
            </a>
            {['indexed', 'failed', 'pending'].includes(doc.status) ? (
              <form action={reindexDocumentAction.bind(null, projectId, doc.id)}>
                <SubmitButton className="secondary small">Re-index</SubmitButton>
              </form>
            ) : null}
            <form action={excludePageAction.bind(null, projectId, doc.sourceUrl)}>
              <SubmitButton className="danger small" confirm="Remove this page from search and keep it out of future crawls?">
                Exclude page
              </SubmitButton>
            </form>
          </div>
        }
      >
        <dl className="kv">
          <dt>URL</dt>
          <dd>
            <ExternalLink href={doc.sourceUrl} />
          </dd>
          <dt>Source</dt>
          <dd>{doc.sourceType === 'payload' ? 'CMS' : 'website crawl'}</dd>
          <dt>Status</dt>
          <dd>
            <Badge value={doc.status} /> {stale ? <Badge value="stale" /> : null}
          </dd>
          <dt>Version</dt>
          <dd>
            {doc.currentVersion}
            {doc.liveVersion === null
              ? ' (not searchable yet)'
              : stale
                ? ` (search still answers from version ${doc.liveVersion} until this one is indexed)`
                : ' (searchable)'}
          </dd>
          <dt>Language</dt>
          <dd>{doc.language ?? '—'}</dd>
          <dt>Text</dt>
          <dd>{doc.bodyChars.toLocaleString('en')} characters</dd>
          <dt>Last fetched</dt>
          <dd>
            <DateTime value={doc.lastFetchedAt} />
          </dd>
          <dt>Last indexed</dt>
          <dd>
            <DateTime value={doc.lastIndexedAt} />
          </dd>
        </dl>
      </Card>

      <Card title={`Markdown (version ${doc.currentVersion})`}>
        <pre className="markdown">{doc.body}</pre>
      </Card>

      <Card title={`Versions (${versions.items.length})`}>
        <Table caption="Versions">
          <thead>
            <tr>
              <th>Version</th>
              <th>Saved</th>
              <th>Characters</th>
              <th>Format</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {versions.items.map((v) => (
              <tr key={v.version}>
                <td>
                  {v.version} {v.version === versions.currentVersion ? <Badge value="current" /> : null} {v.version === versions.liveVersion ? <Badge value="live" /> : null}
                </td>
                <td>
                  <DateTime value={v.createdAt} />
                </td>
                <td>{v.chars.toLocaleString('en')}</td>
                <td>
                  <code>{v.format}</code>
                </td>
                <td>
                  <a href={`/download/pages/${doc.id}?version=${v.version}`}>Download</a>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
        <p className="muted small-text">Older versions beyond the website&apos;s limit (default 10) are pruned; the current and live versions are always kept.</p>
      </Card>

      <Card title={`Searchable chunks (${chunks.length})`}>
        {chunks.length === 0 ? (
          <EmptyState title="No chunks yet.">Pending pages are chunked and embedded by the worker.</EmptyState>
        ) : (
          chunks.map((c) => (
            <article key={c.id} className="chunk">
              <div className="chunk-head">
                <span>#{c.index}</span>
                <span>~{c.tokenEstimate} tokens</span>
                <span>full text: {c.textSearchConfig}</span>
                {c.headingContext ? <span>{c.headingContext}</span> : null}
              </div>
              <pre>{c.content}</pre>
            </article>
          ))
        )}
      </Card>
    </>
  )
}
