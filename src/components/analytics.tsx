import Link from 'next/link'

import { ColumnChart, LineChart } from '@/components/charts'
import { Stat } from '@/components/ui'
import { formatValue } from '@/lib/format'
import type { BreakdownRow, DayFigures, Figures, KindRow } from '@/lib/schemas'

/**
 * Analytics building blocks shared by the overview, client and website pages (server-rendered). Figures come from
 * the daily roll-ups, recomputed hourly; anything that includes our own token estimate is marked with "≈".
 *
 * `cost={false}` leaves out every cost figure: the client dashboard (ADR-066) shows usage, never the platform's
 * own AI costs, and its data has none.
 */

type CostOptional<T extends { costUsd: number }> = Omit<T, 'costUsd'> & { costUsd?: number }

export const RANGES = [7, 30, 90] as const
export type RangeDays = (typeof RANGES)[number]

export function parseDays(v: string | string[] | undefined): RangeDays {
  const n = Number(Array.isArray(v) ? v[0] : v)
  return (RANGES as readonly number[]).includes(n) ? (n as RangeDays) : 30
}

/** The one filter row above everything it scopes. */
export function RangeFilter({ days, href, extra }: { days: RangeDays; href: (days: RangeDays) => string; extra?: React.ReactNode }) {
  return (
    <nav className="range" aria-label="Date range">
      {RANGES.map((d) => (
        <Link key={d} href={href(d)} aria-current={d === days ? 'true' : undefined} scroll={false}>
          Last {d} days
        </Link>
      ))}
      {extra}
    </nav>
  )
}

const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '—')

/** "≈" when a figure includes our own token estimate. */
function approx(estimated: number) {
  return estimated > 0 ? '≈ ' : ''
}

export function SummaryTiles({ totals, cost = true }: { totals: CostOptional<Figures>; cost?: boolean }) {
  const s = totals.searches
  const t = totals.tokens
  const allTokens = t.input + t.output + t.estimatedInput
  return (
    <section className="stats" aria-label="Totals for the range">
      <Stat label="Searches" value={formatValue(s.total, 'count', true)} hint={`${s.answered.toLocaleString('en')} answered · ${s.noAnswer.toLocaleString('en')} no answer · ${s.errors.toLocaleString('en')} errors`} />
      <Stat label="Answer rate" value={pct(s.answered, s.answered + s.noAnswer)} hint="Answered of searches without an error" />
      <Stat
        label="Feedback"
        value={totals.feedback.up + totals.feedback.down ? pct(totals.feedback.up, totals.feedback.up + totals.feedback.down) : '—'}
        hint={`${totals.feedback.up.toLocaleString('en')} helpful · ${totals.feedback.down.toLocaleString('en')} not helpful`}
      />
      <Stat label="Latency p50" value={formatValue(totals.latency.p50Ms, 'ms')} hint={`p95 ${formatValue(totals.latency.p95Ms, 'ms')}`} />
      <Stat
        label="AI tokens"
        value={`${approx(t.estimatedInput)}${formatValue(allTokens, 'count', true)}`}
        hint={t.estimatedInput ? `includes ≈ ${t.estimatedInput.toLocaleString('en')} estimated input tokens` : `${t.requests.toLocaleString('en')} provider calls`}
      />
      {cost ? (
        <Stat label="Cost" value={`${approx(t.estimatedInput)}${formatValue(totals.costUsd ?? 0, 'usd')}`} hint="From model prices; the AI_PRICE_* values where none is set" />
      ) : null}
    </section>
  )
}

export function AnalyticsCharts({ days, latency = true, cost = true }: { days: CostOptional<DayFigures>[]; latency?: boolean; cost?: boolean }) {
  const d = days.map((x) => x.day)
  return (
    <div className="charts">
      <ColumnChart
        title="Searches"
        description="per day, by outcome"
        days={d}
        unit="count"
        totalLabel="All searches"
        series={[
          { key: 'answered', label: 'Answered', color: 1, values: days.map((x) => x.searches.answered) },
          { key: 'noAnswer', label: 'No answer', color: 2, values: days.map((x) => x.searches.noAnswer) },
          { key: 'errors', label: 'Errors', color: 3, values: days.map((x) => x.searches.errors) },
        ]}
      />
      <ColumnChart
        title="AI tokens"
        description="per day; ≈ marks our estimate where the provider reported none"
        days={d}
        unit="count"
        totalLabel="All tokens"
        series={[
          { key: 'input', label: 'Input', color: 1, values: days.map((x) => x.tokens.input) },
          { key: 'estimated', label: 'Input ≈ estimated', color: 2, values: days.map((x) => x.tokens.estimatedInput) },
          { key: 'output', label: 'Output', color: 3, values: days.map((x) => x.tokens.output) },
        ]}
      />
      {cost ? (
        <ColumnChart
          title="Cost (USD)"
          description="per day"
          days={d}
          unit="usd"
          emptyText={days.some((x) => x.tokens.input + x.tokens.output + x.tokens.estimatedInput > 0) ? '$0 every day: no model prices are set (Settings)' : undefined}
          series={[{ key: 'cost', label: 'Cost', color: 1, values: days.map((x) => x.costUsd ?? 0) }]}
        />
      ) : null}
      {latency ? (
        <LineChart
          title="Latency"
          description="per day, all searches"
          days={d}
          unit="ms"
          series={[
            { key: 'p50', label: 'p50', color: 1, values: days.map((x) => x.latency.p50Ms) },
            { key: 'p95', label: 'p95', color: 2, values: days.map((x) => x.latency.p95Ms) },
          ]}
        />
      ) : null}
    </div>
  )
}

export function BreakdownTable<R extends CostOptional<BreakdownRow>>({
  rows,
  heading,
  href,
  empty,
  cost = true,
}: {
  rows: R[]
  heading: string
  href?: (row: R) => string | null
  empty: string
  cost?: boolean
}) {
  if (rows.length === 0) return <p className="muted">{empty}</p>
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th scope="col">{heading}</th>
            <th scope="col" className="num">
              Searches
            </th>
            <th scope="col" className="num">
              Answered
            </th>
            <th scope="col" className="num">
              Helpful / not
            </th>
            <th scope="col" className="num">
              Tokens
            </th>
            {cost ? (
              <th scope="col" className="num">
                Cost
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const link = href?.(r)
            const tokens = r.tokens.input + r.tokens.output + r.tokens.estimatedInput
            return (
              <tr key={r.key}>
                <td className="wrap">
                  {link ? <Link href={link}>{r.label}</Link> : r.label}
                  {r.detail ? <div className="muted small-text">{r.detail}</div> : null}
                </td>
                <td className="num">{r.searches.total.toLocaleString('en')}</td>
                <td className="num">{pct(r.searches.answered, r.searches.answered + r.searches.noAnswer)}</td>
                <td className="num">
                  {r.feedback.up.toLocaleString('en')} / {r.feedback.down.toLocaleString('en')}
                </td>
                <td className="num">
                  {approx(r.tokens.estimatedInput)}
                  {tokens.toLocaleString('en')}
                </td>
                {cost ? (
                  <td className="num">
                    {approx(r.tokens.estimatedInput)}
                    {formatValue(r.costUsd ?? 0, 'usd')}
                  </td>
                ) : null}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

const KIND: Record<string, string> = {
  embed_document: 'Indexing embeddings',
  embed_query: 'Question embeddings',
  generate: 'Answers',
  rewrite_query: 'Follow-up rewrites',
}
const VIA: Record<string, string> = {
  secret: 'secret key',
  publishable: 'publishable key',
  token: 'access token',
  playground: 'playground',
  indexing: 'indexing',
  unknown: 'before tracking',
}

export function KindTable({ rows }: { rows: KindRow[] }) {
  if (rows.length === 0) return <p className="muted">No AI calls in this range.</p>
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th scope="col">Calls</th>
            <th scope="col">Via</th>
            <th scope="col">Model</th>
            <th scope="col" className="num">
              Requests
            </th>
            <th scope="col" className="num">
              Input
            </th>
            <th scope="col" className="num">
              Output
            </th>
            <th scope="col" className="num">
              Cost
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.kind}|${r.via}|${r.provider}|${r.model}`}>
              <td>{KIND[r.kind] ?? r.kind}</td>
              <td>{VIA[r.via] ?? r.via}</td>
              <td className="wrap small-text">
                {r.provider} · <code>{r.model}</code>
              </td>
              <td className="num">{r.tokens.requests.toLocaleString('en')}</td>
              <td className="num">
                {r.tokens.input.toLocaleString('en')}
                {r.tokens.estimatedInput ? <div className="muted small-text">≈ {r.tokens.estimatedInput.toLocaleString('en')} estimated</div> : null}
              </td>
              <td className="num">{r.tokens.output.toLocaleString('en')}</td>
              <td className="num">
                {approx(r.tokens.estimatedInput)}
                {formatValue(r.costUsd, 'usd')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
