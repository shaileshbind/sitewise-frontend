import { PlaygroundForm } from '@/components/forms'

import { playgroundAction } from '../../../actions'

export default async function PlaygroundPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  return (
    <>
      <p className="muted" style={{ marginTop: 0 }}>
        The same search a visitor gets, run with your admin session (no client key involved), plus the retrieved chunks and their scores. Playground searches don&apos;t count against the
        client&apos;s quota.
      </p>
      <PlaygroundForm action={playgroundAction.bind(null, projectId)} />
    </>
  )
}
