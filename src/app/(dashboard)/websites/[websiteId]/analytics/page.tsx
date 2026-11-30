import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AnalyticsCharts, BreakdownTable, KindTable, parseDays, RangeFilter, SummaryTiles } from '@/components/analytics'
import { Badge, Card, DateTime, ErrorBox, Num, Stat, Table } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import { BackendError } from '@/lib/backend'
import type { HealthPage, QuestionRow } from '@/lib/schemas'

export const metadata: Metadata = { title: 'Analytics' }

const KEY_ID = /^\d{1,18}$/

function Questions({ rows, empty, caption }: { rows: QuestionRow[]; empty: string; caption: string }) {
  if (rows.length === 0) return <p className="muted">{empty}</p>
  return (
    <Table className="data-table" caption={caption}>
      <thead>
        <tr>
          <th scope="col">Question (redacted)</th>
          <th scope="col" className="num">
            Asked
          </th>
          <th scope="col" className="num">
            No answer
          </th>
          <th scope="col" className="num">
            Not helpful
          </th>
          <th scope="col">Last asked</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((q) => (
          <tr key={`${q.question}|${q.lastAskedAt}`}>
            <td className="wrap">{q.question}</td>
            <td className="num">{q.asked.toLocaleString('en')}</td>
            <td className="num">{q.noAnswer.toLocaleString('en')}</td>
            <td className="num">{q.disliked.toLocaleString('en')}</td>
            <td className="small-text">
              <DateTime value={q.lastAskedAt} />
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  )
}

function Pages({ rows, projectId, caption }: { rows: HealthPage[]; projectId: string; caption: string }) {
  return (
    <Table className="data-table" caption={caption}>
      <thead>
        <tr>
          <th scope="col">Page</th>
          <th scope="col">Status</th>
          <th scope="col">Reason</th>
          <th scope="col">Updated</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((d) => (
          <tr key={d.id}>
            <td className="wrap">
              <Link href={`/websites/${projectId}/documents/${d.id}`}>{d.title || d.url}</Link>
              <div className="muted small-text">
                {d.url}
                {d.liveVersion !== null && d.liveVersion !== d.currentVersion ? ` · answers from version ${d.liveVersion} of ${d.currentVersion}` : ''}
              </div>
            </td>
            <td>
              <Badge value={d.status} />
            </td>
            <td className="wrap small-text">{d.reason ?? <span className="muted">—</span>}</td>
            <td className="small-text">
              <DateTime value={d.updatedAt} />
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  )
}

export default async function WebsiteAnalyticsPage({
  params,
  searchParams,
}: {
  params: Promise<{ websiteId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { websiteId: projectId } = await params
  const sp = await searchParams
  const days = parseDays(sp.days)
  const keyId = typeof sp.keyId === 'string' && KEY_ID.test(sp.keyId) ? sp.keyId : undefined
  let data: Awaited<ReturnType<typeof api.websiteAnalytics>>
  let all: Awaited<ReturnType<typeof api.websiteAnalytics>>
  let questions: Awaited<ReturnType<typeof api.questions>>
  let health: Awaited<ReturnType<typeof api.health>>
  try {
    ;[data, questions, health] = await Promise.all([api.websiteAnalytics(projectId, days, keyId), api.questions(projectId, days), api.health(projectId)])
    all = keyId ? await api.websiteAnalytics(projectId, days) : data
  } catch (err) {
    if (err instanceof BackendError && err.status === 404) notFound()
    return <ErrorBox message={errorMessage(err)} />
  }
  const base = `/websites/${projectId}/analytics`
  const withKey = (d: number, k?: string) => `${base}?days=${d}${k ? `&keyId=${k}` : ''}`
  const keyLabel = keyId ? (all.byKey.find((k) => k.key === keyId)?.label ?? `key ${keyId}`) : null
  const p = health.pages

  return (
    <>
      <Card title="Index health" actions={<Link href={`/websites/${projectId}/documents`}>All pages →</Link>}>
        <section className="stats" aria-label="Pages by status" style={{ marginTop: 0 }}>
          <Stat label="Indexed" value={<Num value={p.indexed ?? 0} />} />
          <Stat label="Waiting" value={<Num value={p.pending ?? 0} />} hint="crawled, not yet indexed" />
          <Stat label="Stale" value={<Num value={p.stale ?? 0} />} hint="search answers from an older version" />
          <Stat label="Failed" value={<Num value={p.failed ?? 0} />} />
          <Stat label="Removed" value={<Num value={p.tombstoned ?? 0} />} hint="gone from the site" />
        </section>
        <dl className="kv">
          <dt>Domain</dt>
          <dd>
            <Badge value={health.verification.status} />{' '}
            {!health.verification.verified ? <Link href={`/websites/${projectId}/verification`}>Verify →</Link> : null}
          </dd>
          <dt>Last crawl</dt>
          <dd>
            {health.lastCrawl ? (
              <>
                <Badge value={health.lastCrawl.state} /> {health.lastCrawl.kind} · {health.lastCrawl.counts.processed.toLocaleString('en')} of{' '}
                {health.lastCrawl.counts.total.toLocaleString('en')} pages, {health.lastCrawl.counts.failed.toLocaleString('en')} failed ·{' '}
                <DateTime value={health.lastCrawl.finishedAt ?? health.lastCrawl.startedAt} />
                {health.lastCrawl.error ? <div className="small-text">{health.lastCrawl.error}</div> : null}
              </>
            ) : (
              <span className="muted">never crawled</span>
            )}
          </dd>
          <dt>Next crawl</dt>
          <dd>
            {health.schedule.nextRunAt ? <DateTime value={health.schedule.nextRunAt} /> : null}
            {health.schedule.blockedBy ? <span className="muted">none scheduled ({health.schedule.blockedBy.replace(/_/g, ' ')})</span> : null}
          </dd>
        </dl>
        {health.failedPages.length ? (
          <>
            <h3>Failed pages</h3>
            <Pages rows={health.failedPages} projectId={projectId} caption="Failed pages" />
          </>
        ) : null}
        {health.stalePages.length ? (
          <>
            <h3>Stale pages</h3>
            <Pages rows={health.stalePages} projectId={projectId} caption="Stale pages" />
          </>
        ) : null}
        {health.lastCrawl?.failedUrls.length ? (
          <>
            <h3>URLs the last crawl couldn’t fetch</h3>
            <Table className="data-table" caption="URLs the last crawl couldn't fetch">
              <thead>
                <tr>
                  <th scope="col">URL</th>
                  <th scope="col">Status</th>
                  <th scope="col">Reason</th>
                </tr>
              </thead>
              <tbody>
                {health.lastCrawl.failedUrls.map((u) => (
                  <tr key={u.url}>
                    <td className="wrap small-text">{u.url}</td>
                    <td>
                      <Badge value={u.status} /> {u.httpStatus ? <span className="muted small-text">HTTP {u.httpStatus}</span> : null}
                    </td>
                    <td className="wrap small-text">{u.reason ?? <span className="muted">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </>
        ) : null}
      </Card>

      <h2 style={{ margin: '24px 0 12px' }}>Activity{keyLabel ? `: ${keyLabel}` : ''}</h2>
      <RangeFilter
        days={days}
        href={(d) => withKey(d, keyId)}
        extra={
          <form method="get" action={base} className="row">
            <input type="hidden" name="days" value={days} />
            <label className="small-text muted" htmlFor="key-filter">
              Key
            </label>
            <select id="key-filter" name="keyId" defaultValue={keyId ?? ''}>
              <option value="">All keys</option>
              {all.byKey
                .filter((k) => k.key !== '0')
                .map((k) => (
                  <option key={k.key} value={k.key}>
                    {k.label}
                    {k.detail ? ` (${k.detail})` : ''}
                  </option>
                ))}
            </select>
            <button type="submit" className="secondary">
              Apply
            </button>
          </form>
        }
      />
      <SummaryTiles totals={data.totals} />
      <AnalyticsCharts days={data.days} />
      {keyId ? null : (
        <Card title="By key">
          <BreakdownTable rows={all.byKey} heading="Key" href={(r) => (r.key === '0' ? null : withKey(days, r.key))} empty="No activity in this range." />
        </Card>
      )}
      <Card title="AI calls by kind and channel">
        <KindTable rows={data.byKind} />
      </Card>

      <h2 style={{ margin: '24px 0 4px' }}>Questions</h2>
      <p className="muted small-text" style={{ marginTop: 0 }}>
        Last {questions.days} days from the redacted search log (kept {questions.retentionDays} days), all keys, playground left out.
      </p>
      <Card title="Unanswered or not helpful">
        <Questions rows={questions.unanswered} empty="Every question was answered, with no negative feedback." caption="Unanswered or not helpful questions" />
      </Card>
      <Card title="Most asked">
        <Questions rows={questions.top} empty="No questions in this period." caption="Most asked questions" />
      </Card>
    </>
  )
}
