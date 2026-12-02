import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { CopyButton, SubmitButton } from '@/components/client'
import { ActionForm, ClientForm, Field, Select } from '@/components/forms'
import { InviteCard, SignInLinkCard, TeamTable } from '@/components/team'
import { Badge, Card, DateTime, EmptyState, ErrorBox, ExternalLink, Num, PageHeader, Stat, Table } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import { BackendError } from '@/lib/backend'

import {
  clientStatusAction,
  clientUserLinkAction,
  clientUserRowAction,
  deleteClientAction,
  inviteClientUserAction,
  restoreClientAction,
  updateClientAction,
} from '../../actions'

export const metadata: Metadata = { title: 'Client' }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const limit = (n: number | null) => (n === null ? 'unlimited' : n.toLocaleString('en'))

const STATUS_HELP: Record<string, string> = {
  pending: 'Pending: websites can be crawled and tried in the playground, but public search is off until you activate the client.',
  active: 'Active: every website of this client serves searches (if the website itself is active).',
  inactive: 'Inactive: every key of every website is refused and crawls are paused. Data is kept.',
  suspended: 'Suspended: like inactive, with the reason recorded.',
  pending_deletion: 'Scheduled for deletion together with its websites.',
}

export default async function ClientPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params
  if (!UUID.test(clientId)) notFound()
  let client, websites, plans, users
  try {
    ;[client, websites, plans, users] = await Promise.all([api.getClient(clientId), api.clientWebsites(clientId), api.plans(true), api.clientUsers(clientId)])
  } catch (err) {
    if (err instanceof BackendError && err.status === 404) notFound()
    return <ErrorBox message={errorMessage(err)} />
  }
  const l = client.limits
  const used = client.monthUsage ?? { searches: 0, tokens: 0 }
  const deleted = client.status === 'pending_deletion'
  const atLimit = l.maxWebsites !== null && client.websiteCount >= l.maxWebsites

  return (
    <>
      <p className="small-text" style={{ margin: '0 0 6px' }}>
        <Link href="/clients">← All clients</Link>
      </p>
      <PageHeader
        title={client.name}
        description={
          <span className="row muted small-text">
            <Badge value={client.status} />
            <span>Plan: {client.plan.name}</span>
            <span>
              Client ID <code>{client.clientId}</code>
            </span>
            <CopyButton value={client.clientId} label="Copy ID" />
          </span>
        }
        actions={
          <>
            <Link href={`/clients/${clientId}/analytics`}>Analytics →</Link>
            {!deleted && !atLimit ? (
              <Link href={`/clients/${clientId}/websites/new`} className="button">
                Add website
              </Link>
            ) : null}
          </>
        }
      />
      <p className="muted">{STATUS_HELP[client.status]}</p>
      {client.statusReason ? <p className="alert">Reason: {client.statusReason}</p> : null}

      <section className="stats" aria-label="This month against the plan">
        <Stat label="Websites" value={<Num value={client.websiteCount} />} hint={`limit ${limit(l.maxWebsites)}`} />
        <Stat label="Searches this month" value={<Num value={used.searches} />} hint={`limit ${limit(l.monthlySearches)}`} />
        <Stat label="AI tokens this month" value={<Num value={used.tokens} />} hint={`limit ${limit(l.monthlyTokens)}`} />
        <Stat label="Pages per website" value={limit(l.maxPagesPerWebsite)} hint={`recrawl at most every ${l.minRecrawlHours} h`} />
      </section>

      <Card title="Websites">
        {websites.length === 0 ? (
          <EmptyState title="No websites yet.">{!deleted ? <Link href={`/clients/${clientId}/websites/new`}>Add the first website</Link> : null}</EmptyState>
        ) : (
          <Table caption="Websites of this client">
            <thead>
              <tr>
                <th>Name</th>
                <th>URL</th>
                <th>Status</th>
                <th>Domain</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {websites.map((w) => (
                <tr key={w.projectId}>
                  <td>
                    <Link href={`/websites/${w.projectId}`}>{w.name}</Link>
                  </td>
                  <td className="wrap">
                    <ExternalLink href={w.websiteUrl} />
                  </td>
                  <td>
                    <Badge value={w.status} />
                  </td>
                  <td>
                    <Badge value={w.verification.status} />
                  </td>
                  <td>
                    <DateTime value={w.createdAt} />
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        {atLimit && !deleted ? <p className="muted small-text">The plan&apos;s website limit is reached. Change the plan or override the limit below to add more.</p> : null}
      </Card>

      <Card title="Dashboard logins">
        <p className="muted" style={{ marginTop: 0 }}>
          People at this client sign in to their own dashboard at <code>/portal</code>: their websites, pages, analytics, keys, origins and widget. Owners also manage the team. Plan,
          status, crawler and verification stay here.
        </p>
        <TeamTable users={users} row={clientUserRowAction.bind(null, clientId)} canManage={!deleted} />
      </Card>
      {!deleted ? (
        <>
          <InviteCard action={inviteClientUserAction.bind(null, clientId)} defaultRole={users.some((u) => u.role === 'owner') ? 'member' : 'owner'} />
          <SignInLinkCard users={users} action={clientUserLinkAction.bind(null, clientId)} />
        </>
      ) : null}

      {deleted ? (
        <Card title="Restore">
          <p>Restoring brings the client back with the websites that were deleted with it, and all their data.</p>
          <form action={restoreClientAction.bind(null, clientId)}>
            <SubmitButton>Restore client</SubmitButton>
          </form>
        </Card>
      ) : (
        <>
          <Card title="Status">
            <ActionForm action={clientStatusAction.bind(null, clientId)} submitLabel="Change status" pendingLabel="Saving…">
              <div className="form-grid">
                <Select
                  label="New status"
                  name="status"
                  defaultValue={client.status === 'active' ? 'inactive' : 'active'}
                  options={[
                    ['active', 'Active (go live)'],
                    ['inactive', 'Inactive (pause, keep data)'],
                    ['suspended', 'Suspended (needs a reason)'],
                  ]}
                />
                <Field label="Reason" name="reason" defaultValue={client.statusReason} help="Required to suspend; recorded in the audit log." />
              </div>
            </ActionForm>
          </Card>

          <Card title="Details and plan">
            <ClientForm action={updateClientAction.bind(null, clientId)} plans={plans.filter((p) => !p.archivedAt || p.id === client.plan.id)} client={client} submitLabel="Save client" />
          </Card>

          <Card title="Delete client">
            <p className="muted" style={{ marginTop: 0 }}>
              Every website of this client stops serving at once. After the grace period, all their documents, chunks, vectors, crawls, logs and keys are permanently deleted, then the client
              itself. The audit log keeps a record.
            </p>
            <ActionForm action={deleteClientAction.bind(null, clientId)} submitLabel="Delete client" danger pendingLabel="Scheduling…">
              <div className="form-grid">
                <Field label={`Type "${client.name}" to confirm`} name="confirmName" />
                <Field label="Grace period (days)" name="graceDays" type="number" min={0} max={90} defaultValue={7} />
              </div>
            </ActionForm>
          </Card>
        </>
      )}
    </>
  )
}
