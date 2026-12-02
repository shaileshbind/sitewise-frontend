import { ApiCard, EmbedGuide, WidgetSettingsCard } from '@/components/integration'
import { ErrorBox } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'

import { saveWidgetAction } from '../../../actions'

export default async function IntegrationPage({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId: projectId } = await params
  let data
  try {
    const [website, widget, keys] = await Promise.all([api.getWebsite(projectId), api.widget(projectId), api.credentials(projectId)])
    data = { website, widget, keys }
  } catch (err) {
    return <ErrorBox message={errorMessage(err)} />
  }
  const { website, widget, keys } = data

  return (
    <>
      <EmbedGuide
        embed={widget.embed}
        widget={widget.widget}
        allowedOrigins={website.allowedOrigins}
        websiteUrl={website.websiteUrl}
        live={website.clientStatus === 'active' && website.status === 'active'}
        hasPublishable={keys.some((k) => k.kind === 'publishable' && k.status === 'active')}
        keysHref={`/websites/${projectId}/security`}
      />
      <WidgetSettingsCard widget={widget.widget} action={saveWidgetAction.bind(null, projectId)} />
      <ApiCard embed={widget.embed} />
    </>
  )
}
