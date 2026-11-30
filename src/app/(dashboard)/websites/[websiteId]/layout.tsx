import Link from 'next/link'
import { notFound } from 'next/navigation'

import { WebsiteTabs, CopyButton } from '@/components/client'
import { Badge, ErrorBox, ExternalLink } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import { BackendError } from '@/lib/backend'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function WebsiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ websiteId: string }> }) {
  const { websiteId: projectId } = await params
  if (!UUID.test(projectId)) notFound()
  let website
  try {
    website = await api.getWebsite(projectId)
  } catch (err) {
    if (err instanceof BackendError && err.status === 404) notFound()
    return <ErrorBox message={errorMessage(err)} />
  }
  return (
    <>
      <p className="small-text" style={{ margin: '0 0 6px' }}>
        <Link href={`/clients/${website.clientId}`}>← {website.clientName ?? 'Client'}</Link>
      </p>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>
            {website.name} <Badge value={website.status} />
          </h1>
          <div className="row muted small-text">
            <ExternalLink href={website.websiteUrl} />
            <span>
              Website ID <code>{website.projectId}</code>
            </span>
            <CopyButton value={website.projectId} label="Copy ID" />
          </div>
          {website.clientStatus && website.clientStatus !== 'active' ? (
            <p className="small-text" style={{ margin: '6px 0 0' }}>
              Its client is <Badge value={website.clientStatus} />: public search is off until the client is active.
            </p>
          ) : null}
          {!website.verification.verified && website.status !== 'pending_deletion' ? (
            <p className="small-text" style={{ margin: '6px 0 0' }}>
              Domain <Badge value={website.verification.status} />: nothing is crawled until ownership is proven.{' '}
              <Link href={`/websites/${website.projectId}/verification`}>Verify the domain →</Link>
            </p>
          ) : null}
        </div>
      </div>
      {website.status === 'pending_deletion' ? (
        <p className="alert" role="alert">
          This website is scheduled for permanent deletion after {website.hardDeleteAfter ? new Date(website.hardDeleteAfter).toUTCString() : 'the grace period'}. Restore it from Settings to keep it.
        </p>
      ) : null}
      <WebsiteTabs projectId={website.projectId} />
      {children}
    </>
  )
}
