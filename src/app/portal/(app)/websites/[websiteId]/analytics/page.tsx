import type { Metadata } from 'next'

import { AnalyticsCharts, BreakdownTable, parseDays, RangeFilter, SummaryTiles } from '@/components/analytics'
import { Card, DateTime, ErrorBox, Table } from '@/components/ui'
import { errorMessage } from '@/lib/api'
import { portalApi } from '@/lib/portal/api'
import type { QuestionRow } from '@/lib/schemas'

export const metadata: Metadata = { title: 'Analytics' }

function Questions({ rows, empty, caption }: { rows: QuestionRow[]; empty: string; caption: string }) {
  if (rows.length === 0) return <p className="muted">{empty}</p>
  return (
    <Table className="data-table" caption={caption}>
      <thead>
        <tr>
          <th scope="col">Question (personal details removed)</th>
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

export default async function PortalAnalyticsPage({
  params,
  searchParams,
}: {
  params: Promise<{ websiteId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { websiteId } = await params
  const days = parseDays((await searchParams).days)
  let data, questions
  try {
    ;[data, questions] = await Promise.all([portalApi.analytics(websiteId, days), portalApi.questions(websiteId, days)])
  } catch (err) {
    return <ErrorBox message={errorMessage(err)} />
  }
  return (
    <>
      <RangeFilter days={days} href={(d) => `/portal/websites/${websiteId}/analytics?days=${d}`} />
      <SummaryTiles totals={data.totals} cost={false} />
      <AnalyticsCharts days={data.days} cost={false} />
      <Card title="By key">
        <BreakdownTable rows={data.byKey} heading="Key" empty="No activity in this range." cost={false} />
      </Card>
      <h2 style={{ margin: '24px 0 4px' }}>Questions</h2>
      <p className="muted small-text" style={{ marginTop: 0 }}>
        Last {questions.days} days (questions are kept {questions.retentionDays} days), with personal details such as email addresses and numbers removed.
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
