import type { ActionState } from '@/app/(dashboard)/actions'
import { SubmitButton } from '@/components/client'
import { ActionForm, Field, Select } from '@/components/forms'
import { Badge, Card, DateTime, EmptyState, Table } from '@/components/ui'
import type { TeamRowAction } from '@/lib/integrationForms'
import type { ClientUser } from '@/lib/portal/schemas'

/**
 * A client's dashboard logins (ADR-066), shared by the admin client page and the client's own Team page. Links are
 * shown once by the form that created them, to be sent on by whoever made them.
 */

type FormAction = (prev: ActionState, fd: FormData) => Promise<ActionState>

function RowButton({ action, label, confirm }: { action: () => Promise<void>; label: string; confirm?: string }) {
  return (
    <form action={action}>
      <SubmitButton className="secondary small" confirm={confirm}>
        {label}
      </SubmitButton>
    </form>
  )
}

export function TeamTable({ users, row, selfId, canManage }: { users: ClientUser[]; row: (userId: string, action: TeamRowAction) => Promise<void>; selfId?: string; canManage: boolean }) {
  if (users.length === 0) return <EmptyState title="No logins yet.">Invite someone below; they choose their own password through the link.</EmptyState>
  return (
    <Table caption="Dashboard logins">
      <thead>
        <tr>
          <th>Login</th>
          <th>Role</th>
          <th>Status</th>
          <th>Last sign-in</th>
          <th>Open link</th>
          {canManage ? <th>Actions</th> : null}
        </tr>
      </thead>
      <tbody>
        {users.map((u) => (
          <tr key={u.id}>
            <td className="wrap">
              {u.name ? <div>{u.name}</div> : null}
              <div className={u.name ? 'muted small-text' : undefined}>{u.email}</div>
              {u.id === selfId ? <div className="muted small-text">(you)</div> : null}
            </td>
            <td>{u.role}</td>
            <td>
              <Badge value={u.status} />
              {u.activeSessions ? <div className="muted small-text">signed in ({u.activeSessions})</div> : null}
            </td>
            <td>
              <DateTime value={u.lastLoginAt} />
            </td>
            <td className="small-text">
              {u.openLink ? (
                <>
                  {u.openLink.kind === 'invite' ? 'Invitation' : 'Password reset'} until <DateTime value={u.openLink.expiresAt} />
                </>
              ) : (
                <span className="muted">—</span>
              )}
            </td>
            {canManage ? (
              <td>
                {u.id === selfId ? (
                  <span className="muted small-text">Change your own login under Account</span>
                ) : (
                  <div className="row">
                    {u.role === 'owner' ? (
                      <RowButton action={row.bind(null, u.id, 'make-member')} label="Make member" confirm="Make this login a member? Members can't manage the team." />
                    ) : (
                      <RowButton action={row.bind(null, u.id, 'make-owner')} label="Make owner" confirm="Make this login an owner? Owners can invite and remove people." />
                    )}
                    {u.status === 'disabled' ? (
                      <RowButton action={row.bind(null, u.id, 'enable')} label="Enable" />
                    ) : (
                      <RowButton action={row.bind(null, u.id, 'disable')} label="Disable" confirm="Disable this login? Its sessions end at once and it can't sign in until enabled again." />
                    )}
                    {u.activeSessions ? (
                      <RowButton action={row.bind(null, u.id, 'end-sessions')} label="Sign out everywhere" confirm="End every session of this login now?" />
                    ) : null}
                    <RowButton action={row.bind(null, u.id, 'remove')} label="Remove" confirm="Remove this login? It is deleted with its sessions and links." />
                  </div>
                )}
              </td>
            ) : null}
          </tr>
        ))}
      </tbody>
    </Table>
  )
}

export function InviteCard({ action, defaultRole = 'member' }: { action: FormAction; defaultRole?: 'owner' | 'member' }) {
  return (
    <Card title="Invite someone">
      <p className="muted" style={{ marginTop: 0 }}>
        You get a link to send yourself (no email is sent). It works once, for 72 hours; the person chooses their password with it. Owners can also invite and remove people;
        members can do everything else.
      </p>
      <ActionForm action={action} submitLabel="Create invitation" pendingLabel="Creating…">
        <div className="form-grid">
          <Field label="Email" name="email" type="email" required />
          <Field label="Name (optional)" name="name" />
          <Select
            label="Role"
            name="role"
            defaultValue={defaultRole}
            options={[
              ['member', 'Member'],
              ['owner', 'Owner (manages the team)'],
            ]}
          />
        </div>
      </ActionForm>
    </Card>
  )
}

/** A new invitation link (not yet accepted) or a password-reset link (active login). Older links stop working. */
export function SignInLinkCard({ users, action, selfId }: { users: ClientUser[]; action: FormAction; selfId?: string }) {
  const eligible = users.filter((u) => u.status !== 'disabled' && u.id !== selfId)
  if (!eligible.length) return null
  return (
    <Card title="New sign-in link">
      <p className="muted" style={{ marginTop: 0 }}>
        For someone whose invitation expired or who forgot their password. A reset link is valid for 24 hours and signs them out everywhere once used.
      </p>
      <ActionForm action={action} submitLabel="Create link" pendingLabel="Creating…">
        <Select label="Login" name="userId" options={eligible.map((u) => [u.id, `${u.email} — ${u.status === 'invited' ? 'new invitation' : 'password reset'}`])} />
      </ActionForm>
    </Card>
  )
}
