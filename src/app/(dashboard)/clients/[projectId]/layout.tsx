import Link from 'next/link'
import { notFound } from 'next/navigation'

import { ClientTabs, CopyButton } from '@/components/client'
import { Badge, ErrorBox, ExternalLink } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import { BackendError } from '@/lib/backend'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function ClientLayout({ children, params }: { children: React.ReactNode; params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  if (!UUID.test(projectId)) notFound()
  let client
  try {
    client = await api.getClient(projectId)
  } catch (err) {
    if (err instanceof BackendError && err.status === 404) notFound()
    return <ErrorBox message={errorMessage(err)} />
  }
  return (
    <>
      <p className="small-text" style={{ margin: '0 0 6px' }}>
        <Link href="/clients">← All clients</Link>
      </p>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>
            {client.name} <Badge value={client.status} />
          </h1>
          <div className="row muted small-text">
            <ExternalLink href={client.websiteUrl} />
            <span>
              Project ID <code>{client.projectId}</code>
            </span>
            <CopyButton value={client.projectId} label="Copy ID" />
          </div>
        </div>
      </div>
      {client.status === 'pending_deletion' ? (
        <p className="alert" role="alert">
          Scheduled for permanent deletion after {client.hardDeleteAfter ? new Date(client.hardDeleteAfter).toUTCString() : 'the grace period'}. Restore it from Settings to keep it.
        </p>
      ) : null}
      <ClientTabs projectId={client.projectId} />
      {children}
    </>
  )
}
