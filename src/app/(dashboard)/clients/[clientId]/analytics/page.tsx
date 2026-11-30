import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AnalyticsCharts, BreakdownTable, KindTable, parseDays, RangeFilter, SummaryTiles } from '@/components/analytics'
import { Card, ErrorBox, PageHeader } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import { BackendError } from '@/lib/backend'

export const metadata: Metadata = { title: 'Client analytics' }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function ClientAnalyticsPage({
  params,
  searchParams,
}: {
  params: Promise<{ clientId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { clientId } = await params
  if (!UUID.test(clientId)) notFound()
  const days = parseDays((await searchParams).days)
  let client: Awaited<ReturnType<typeof api.getClient>>
  let data: Awaited<ReturnType<typeof api.clientAnalytics>>
  try {
    ;[client, data] = await Promise.all([api.getClient(clientId), api.clientAnalytics(clientId, days)])
  } catch (err) {
    if (err instanceof BackendError && err.status === 404) notFound()
    return <ErrorBox message={errorMessage(err)} />
  }
  return (
    <>
      <p className="small-text" style={{ margin: '0 0 6px' }}>
        <Link href={`/clients/${clientId}`}>← {client.name}</Link>
      </p>
      <PageHeader title={`${client.name}: analytics`} description="Every website of this client, from the daily roll-ups (UTC days, updated hourly)." />
      <RangeFilter days={days} href={(d) => `/clients/${clientId}/analytics?days=${d}`} />
      <SummaryTiles totals={data.totals} />
      <AnalyticsCharts days={data.days} />
      <Card title="By website">
        <BreakdownTable rows={data.byWebsite} heading="Website" href={(r) => `/websites/${r.key}/analytics?days=${days}`} empty="No activity in this range." />
      </Card>
      <Card title="By key">
        <BreakdownTable rows={data.byKey} heading="Key" empty="No activity in this range." />
      </Card>
      <Card title="AI calls by kind and channel">
        <KindTable rows={data.byKind} />
      </Card>
    </>
  )
}
