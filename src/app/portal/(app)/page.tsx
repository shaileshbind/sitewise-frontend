import type { Metadata } from 'next'
import Link from 'next/link'

import { Badge, Card, DateTime, EmptyState, ErrorBox, ExternalLink, Num, PageHeader, Stat, Table } from '@/components/ui'
import { errorMessage } from '@/lib/api'
import { portalApi } from '@/lib/portal/api'

export const metadata: Metadata = { title: 'Overview' }

const limit = (n: number | null) => (n === null ? 'unlimited' : n.toLocaleString('en'))

const STATUS: Record<string, string> = {
  pending: 'Not live yet: your websites are being prepared and can be checked here, but visitors can’t search until your account is activated.',
  inactive: 'Paused: visitors can’t search your websites right now. Your data is kept.',
}

export default async function PortalOverviewPage() {
  let data
  try {
    data = await portalApi.overview()
  } catch (err) {
    return <ErrorBox message={errorMessage(err)} />
  }
  const { client, usage, websites } = data
  return (
    <>
      <PageHeader title="Overview" description={<span className="row muted small-text">Plan: {client.plan.name}</span>} />
      {STATUS[client.status] ? <p className="notice">{STATUS[client.status]}</p> : null}

      <section className="stats" aria-label="This month against your plan">
        <Stat label="Searches this month" value={<Num value={usage.searches} />} hint={`limit ${limit(client.limits.monthlySearches)}`} />
        <Stat label="AI tokens this month" value={<Num value={usage.tokens} />} hint={`limit ${limit(client.limits.monthlyTokens)}`} />
        <Stat label="Websites" value={<Num value={websites.length} />} hint={`limit ${limit(client.limits.maxWebsites)}`} />
        <Stat label="Pages per website" value={limit(client.limits.maxPagesPerWebsite)} />
      </section>

      <Card title="Websites">
        {websites.length === 0 ? (
          <EmptyState title="No websites yet.">Your platform administrator adds your websites.</EmptyState>
        ) : (
          <Table caption="Your websites">
            <thead>
              <tr>
                <th>Website</th>
                <th>Search</th>
                <th>Domain</th>
                <th className="num">Pages indexed</th>
                <th>Last crawl</th>
              </tr>
            </thead>
            <tbody>
              {websites.map((w) => (
                <tr key={w.websiteId}>
                  <td className="wrap">
                    <Link href={`/portal/websites/${w.websiteId}`}>{w.name}</Link>
                    <div className="muted small-text">
                      <ExternalLink href={w.websiteUrl} />
                    </div>
                  </td>
                  <td>{w.publicSearch ? <Badge value="active" /> : <Badge value="inactive" />}</td>
                  <td>
                    <Badge value={w.verification.status} />
                  </td>
                  <td className="num">{(w.pages.indexed ?? 0).toLocaleString('en')}</td>
                  <td className="small-text">{w.lastCrawl ? <><Badge value={w.lastCrawl.state} /> <DateTime value={w.lastCrawl.finishedAt} /></> : <span className="muted">not yet</span>}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  )
}
