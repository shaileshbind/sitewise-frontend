import type { Metadata } from 'next'

import { ActionForm } from '@/components/forms'
import { Card, PageHeader } from '@/components/ui'
import { requireClientUser } from '@/lib/portal/auth'

import { portalChangePasswordAction, portalEndOtherSessionsAction } from '../../actions'

export const metadata: Metadata = { title: 'Account' }

export default async function PortalAccountPage() {
  const me = await requireClientUser()
  return (
    <>
      <PageHeader title="Account" description={`${me.user.name ? `${me.user.name} · ` : ''}${me.user.email} · ${me.user.role}`} />
      <Card title="Change password">
        <ActionForm action={portalChangePasswordAction} submitLabel="Change password" pendingLabel="Saving…">
          <input type="hidden" name="username" value={me.user.email} autoComplete="username" />
          <div className="form-grid">
            <div className="field">
              <label htmlFor="currentPassword">Current password</label>
              <input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required />
            </div>
            <div className="field">
              <label htmlFor="newPassword">New password</label>
              <input id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={12} required aria-describedby="new-help" />
              <span id="new-help" className="help">
                At least 12 characters. Your other sessions end.
              </span>
            </div>
            <div className="field">
              <label htmlFor="confirm">Repeat the new password</label>
              <input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
            </div>
          </div>
        </ActionForm>
      </Card>
      <Card title="Sessions">
        <p className="muted" style={{ marginTop: 0 }}>
          A session ends after 2 hours without activity, and 12 hours after signing in. Sign out everywhere else if you used a shared or lost device.
        </p>
        <ActionForm action={portalEndOtherSessionsAction} submitLabel="Sign out everywhere else" pendingLabel="Signing out…" />
      </Card>
    </>
  )
}
