import { SubmitButton } from '@/components/client'
import { ActionForm, Field, Select, TextArea } from '@/components/forms'
import { Badge, Card, DateTime, EmptyState, ErrorBox, Table } from '@/components/ui'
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
  const live = credentials.filter((c) => c.status === 'active' || c.status === 'expiring')
  const active = credentials.filter((c) => c.status === 'active')

  return (
    <>
      <Card title="API keys">
        <p className="muted" style={{ marginTop: 0 }}>
          Secret keys are for the website owner&apos;s own server. Publishable keys can only search, and only from the allowed origins below. Keys are shown once and stored only as a hash.
        </p>
        {credentials.length === 0 ? (
          <EmptyState title="No keys." />
        ) : (
          <Table caption="API keys">
            <thead>
              <tr>
                <th>Key</th>
                <th>Kind</th>
                <th>Status</th>
                <th>Label</th>
                <th>Last used</th>
                <th>Expires</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {credentials.map((c) => (
                <tr key={c.id}>
                  <td>
                    <code>
                      rag_{c.kind === 'secret' ? 'sk' : 'pk'}_{c.lookupPrefix}_…
                    </code>
                  </td>
                  <td>{c.kind}</td>
                  <td>
                    <Badge value={c.status} />
                    {c.status === 'expiring' && c.overlapUntil ? (
                      <div className="muted small-text">
                        until <DateTime value={c.overlapUntil} />
                      </div>
                    ) : null}
                  </td>
                  <td>{c.label ?? <span className="muted">—</span>}</td>
                  <td>
                    <DateTime value={c.lastUsedAt} />
                  </td>
                  <td>
                    <DateTime value={c.expiresAt} />
                  </td>
                  <td>
                    {c.status === 'active' ? (
                      <form action={revokeCredentialAction.bind(null, projectId, c.id)}>
                        <SubmitButton className="secondary small" confirm="Revoke this key? Requests using it are refused immediately.">
                          Revoke
                        </SubmitButton>
                      </form>
                    ) : c.status === 'expiring' ? (
                      <form action={revokeCredentialAction.bind(null, projectId, c.id)}>
                        <SubmitButton className="secondary small" confirm="End the overlap now and revoke this key?">
                          Revoke now
                        </SubmitButton>
                      </form>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <p className="small-text muted">{live.length} usable key(s).</p>
      </Card>

      {active.length ? (
        // Outside the table on purpose: the table refreshes after a rotation, and this form must stay to show the new key.
        <Card title="Rotate a key">
          <ActionForm action={rotateCredentialAction.bind(null, projectId)} submitLabel="Rotate key" pendingLabel="Rotating…">
            <div className="form-grid">
              <Select
                label="Key"
                name="credentialId"
                options={active.map((c) => [c.id, `rag_${c.kind === 'secret' ? 'sk' : 'pk'}_${c.lookupPrefix}_… (${c.kind}${c.label ? `, ${c.label}` : ''})`])}
              />
              <Field label="Old key keeps working for (hours)" name="overlapHours" type="number" defaultValue={24} min={0} max={168} help="0 = revoke the old key immediately" />
            </div>
          </ActionForm>
        </Card>
      ) : null}

      {website.status !== 'pending_deletion' ? (
        <Card title="Create a key">
          <ActionForm action={createCredentialAction.bind(null, projectId)} submitLabel="Create key" pendingLabel="Creating…">
            <div className="form-grid">
              <Select
                label="Kind"
                name="kind"
                defaultValue="secret"
                options={[
                  ['secret', 'Secret (server to server)'],
                  ['publishable', 'Publishable (browser widget, search only)'],
                ]}
              />
              <Field label="Label (optional)" name="label" placeholder="e.g. Production website" />
              <Field label="Expires on (optional)" name="expiresAt" type="date" />
            </div>
          </ActionForm>
        </Card>
      ) : null}

      <Card title="Allowed origins">
        <p className="muted" style={{ marginTop: 0 }}>
          Browser origins that may use this website&apos;s publishable keys, one per line, exactly as <code>https://www.example.com</code>. No wildcards, no paths.
        </p>
        <ActionForm action={saveOriginsAction.bind(null, projectId)} submitLabel="Save origins" pendingLabel="Saving…">
          <TextArea label="Origins" name="origins" defaultValue={website.allowedOrigins.join('\n')} rows={4} code />
        </ActionForm>
      </Card>
    </>
  )
}
