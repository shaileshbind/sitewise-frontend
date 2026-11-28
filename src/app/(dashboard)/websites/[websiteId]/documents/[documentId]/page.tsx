import Link from 'next/link'
import { notFound } from 'next/navigation'

import { SubmitButton } from '@/components/client'
import { Badge, Card, DateTime, EmptyState, ErrorBox, ExternalLink } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import { BackendError } from '@/lib/backend'

import { reindexDocumentAction } from '../../../../actions'

export default async function DocumentPage({ params }: { params: Promise<{ websiteId: string; documentId: string }> }) {
  const { websiteId: projectId, documentId } = await params
  if (!/^\d{1,18}$/.test(documentId)) notFound()
  let data
  try {
    const [doc, chunks] = await Promise.all([api.document(documentId), api.chunks(documentId)])
    data = { doc, chunks }
  } catch (err) {
    if (err instanceof BackendError && err.status === 404) notFound()
    return <ErrorBox message={errorMessage(err)} />
  }
  const { doc, chunks } = data
  // A document ID from another website's URL path is not shown here.
  if (doc.projectId !== projectId) notFound()

  return (
    <>
      <p className="small-text" style={{ marginTop: 0 }}>
        <Link href={`/websites/${projectId}/documents`}>← All documents</Link>
      </p>
      <Card
        title={doc.title || '(untitled)'}
        actions={
          ['indexed', 'failed', 'pending'].includes(doc.status) ? (
            <form action={reindexDocumentAction.bind(null, projectId, doc.id)}>
              <SubmitButton className="secondary small">Re-index</SubmitButton>
            </form>
          ) : null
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
            <Badge value={doc.status} />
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
      <Card title={`Stored chunks (${chunks.length})`}>
        {chunks.length === 0 ? (
          <EmptyState title="No chunks yet.">Pending documents are chunked and embedded by the worker.</EmptyState>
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
