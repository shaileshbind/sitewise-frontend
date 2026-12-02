import { CreateKeyCard, KeysCard, OriginsCard, RotateKeyCard } from '@/components/integration'
import { ErrorBox } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'

import { createCredentialAction, revokeCredentialAction, rotateCredentialAction, saveOriginsAction } from '../../../actions'

export default async function SecurityPage({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId: projectId } = await params
  let data
  try {
    const [website, credentials] = await Promise.all([api.getWebsite(projectId), api.credentials(projectId)])
    data = { website, credentials }
  } catch (err) {
    return <ErrorBox message={errorMessage(err)} />
  }
  const { website, credentials } = data

  return (
    <>
      <KeysCard keys={credentials} revoke={revokeCredentialAction.bind(null, projectId)} />
      <RotateKeyCard keys={credentials} action={rotateCredentialAction.bind(null, projectId)} />
      {website.status !== 'pending_deletion' ? <CreateKeyCard action={createCredentialAction.bind(null, projectId)} /> : null}
      <OriginsCard origins={website.allowedOrigins} action={saveOriginsAction.bind(null, projectId)} />
    </>
  )
}
