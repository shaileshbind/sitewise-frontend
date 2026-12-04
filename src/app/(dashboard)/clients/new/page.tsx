import type { Metadata } from 'next'
import Link from 'next/link'

import { ClientForm } from '@/components/forms'
import { Card, ErrorBox, PageHeader } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'

import { createClientAction } from '../../actions'

export const metadata: Metadata = { title: 'New client' }

export default async function NewClientPage() {
  let plans
  try {
    plans = await api.plans()
  } catch (err) {
    return <ErrorBox message={errorMessage(err)} />
  }
  return (
    <>
      <PageHeader title="New client" description={<Link href="/clients">← All clients</Link>} />
      <Card>
        <p className="muted" style={{ marginTop: 0 }}>
          A new client starts as <strong>pending</strong>: you can add and crawl its websites and try them in the playground, but public search starts only when you
          activate it.
        </p>
        <ClientForm action={createClientAction} plans={plans} submitLabel="Create client" redirectOnSuccess="/clients" />
      </Card>
    </>
  )
}
