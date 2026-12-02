import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { NewWebsiteForm } from '@/components/forms'
import { Card, ErrorBox, PageHeader } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import { BackendError } from '@/lib/backend'

import { createWebsiteAction } from '../../../../actions'

export const metadata: Metadata = { title: 'Add website' }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function NewWebsitePage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params
  if (!UUID.test(clientId)) notFound()
  let client
  try {
    client = await api.getClient(clientId)
  } catch (err) {
    if (err instanceof BackendError && err.status === 404) notFound()
    return <ErrorBox message={errorMessage(err)} />
  }
  return (
    <>
      <PageHeader title={`Add a website for ${client.name}`} description={<Link href={`/clients/${clientId}`}>← {client.name}</Link>} />
      <Card>
        <p className="muted" style={{ marginTop: 0 }}>
          The website gets its own isolated search index and a first secret API key (shown once). The address is checked; the first crawl starts once the domain is verified.
        </p>
        <NewWebsiteForm action={createWebsiteAction.bind(null, clientId)} />
      </Card>
    </>
  )
}
