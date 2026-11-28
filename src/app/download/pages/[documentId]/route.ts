import { notFound } from 'next/navigation'
import type { NextRequest } from 'next/server'

import { errorMessage } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { backendDownload } from '@/lib/backend'

/** One page's Markdown (`?version=N` for an older one), downloaded through this server with the admin's session. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ documentId: string }> }) {
  const { documentId } = await params
  const version = req.nextUrl.searchParams.get('version')
  if (!/^\d{1,18}$/.test(documentId) || (version !== null && !/^\d{1,6}$/.test(version))) notFound()
  const { token } = await requireAdmin()
  try {
    return await backendDownload(`/api/admin/v1/documents/${documentId}/markdown?download=1${version ? `&version=${version}` : ''}`, token)
  } catch (err) {
    return new Response(errorMessage(err), { status: 502, headers: { 'content-type': 'text/plain; charset=utf-8' } })
  }
}
