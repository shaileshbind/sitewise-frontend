import type { Metadata } from 'next'

import { InviteCard, SignInLinkCard, TeamTable } from '@/components/team'
import { Card, ErrorBox, PageHeader } from '@/components/ui'
import { errorMessage } from '@/lib/api'
import { portalApi } from '@/lib/portal/api'
import { requireClientUser } from '@/lib/portal/auth'

import { portalInviteAction, portalTeamLinkAction, portalTeamRowAction } from '../../actions'

export const metadata: Metadata = { title: 'Team' }

export default async function PortalTeamPage() {
  const me = await requireClientUser()
  let users
  try {
    users = await portalApi.team()
  } catch (err) {
    return <ErrorBox message={errorMessage(err)} />
  }
  const owner = me.user.role === 'owner'
  return (
    <>
      <PageHeader
        title="Team"
        description={owner ? 'Everyone who can sign in to this dashboard. As an owner you can invite, change and remove people.' : 'Everyone who can sign in to this dashboard. Owners manage the team.'}
      />
      <Card title="Logins">
        <TeamTable users={users} row={portalTeamRowAction} selfId={me.user.id} canManage={owner} />
      </Card>
      {owner ? (
        <>
          <InviteCard action={portalInviteAction} />
          <SignInLinkCard users={users} action={portalTeamLinkAction} selfId={me.user.id} />
        </>
      ) : null}
    </>
  )
}
