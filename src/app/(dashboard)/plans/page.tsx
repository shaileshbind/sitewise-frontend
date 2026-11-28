import type { Metadata } from 'next'

import { PlanForm } from '@/components/forms'
import { Badge, Card, ErrorBox, PageHeader, Table } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'

import { createPlanAction, updatePlanAction } from '../actions'

export const metadata: Metadata = { title: 'Plans' }

const limit = (n: number | null) => (n === null ? 'unlimited' : n.toLocaleString('en'))

export default async function PlansPage() {
  let plans
  try {
    plans = await api.plans(true)
  } catch (err) {
    return <ErrorBox message={errorMessage(err)} />
  }
  return (
    <>
      <PageHeader
        title="Plans"
        description="Limits every client on a plan gets, unless the client overrides them. Changes apply from each client's next check; nothing is copied."
      />
      <Table caption="Plans">
        <thead>
          <tr>
            <th>Plan</th>
            <th>Searches / month</th>
            <th>Tokens / month</th>
            <th>Websites</th>
            <th>Pages per website</th>
            <th>Shortest recrawl</th>
            <th>Over quota</th>
          </tr>
        </thead>
        <tbody>
          {plans.map((p) => (
            <tr key={p.id}>
              <td>
                {p.name} <code className="small-text">{p.code}</code> {p.archivedAt ? <Badge value="archived" /> : null}
              </td>
              <td>{limit(p.monthlySearches)}</td>
              <td>{limit(p.monthlyTokens)}</td>
              <td>{limit(p.maxWebsites)}</td>
              <td>{limit(p.maxPagesPerWebsite)}</td>
              <td>{p.minRecrawlHours} h</td>
              <td>{p.overQuota === 'reject' ? 'refuse' : `throttle to ${p.throttlePerMinute}/min`}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      {plans.map((p) => (
        <Card key={p.id} title={`Edit ${p.name}`}>
          <PlanForm action={updatePlanAction.bind(null, p.id)} plan={p} submitLabel="Save plan" />
        </Card>
      ))}
      <Card title="New plan">
        <PlanForm action={createPlanAction} submitLabel="Create plan" />
      </Card>
    </>
  )
}
