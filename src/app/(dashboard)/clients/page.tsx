import type { Metadata } from 'next'
import Link from 'next/link'

import { Badge, DateTime, EmptyState, ErrorBox, Num, PageHeader, Pagination, Table } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'

export const metadata: Metadata = { title: 'Clients' }

type Search = { q?: string; status?: string; page?: string }

const STATUSES = ['pending', 'active', 'inactive', 'suspended', 'pending_deletion']

export default async function ClientsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams
  const page = Math.max(1, Number(sp.page) || 1)
  const status = STATUSES.includes(sp.status ?? '') ? sp.status : undefined
  let data: Awaited<ReturnType<typeof api.listClients>> | null = null
  let error: string | null = null
  try {
    data = await api.listClients({ q: sp.q?.slice(0, 200), status, page })
  } catch (err) {
    error = errorMessage(err)
  }
  return (
    <>
      <PageHeader
        title="Clients"
        description="The companies you serve. Each client has a plan and owns one or more websites, and each website has its own isolated search index."
        actions={
          <Link href="/clients/new" className="button">
            New client
          </Link>
        }
      />
      <form className="filters" role="search">
        <div className="field">
          <label htmlFor="q">Search</label>
          <input id="q" name="q" defaultValue={sp.q} placeholder="Name, company or email" />
        </div>
        <div className="field">
          <label htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={status ?? ''}>
            <option value="">Any</option>
            <option value="pending">Pending</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="suspended">Suspended</option>
            <option value="pending_deletion">Pending deletion</option>
          </select>
        </div>
        <button type="submit" className="secondary">
          Filter
        </button>
      </form>
      {error ? <ErrorBox message={error} /> : null}
      {data && data.items.length === 0 ? (
        <EmptyState title={sp.q || status ? 'No clients match these filters.' : 'No clients yet.'}>
          <Link href="/clients/new">Create the first client</Link>
        </EmptyState>
      ) : null}
      {data && data.items.length > 0 ? (
        <>
          <Table caption="Clients">
            <thead>
              <tr>
                <th>Name</th>
                <th>Plan</th>
                <th>Status</th>
                <th>Websites</th>
                <th>Searches this month</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((c) => (
                <tr key={c.clientId}>
                  <td>
                    <Link href={`/clients/${c.clientId}`}>{c.name}</Link>
                    {c.companyName && c.companyName !== c.name ? <div className="muted small-text">{c.companyName}</div> : null}
                  </td>
                  <td>{c.plan.name}</td>
                  <td>
                    <Badge value={c.status} />
                  </td>
                  <td>
                    <Num value={c.websiteCount} />
                    {c.limits.maxWebsites !== null ? <span className="muted"> / {c.limits.maxWebsites}</span> : null}
                  </td>
                  <td>
                    <Num value={c.monthUsage?.searches ?? 0} />
                    {c.limits.monthlySearches !== null ? (
                      <span className="muted">
                        {' '}
                        / <Num value={c.limits.monthlySearches} />
                      </span>
                    ) : null}
                  </td>
                  <td>
                    <DateTime value={c.createdAt} />
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination basePath="/clients" params={{ q: sp.q, status }} page={data.page} pageSize={data.pageSize} total={data.total} />
        </>
      ) : null}
    </>
  )
}
