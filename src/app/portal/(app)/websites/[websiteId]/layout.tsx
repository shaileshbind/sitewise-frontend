import Link from 'next/link'
import { notFound } from 'next/navigation'

import { PortalWebsiteTabs } from '@/components/client'
import { Badge, ErrorBox, ExternalLink } from '@/components/ui'
import { errorMessage } from '@/lib/api'
import { BackendError } from '@/lib/backend'
import { portalApi } from '@/lib/portal/api'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function PortalWebsiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ websiteId: string }> }) {
  const { websiteId } = await params
  if (!UUID.test(websiteId)) notFound()
  let detail
  try {
    detail = await portalApi.website(websiteId)
  } catch (err) {
    if (err instanceof BackendError && err.status === 404) notFound()
    return <ErrorBox message={errorMessage(err)} />
  }
  const w = detail.website
  return (
    <>
      <p className="small-text" style={{ margin: '0 0 6px' }}>
        <Link href="/portal">← All websites</Link>
      </p>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>
            {w.name} <Badge value={w.publicSearch ? 'active' : 'inactive'} />
          </h1>
          <div className="row muted small-text">
            <ExternalLink href={w.websiteUrl} />
          </div>
          {!w.publicSearch ? <p className="small-text" style={{ margin: '6px 0 0' }}>Visitors can&apos;t search this website right now; your platform administrator turns it on.</p> : null}
          {!w.verification.verified ? (
            <p className="small-text" style={{ margin: '6px 0 0' }}>
              Domain <Badge value={w.verification.status} />: nothing is crawled until ownership is proven. Your platform administrator has the verification steps.
            </p>
          ) : null}
        </div>
      </div>
      <PortalWebsiteTabs websiteId={w.websiteId} />
      {children}
    </>
  )
}
