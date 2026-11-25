import type { Metadata } from 'next'
import Link from 'next/link'

import { Badge, DateTime, EmptyState, ErrorBox, PageHeader, Pagination, Table } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'

export const metadata: Metadata = { title: 'Clients' }

type Search = { q?: string; status?: string; page?: string }

export default async function ClientsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams
  const page = Math.max(1, Number(sp.page) || 1)
  const status = ['active', 'inactive', 'pending_deletion'].includes(sp.status ?? '') ? sp.status : undefined
  let data: Awaited<ReturnType<typeof api.listClients>> | null = null
  let error: string | null = null
  try {
    data = await api.listClients({ q: sp.q?.slice(0, 200), status, page })
  } catch (err) {
    error = errorMessage(err)
  }
  return (
    <>
      <PageHeader title="Clients" description="Each client has one website and its own isolated search index." actions={<Link href="/clients/new" className="button">New client</Link>} />
      <form className="filters" role="search">
        <div className="field">
          <label htmlFor="q">Search</label>
          <input id="q" name="q" defaultValue={sp.q} placeholder="Name or website" />
        </div>
        <div className="field">
          <label htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={status ?? ''}>
            <option value="">Any</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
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
                <th>Website</th>
                <th>Status</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((c) => (
                <tr key={c.projectId}>
                  <td>
                    <Link href={`/clients/${c.projectId}`}>{c.name}</Link>
                  </td>
                  <td className="wrap">{c.websiteUrl}</td>
                  <td>
                    <Badge value={c.status} />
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
