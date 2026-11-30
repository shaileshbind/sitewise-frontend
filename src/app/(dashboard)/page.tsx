import type { Metadata } from 'next'
import Link from 'next/link'

import { AnalyticsCharts, BreakdownTable, KindTable, parseDays, RangeFilter, SummaryTiles } from '@/components/analytics'
import { ActionForm } from '@/components/forms'
import { Card, ErrorBox, Num, PageHeader, Stat } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'

import { refreshAnalyticsAction } from './actions'

export const metadata: Metadata = { title: 'Overview' }

export default async function OverviewPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const days = parseDays((await searchParams).days)
  let data: Awaited<ReturnType<typeof api.overview>>
  let analytics: Awaited<ReturnType<typeof api.platformAnalytics>>
  try {
    ;[data, analytics] = await Promise.all([api.overview(), api.platformAnalytics(days)])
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
      <PageHeader title="Overview" description="Platform totals, then activity from the daily roll-ups." actions={<Link href="/clients/new" className="button">New client</Link>} />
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

      {analytics.problems.length ? (
        <Card title="Websites with problems">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Website</th>
                  <th scope="col">Client</th>
                  <th scope="col">Needs attention</th>
                </tr>
              </thead>
              <tbody>
                {analytics.problems.map((w) => (
                  <tr key={w.websiteId}>
                    <td className="wrap">
                      <Link href={`/websites/${w.websiteId}/analytics`}>{w.name}</Link>
                      <div className="muted small-text">{w.host}</div>
                    </td>
                    <td className="wrap">
                      <Link href={`/clients/${w.clientId}`}>{w.clientName ?? 'Client'}</Link>
                    </td>
                    <td className="wrap">
                      <ul className="problems">
                        {w.problems.map((p) => (
                          <li key={p}>{p}</li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      <h2 style={{ margin: '24px 0 12px' }}>Activity</h2>
      <RangeFilter
        days={days}
        href={(d) => `/?days=${d}`}
        extra={
          <ActionForm action={refreshAnalyticsAction} submitLabel="Refresh now" pendingLabel="Refreshing…" className="row">
            <span className="muted small-text">Updated hourly (UTC days).</span>
          </ActionForm>
        }
      />
      <SummaryTiles totals={analytics.totals} />
      <AnalyticsCharts days={analytics.days} />
      <Card title="Busiest clients">
        <BreakdownTable rows={analytics.byClient} heading="Client" href={(r) => `/clients/${r.key}/analytics?days=${days}`} empty="No activity in this range." />
      </Card>
      <Card title="Busiest websites">
        <BreakdownTable rows={analytics.byWebsite} heading="Website" href={(r) => `/websites/${r.key}/analytics?days=${days}`} empty="No activity in this range." />
      </Card>
      <Card title="AI calls by kind and channel">
        <KindTable rows={analytics.byKind} />
      </Card>

      <Card title="AI usage this month" actions={<Link href="/settings">Model prices →</Link>}>
        <div className="grid">
          <dl className="kv">
            <dt>Provider requests</dt>
            <dd>
              <Num value={u.requests} />
            </dd>
            <dt>Input tokens</dt>
            <dd>
              <Num value={u.inputTokens} />
              {u.estimatedInputTokens ? <span className="muted"> + ≈ {u.estimatedInputTokens.toLocaleString('en')} estimated</span> : null}
            </dd>
            <dt>Output tokens</dt>
            <dd>
              <Num value={u.outputTokens} />
            </dd>
            <dt>Estimated cost</dt>
            <dd>
              {u.estimatedInputTokens ? '≈ ' : ''}${u.estimatedCostUsd.toFixed(2)}
            </dd>
          </dl>
          <dl className="kv">
            {Object.entries(u.byKind).map(([kind, k]) => (
              <div key={kind} style={{ display: 'contents' }}>
                <dt>{kind.replace(/_/g, ' ')}</dt>
                <dd>
                  <Num value={k.requests} /> requests · {k.estimatedInputTokens ? '≈ ' : ''}
                  <Num value={k.inputTokens + k.outputTokens + k.estimatedInputTokens} /> tokens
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
