import type { Metadata } from 'next'

import { ApiCard, CreateKeyCard, EmbedGuide, KeysCard, OriginsCard, RotateKeyCard, WidgetSettingsCard } from '@/components/integration'
import { ErrorBox } from '@/components/ui'
import { errorMessage } from '@/lib/api'
import { portalApi } from '@/lib/portal/api'

import { portalCreateKeyAction, portalRevokeKeyAction, portalRotateKeyAction, portalSaveOriginsAction, portalSaveWidgetAction } from '../../../../actions'

export const metadata: Metadata = { title: 'Integration' }

/** Keys, origins, the widget and how to embed it: everything the website's developers need, in one place. */
export default async function PortalIntegrationPage({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId } = await params
  let data
  try {
    const [detail, widget, keys] = await Promise.all([portalApi.website(websiteId), portalApi.widget(websiteId), portalApi.keys(websiteId)])
    data = { website: detail.website, widget, keys }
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
        live={website.publicSearch}
        hasPublishable={keys.some((k) => k.kind === 'publishable' && k.status === 'active')}
        keysHref="#keys"
        showBuildHints={false}
      />
      <div id="keys" />
      <KeysCard keys={keys} revoke={portalRevokeKeyAction.bind(null, websiteId)} showCreator />
      <RotateKeyCard keys={keys} action={portalRotateKeyAction.bind(null, websiteId)} />
      <CreateKeyCard action={portalCreateKeyAction.bind(null, websiteId)} />
      <OriginsCard origins={website.allowedOrigins} action={portalSaveOriginsAction.bind(null, websiteId)} />
      <WidgetSettingsCard widget={widget.widget} action={portalSaveWidgetAction.bind(null, websiteId)} />
      <ApiCard embed={widget.embed} />
    </>
  )
}
