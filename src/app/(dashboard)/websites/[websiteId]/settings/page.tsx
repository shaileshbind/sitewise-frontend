import { SubmitButton } from '@/components/client'
import { ActionForm, Checkbox, Field, Select, TextArea } from '@/components/forms'
import { Card, ErrorBox } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'

import { websiteStatusAction, deleteWebsiteAction, updateWebsiteAction } from '../../../actions'

export default async function SettingsPage({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId: projectId } = await params
  let c
  try {
    c = await api.getWebsite(projectId)
  } catch (err) {
    return <ErrorBox message={errorMessage(err)} />
  }
  const deleted = c.status === 'pending_deletion'

  return (
    <>
      {deleted ? (
        <Card title="Restore">
          <p>This website is scheduled for deletion. Restoring it brings it back with all its data (it stays inactive until you activate it if it was inactive before).</p>
          <form action={websiteStatusAction.bind(null, projectId, 'restore')}>
            <SubmitButton>Restore website</SubmitButton>
          </form>
        </Card>
      ) : (
        <>
          <Card title="Website settings">
            <ActionForm action={updateWebsiteAction.bind(null, projectId)} submitLabel="Save settings" pendingLabel="Saving…">
              <input type="hidden" name="originalWebsiteUrl" value={c.websiteUrl} />
              <h3>Website</h3>
              <div className="form-grid">
                <Field label="Name" name="name" defaultValue={c.name} required />
                <Field label="Website URL" name="websiteUrl" type="url" defaultValue={c.websiteUrl} required help="Changing it re-checks the address." />
                <Field label="Technical contact name" name="contactName" defaultValue={c.contactName} />
                <Field label="Technical contact email" name="contactEmail" type="email" defaultValue={c.contactEmail} />
              </div>
              <Checkbox label="Also crawl subdomains" name="includeSubdomains" defaultChecked={c.includeSubdomains} />
              <p className="muted small-text" style={{ marginTop: 0 }}>
                Crawling every subdomain needs a DNS verification record (or an override). To add only a few subdomains, list them on the Crawler tab instead.
              </p>
              <Checkbox label="Store full answers in search logs (off: only redacted queries are kept)" name="storeAnswers" defaultChecked={c.storeAnswers} />

              <h3>Quotas</h3>
              <div className="form-grid">
                <Field label="Monthly searches" name="quotaMonthlyRequests" type="number" min={0} defaultValue={c.quotaMonthlyRequests} help="Empty = no limit" />
                <Field label="Monthly AI tokens" name="quotaMonthlyTokens" type="number" min={0} defaultValue={c.quotaMonthlyTokens} help="Empty = no limit" />
                <Field label="Alert at (% of quota)" name="quotaSoftPct" type="number" min={1} max={100} defaultValue={c.quotaSoftPct} />
              </div>

              <h3>Answers</h3>
              <div className="form-grid">
                <Field label="Answer model" name="chatModel" defaultValue={c.aiConfig.chatModel} placeholder="platform default" help="e.g. global.anthropic.claude-sonnet-5-5 (Bedrock)" />
                <Field label="Temperature" name="temperature" type="number" step="0.05" min={0} max={1} defaultValue={c.aiConfig.temperature} placeholder="0.2" />
                <Field label="Max answer tokens" name="maxAnswerTokens" type="number" min={64} max={4096} defaultValue={c.aiConfig.maxAnswerTokens} placeholder="512" />
              </div>
              <TextArea
                label="Extra instructions (optional)"
                name="extraInstructions"
                defaultValue={c.aiConfig.extraInstructions}
                help="Style guidance appended after the platform rules, e.g. tone or brand name. It can't override the grounding or safety rules."
              />

              <h3>Retrieval</h3>
              <div className="form-grid">
                <Field
                  label="Similarity threshold"
                  name="similarityThreshold"
                  type="number"
                  step="0.001"
                  min={0}
                  max={1}
                  defaultValue={c.retrievalConfig.similarityThreshold}
                  placeholder="not calibrated"
                  help="Set from `npm run calibrate`. Empty = off."
                />
                <Field label="Sources per answer" name="topK" type="number" min={1} max={20} defaultValue={c.retrievalConfig.topK} placeholder="8" />
                <Field label="Max chunks per page" name="perDocumentLimit" type="number" min={1} max={5} defaultValue={c.retrievalConfig.perDocumentLimit} placeholder="2" />
              </div>

              <h3>Crawling and indexing</h3>
              <p className="muted small-text" style={{ marginTop: 0 }}>
                The recrawl schedule, extra sitemaps, subdomains and exclusion rules are on the Crawler tab.
              </p>
              <div className="form-grid">
                <Field label="Max pages" name="maxPages" type="number" min={1} defaultValue={c.indexingConfig.maxPages} placeholder="platform limit" />
                <Field label="Max link depth" name="maxDepth" type="number" min={0} max={50} defaultValue={c.indexingConfig.maxDepth} placeholder="platform limit" />
                <Field label="Misses before a removed page is deleted" name="missThreshold" type="number" min={1} max={10} defaultValue={c.indexingConfig.missThreshold} placeholder="3" />
                <Select
                  label="Full-text language"
                  name="textSearchConfig"
                  defaultValue={c.indexingConfig.textSearchConfig ?? ''}
                  options={[
                    ['', 'Automatic (from page language)'],
                    ['simple', 'Language-neutral'],
                    ['english', 'English'],
                    ['french', 'French'],
                    ['german', 'German'],
                    ['spanish', 'Spanish'],
                    ['italian', 'Italian'],
                    ['portuguese', 'Portuguese'],
                    ['dutch', 'Dutch'],
                  ]}
                />
                <Select
                  label="JavaScript rendering"
                  name="rendering"
                  defaultValue={c.indexingConfig.rendering ?? 'static'}
                  options={[
                    ['static', 'Off: read pages as the server sends them'],
                    ['auto', 'Automatic: render pages that have almost no text without it'],
                    ['always', 'Always: render every page that has scripts'],
                  ]}
                  help="For sites built in the browser (React, Vue or Angular without server rendering). Slower than reading the HTML. The page's scripts run in the crawler's browser, which can only load scripts and data from public addresses."
                />
              </div>
            </ActionForm>
          </Card>

          <Card title="Status">
            <p style={{ marginTop: 0 }}>
              {c.status === 'active'
                ? 'Active: keys work and crawls run (while its client is active). Deactivating stops every key immediately and pauses crawls; data is kept.'
                : 'Inactive: keys are refused and crawls are paused. Activating restores access (resume paused crawls from the Crawler tab).'}
            </p>
            <form action={websiteStatusAction.bind(null, projectId, c.status === 'active' ? 'deactivate' : 'activate')}>
              <SubmitButton className={c.status === 'active' ? 'secondary' : undefined} confirm={c.status === 'active' ? 'Deactivate this website? Its keys stop working immediately.' : undefined}>
                {c.status === 'active' ? 'Deactivate' : 'Activate'}
              </SubmitButton>
            </form>
          </Card>

          <Card title="Delete website">
            <p className="muted" style={{ marginTop: 0 }}>
              Keys stop working at once. After the grace period, every document, chunk, vector, crawl, log and key of this website is permanently deleted. The audit log keeps a record of the
              deletion.
            </p>
            <ActionForm action={deleteWebsiteAction.bind(null, projectId)} submitLabel="Delete website" danger pendingLabel="Scheduling…">
              <div className="form-grid">
                <Field label={`Type "${c.name}" to confirm`} name="confirmName" />
                <Field label="Grace period (days)" name="graceDays" type="number" min={0} max={90} defaultValue={7} />
              </div>
            </ActionForm>
          </Card>
        </>
      )}
    </>
  )
}
