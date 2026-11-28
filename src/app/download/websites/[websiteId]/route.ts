import { notFound } from 'next/navigation'

import { errorMessage } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { backendDownload } from '@/lib/backend'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Every page of a website as Markdown files in a zip, streamed through this server with the admin's session. */
export async function GET(_req: Request, { params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId } = await params
  if (!UUID.test(websiteId)) notFound()
  const { token } = await requireAdmin()
  try {
    return await backendDownload(`/api/admin/v1/websites/${websiteId}/markdown.zip`, token)
  } catch (err) {
    return new Response(errorMessage(err), { status: 502, headers: { 'content-type': 'text/plain; charset=utf-8' } })
  }
}
