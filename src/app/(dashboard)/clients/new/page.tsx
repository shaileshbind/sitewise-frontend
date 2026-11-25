import type { Metadata } from 'next'
import Link from 'next/link'

import { NewClientForm } from '@/components/forms'
import { Card, PageHeader } from '@/components/ui'

import { createClientAction } from '../../actions'

export const metadata: Metadata = { title: 'New client' }

export default function NewClientPage() {
  return (
    <>
      <PageHeader title="New client" description={<Link href="/clients">← All clients</Link>} />
      <Card>
        <p className="muted" style={{ marginTop: 0 }}>
          Creating a client generates its project ID and a first secret API key (shown once), validates the website, and queues the first crawl.
        </p>
        <NewClientForm action={createClientAction} />
      </Card>
    </>
  )
}
