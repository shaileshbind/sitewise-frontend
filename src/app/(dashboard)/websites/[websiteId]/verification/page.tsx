import { AutoRefresh, CopyButton, SubmitButton } from '@/components/client'
import { ActionForm, TextArea } from '@/components/forms'
import { Badge, Card, DateTime, ErrorBox, Table } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import type { VerificationRecord } from '@/lib/schemas'

import { checkVerificationAction, overrideVerificationAction, revokeVerificationAction } from '../../../actions'

const METHOD: Record<VerificationRecord['method'], string> = {
  dns_txt: 'DNS TXT record',
  http_file: 'verification file',
  meta_tag: 'meta tag',
  admin_override: 'admin override',
}

const hostLabel = (host: string) => (host.startsWith('*.') ? `Every subdomain of ${host.slice(2)}` : host)

function Instructions({ i }: { i: NonNullable<VerificationRecord['instructions']> }) {
  return (
    <div className="instructions">
      <h3>Prove it one of these ways</h3>
      <ol>
        <li>
          <strong>DNS TXT record</strong> on <code>{i.dns.name}</code> (or any parent domain), with the value <code className="wrap">{i.dns.value}</code> <CopyButton value={i.dns.value} />
          <div className="muted small-text">Also covers every subdomain. DNS changes can take a while to appear.</div>
        </li>
        {i.file ? (
          <li>
            <strong>File</strong> at <code className="wrap">{i.file.url}</code> containing <code>{i.file.content}</code> <CopyButton value={i.file.content} />
          </li>
        ) : null}
        {i.meta ? (
          <li>
            <strong>Meta tag</strong> in the <code>&lt;head&gt;</code> of <code className="wrap">{i.meta.url}</code>: <code className="wrap">{i.meta.tag}</code> <CopyButton value={i.meta.tag} />
          </li>
        ) : (
          <li className="muted">A file or meta tag can&apos;t prove control of subdomains: only a DNS record (or an admin override) can.</li>
        )}
      </ol>
      <p className="muted small-text">New records are checked every hour for a week, or right away with Check now. Any of the methods works.</p>
    </div>
  )
}

function RecordCard({ projectId, r }: { projectId: string; r: VerificationRecord }) {
  return (
    <Card
      title={hostLabel(r.host)}
      actions={
        <div className="actions">
          {r.method !== 'admin_override' ? <ActionForm action={checkVerificationAction.bind(null, projectId, r.id)} submitLabel="Check now" pendingLabel="Queuing…" className="inline-form" /> : null}
          <form action={revokeVerificationAction.bind(null, projectId, r.id)} className="inline-form">
            <SubmitButton className="secondary small" confirm="Revoke this verification? If nothing else covers the website, its crawling pauses until it is verified again.">
              Revoke
            </SubmitButton>
          </form>
        </div>
      }
    >
      <dl className="kv">
        <dt>Status</dt>
        <dd>
          <Badge value={r.status} /> {r.checkRequestedAt ? <span className="muted small-text">check queued…</span> : null}
        </dd>
        {r.status === 'verified' ? (
          <>
            <dt>Proved by</dt>
            <dd>
              {METHOD[r.method]} {r.matchedRecord ? <code className="wrap">{r.matchedRecord}</code> : null}
            </dd>
            <dt>Verified</dt>
            <dd>
              <DateTime value={r.verifiedAt} />
            </dd>
          </>
        ) : null}
        {r.overrideReason ? (
          <>
            <dt>Reason</dt>
            <dd>
              {r.overrideReason} <span className="muted small-text">({r.createdBy})</span>
            </dd>
          </>
        ) : null}
        {r.method !== 'admin_override' ? (
          <>
            <dt>Last checked</dt>
            <dd>
              <DateTime value={r.lastCheckedAt} />
              {r.consecutiveFailures > 0 ? <span className="muted small-text"> · {r.consecutiveFailures} failed check(s) in a row</span> : null}
            </dd>
          </>
        ) : null}
        {r.lastError ? (
          <>
            <dt>Last result</dt>
            <dd className="small-text wrap">{r.lastError}</dd>
          </>
        ) : null}
      </dl>
      {r.instructions && r.status !== 'verified' ? <Instructions i={r.instructions} /> : null}
    </Card>
  )
}

export default async function VerificationPage({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId: projectId } = await params
  let v
  try {
    v = await api.verification(projectId)
  } catch (err) {
    return <ErrorBox message={errorMessage(err)} />
  }
  const live = v.records.filter((r) => r.status !== 'revoked')
  const history = v.records.filter((r) => r.status === 'revoked')
  const site = v.required.hosts[0] ?? ''

  return (
    <>
      <Card title="Domain ownership" actions={<AutoRefresh active={v.checking} />}>
        <p className="row" style={{ marginTop: 0 }}>
          <Badge value={v.status} />
          <span>
            {v.verified
              ? 'Verified: crawls, scheduled recrawls and page-update webhooks can run.'
              : `Nothing is crawled until ${v.missing.map(hostLabel).join(', ')} ${v.missing.length === 1 ? 'is' : 'are'} proven. Search keeps working either way.`}
          </span>
        </p>
        <p className="muted small-text">
          To prove: {v.required.hosts.join(', ')}
          {v.required.allSubdomains ? ` and every subdomain of ${site.replace(/^www\./, '')} (crawling all subdomains is on)` : ''}. Verified records are re-checked weekly; two failed
          checks in a row pause crawling.
        </p>
      </Card>

      {live.map((r) => (
        <RecordCard key={r.id} projectId={projectId} r={r} />
      ))}

      <Card title="Verify by admin override">
        <p className="muted" style={{ marginTop: 0 }}>
          For a site you know the client controls but where they can&apos;t add a record (yet). It covers the whole website, including subdomains, is never re-checked, and is recorded
          in the audit log with your reason.
        </p>
        <ActionForm
          action={overrideVerificationAction.bind(null, projectId)}
          submitLabel="Verify by override"
          pendingLabel="Saving…"
          confirm="Vouch for this domain without a DNS record, file or tag? It is recorded in the audit log."
        >
          <TextArea label="Reason (10–500 characters)" name="reason" rows={2} />
        </ActionForm>
      </Card>

      {history.length ? (
        <Card title="History">
          <Table caption="Revoked and replaced verifications">
            <thead>
              <tr>
                <th>Host</th>
                <th>Method</th>
                <th>Created</th>
                <th>Revoked</th>
                <th>By</th>
              </tr>
            </thead>
            <tbody>
              {history.map((r) => (
                <tr key={r.id}>
                  <td>{hostLabel(r.host)}</td>
                  <td>{METHOD[r.method]}</td>
                  <td>
                    <DateTime value={r.createdAt} />
                  </td>
                  <td>
                    <DateTime value={r.revokedAt} />
                  </td>
                  <td className="small-text">{r.createdBy}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      ) : null}
    </>
  )
}
