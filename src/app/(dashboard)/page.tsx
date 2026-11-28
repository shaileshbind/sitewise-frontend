import type { Metadata } from 'next'
import Link from 'next/link'

import { Card, ErrorBox, Num, PageHeader, Stat } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'

export const metadata: Metadata = { title: 'Overview' }

export default async function OverviewPage() {
  let data: Awaited<ReturnType<typeof api.overview>>
  try {
    data = await api.overview()
  } catch (err) {
    return (
      <>
        <PageHeader title="Overview" />
        <ErrorBox message={errorMessage(err)} />
      </>
    )
  }
  const failed = data.failedJobs.documents + data.failedJobs.crawls + data.failedJobs.cmsRuns
  const u = data.usage
  return (
    <>
      <PageHeader title="Overview" description={`Platform totals. AI usage is for ${u.period.slice(0, 7)}.`} actions={<Link href="/clients/new" className="button">New client</Link>} />
      <section className="stats" aria-label="Platform totals">
        <Stat
          label="Clients"
          value={<Num value={data.clients.total} />}
          hint={`${data.clients.active} active · ${data.clients.pending} pending · ${data.clients.inactive + data.clients.suspended} inactive or suspended · ${data.clients.pending_deletion} pending deletion`}
        />
        <Stat label="Websites" value={<Num value={data.websites.total} />} hint={`${data.websites.active} active · ${data.websites.inactive} inactive · ${data.websites.pending_deletion} pending deletion`} />
        <Stat label="Documents" value={<Num value={data.documents.total} />} hint={`${data.documents.indexed} indexed · ${data.documents.pending} pending`} />
        <Stat label="Chunks" value={<Num value={data.chunks} />} />
        <Stat label="Active crawls" value={<Num value={data.activeCrawls} />} />
        <Stat label="Failed jobs" value={<Num value={failed} />} hint={`${data.failedJobs.documents} documents · ${data.failedJobs.crawls} crawls · ${data.failedJobs.cmsRuns} CMS syncs (30 days)`} />
        <Stat label="Searches this month" value={<Num value={data.searchesThisMonth} />} />
      </section>
      <Card title="AI usage this month">
        <div className="grid">
          <dl className="kv">
            <dt>Provider requests</dt>
            <dd>
              <Num value={u.requests} />
            </dd>
            <dt>Input tokens</dt>
            <dd>
              <Num value={u.inputTokens} />
            </dd>
            <dt>Output tokens</dt>
            <dd>
              <Num value={u.outputTokens} />
            </dd>
            <dt>Estimated cost</dt>
            <dd>
              ${u.estimatedCostUsd.toFixed(2)} <span className="muted small-text">(set AI_PRICE_INPUT_PER_1M / AI_PRICE_OUTPUT_PER_1M on the backend; 0 on the free tier)</span>
            </dd>
          </dl>
          <dl className="kv">
            {Object.entries(u.byKind).map(([kind, k]) => (
              <div key={kind} style={{ display: 'contents' }}>
                <dt>{kind.replace(/_/g, ' ')}</dt>
                <dd>
                  <Num value={k.requests} /> requests · <Num value={k.inputTokens + k.outputTokens} /> tokens
                </dd>
              </div>
            ))}
            {Object.keys(u.byKind).length === 0 ? <dd className="muted">No AI calls yet this month.</dd> : null}
          </dl>
        </div>
      </Card>
    </>
  )
}
