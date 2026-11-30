import type { Metadata } from 'next'
import Link from 'next/link'

import { Badge, DateTime, EmptyState, ErrorBox, PageHeader, Pagination, Table } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'

export const metadata: Metadata = { title: 'Websites' }

type Search = { q?: string; status?: string; page?: string }

export default async function WebsitesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams
  const page = Math.max(1, Number(sp.page) || 1)
  const status = ['active', 'inactive', 'pending_deletion'].includes(sp.status ?? '') ? sp.status : undefined
  let data: Awaited<ReturnType<typeof api.listWebsites>> | null = null
  let error: string | null = null
  try {
    data = await api.listWebsites({ q: sp.q?.slice(0, 200), status, page })
  } catch (err) {
    error = errorMessage(err)
  }
  return (
    <>
      <PageHeader title="Websites" description="Every website across all clients. Add a website from its client's page." />
      <form className="filters" role="search">
        <div className="field">
          <label htmlFor="q">Search</label>
          <input id="q" name="q" defaultValue={sp.q} placeholder="Website, URL or client" />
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
        <EmptyState title={sp.q || status ? 'No websites match these filters.' : 'No websites yet.'}>
          <Link href="/clients">Open a client to add one</Link>
        </EmptyState>
      ) : null}
      {data && data.items.length > 0 ? (
        <>
          <Table caption="Websites">
            <thead>
              <tr>
                <th>Website</th>
                <th>URL</th>
                <th>Client</th>
                <th>Status</th>
                <th>Domain</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((w) => (
                <tr key={w.projectId}>
                  <td>
                    <Link href={`/websites/${w.projectId}`}>{w.name}</Link>
                  </td>
                  <td className="wrap">{w.websiteUrl}</td>
                  <td>
                    <Link href={`/clients/${w.clientId}`}>{w.clientName ?? 'Client'}</Link> {w.clientStatus && w.clientStatus !== 'active' ? <Badge value={w.clientStatus} /> : null}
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
          <Pagination basePath="/websites" params={{ q: sp.q, status }} page={data.page} pageSize={data.pageSize} total={data.total} />
        </>
      ) : null}
    </>
  )
}
