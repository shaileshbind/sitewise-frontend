import { AutoRefresh } from '@/components/client'
import { ActionForm, Checkbox, Field, TextArea } from '@/components/forms'
import { Badge, Card, DateTime, EmptyState, ErrorBox, Table } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'

import { configureCmsAction, disconnectCmsAction, rotateWebhookSecretAction, startCmsSyncAction, testCmsAction } from '../../../actions'

const exampleCollections = (site: string) =>
  JSON.stringify(
    [
      { slug: 'posts', titleField: 'title', slugField: 'slug', bodyFields: ['content'], urlPattern: `${site.replace(/\/$/, '')}/blog/{slug}`, publishedAtField: 'publishedAt' },
      { slug: 'pages', titleField: 'title', slugField: 'slug', bodyFields: ['layout'], urlPattern: `${site.replace(/\/$/, '')}/{slug}` },
    ],
    null,
    2,
  )

export default async function CmsPage({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId: projectId } = await params
  let data
  try {
    const [website, source, runs] = await Promise.all([api.getWebsite(projectId), api.cms(projectId), api.cmsSyncs(projectId)])
    data = { website, source, runs }
  } catch (err) {
    return <ErrorBox message={errorMessage(err)} />
  }
  const { website, source, runs } = data
  const running = runs.some((r) => r.state === 'queued' || r.state === 'running')
  const indexed = source ? Object.values(source.documents).reduce((s, n) => s + n, 0) : 0

  return (
    <>
      {source ? (
        <Card title="Connection" actions={<AutoRefresh active={running} />}>
          <dl className="kv">
            <dt>CMS</dt>
            <dd>{source.config.baseUrl}</dd>
            <dt>Status</dt>
            <dd>
              <Badge value={source.enabled ? 'active' : 'inactive'} /> {source.hasApiKey ? 'read-only API key stored (encrypted, never shown)' : 'no API key'}
            </dd>
            <dt>Webhook URL path</dt>
            <dd>
              <code>{source.webhookPath}</code> <span className="muted small-text">(on the backend&apos;s public address; see docs/rag/CMS_CONNECTOR.md)</span>
            </dd>
            <dt>Indexed from CMS</dt>
            <dd>
              {indexed} document(s){source.latestRun ? ` · ${source.latestRun.publishedTotal} published at last sync` : ''}
            </dd>
            <dt>Last full sync</dt>
            <dd>
              <DateTime value={source.lastSyncedAt} />
            </dd>
          </dl>
          <div className="row" style={{ marginTop: 14, alignItems: 'flex-start' }}>
            <ActionForm action={testCmsAction.bind(null, projectId)} submitLabel="Test connection" pendingLabel="Testing…" />
            <ActionForm action={startCmsSyncAction.bind(null, projectId)} submitLabel="Run backfill" pendingLabel="Queuing…" />
            <ActionForm action={rotateWebhookSecretAction.bind(null, projectId)} submitLabel="Rotate webhook secret" confirm="Rotate the webhook secret? The old one stops working immediately." />
          </div>
        </Card>
      ) : (
        <EmptyState title="No CMS connected.">Connect the website&apos;s Payload CMS below to index its published content. Until then, the website crawl is the only source.</EmptyState>
      )}

      <Card title={source ? 'Edit connection' : 'Connect a Payload CMS'}>
        <ActionForm action={configureCmsAction.bind(null, projectId)} submitLabel={source ? 'Save' : 'Connect'} pendingLabel="Checking and saving…">
          <div className="form-grid">
            <Field label="CMS base URL" name="baseUrl" type="url" defaultValue={source?.config.baseUrl} placeholder="https://cms.example.com" help="The Payload server (without /api). Public addresses only." />
            <Field label="Auth collection" name="authCollection" defaultValue={source?.config.authCollection ?? 'users'} help="Collection of the read-only API user." />
            <Field
              label={source ? 'Read-only API key (leave empty to keep the stored one)' : 'Read-only API key'}
              name="apiKey"
              type="password"
              help="Stored encrypted and never shown again."
            />
          </div>
          <TextArea
            label="Collections and field mapping (JSON)"
            name="collections"
            rows={14}
            code
            defaultValue={source ? JSON.stringify(source.config.collections, null, 2) : exampleCollections(website.websiteUrl)}
            help={
              <>
                Per collection: <code>slug</code>, <code>titleField</code>, <code>slugField</code>, <code>bodyFields</code> (rich text, blocks, textarea or HTML), <code>urlPattern</code> with{' '}
                <code>{'{slug}'}</code> or <code>{'{id}'}</code> on this website, optional <code>publishedAtField</code>, <code>languageField</code>, and <code>publication</code> (&quot;status&quot;
                for collections with drafts, the default; &quot;always&quot; only if every record is public).
              </>
            }
          />
          <Checkbox label="Enabled" name="enabled" defaultChecked={source?.enabled ?? true} />
        </ActionForm>
      </Card>

      {runs.length ? (
        <Card title="Sync history">
          <Table caption="CMS sync runs">
            <thead>
              <tr>
                <th>Run</th>
                <th>Kind</th>
                <th>State</th>
                <th>Published</th>
                <th>Indexed</th>
                <th>Unchanged</th>
                <th>Removed</th>
                <th>Failed</th>
                <th>Started</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id}>
                  <td>#{r.id}</td>
                  <td>{r.kind}</td>
                  <td>
                    <Badge value={r.state} />
                  </td>
                  <td>{r.publishedTotal}</td>
                  <td>{r.indexed}</td>
                  <td>{r.unchanged}</td>
                  <td>{r.removed}</td>
                  <td>{r.failed}</td>
                  <td>
                    <DateTime value={r.startedAt ?? r.createdAt} />
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
          {runs.filter((r) => r.error || r.errors.length).map((r) => (
            <details key={r.id} style={{ marginTop: 12 }}>
              <summary>
                Run #{r.id}: {r.error ?? `${r.errors.length} record error(s)`}
              </summary>
              <ul className="small-text">
                {r.errors.map((e, i) => (
                  <li key={i}>
                    {e.collection} {e.recordId ?? ''}: {e.reason.replace(/_/g, ' ')}
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </Card>
      ) : null}

      {source ? (
        <Card title="Disconnect">
          <p className="muted" style={{ marginTop: 0 }}>
            Removes every CMS document from search (crawled copies they replaced come back) and deletes the stored key and webhook secret.
          </p>
          <ActionForm action={disconnectCmsAction.bind(null, projectId, website.name)} submitLabel="Disconnect CMS" danger>
            <Field label={`Type "${website.name}" to confirm`} name="confirmName" />
          </ActionForm>
        </Card>
      ) : null}
    </>
  )
}
