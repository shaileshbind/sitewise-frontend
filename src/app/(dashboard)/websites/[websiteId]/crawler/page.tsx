import Link from 'next/link'

import { AutoRefresh, CopyButton, SubmitButton } from '@/components/client'
import { ActionForm, Field, Select, TextArea } from '@/components/forms'
import { Badge, Card, DateTime, EmptyState, ErrorBox, Pagination, ProgressBar, Table } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import type { CrawlRules } from '@/lib/schemas'

import { crawlControlAction, rotateSiteWebhookAction, saveCrawlRulesAction, saveExclusionsAction, startCrawlAction } from '../../../actions'

const PRESETS: [string, string][] = [
  ['0', 'Off'],
  ['6', 'Every 6 hours'],
  ['12', 'Every 12 hours'],
  ['24', 'Every day'],
  ['168', 'Every week'],
]

function NextRun({ s }: { s: CrawlRules['schedule'] }) {
  if (s.blockedBy === 'off') return <>No scheduled recrawls.</>
  if (s.blockedBy === 'not_verified') return <>Scheduled recrawls wait until the domain is verified.</>
  if (s.blockedBy === 'inactive') return <>Paused while the website or its client is inactive.</>
  if (s.blockedBy === 'crawl_unfinished') return <>The next one is scheduled when the current crawl finishes.</>
  const due = s.nextRunAt && new Date(s.nextRunAt) <= new Date()
  return (
    <>
      Next scheduled crawl: {due ? 'due now (the scheduler runs every 15 minutes)' : <DateTime value={s.nextRunAt} />} · every {s.effectiveHours} h
      {s.effectiveHours > s.recrawlIntervalHours ? ` (raised to the plan's minimum of ${s.minRecrawlHours} h)` : ''}
    </>
  )
}

const URL_STATUSES = ['pending', 'fetching', 'done', 'unchanged', 'skipped', 'failed', 'blocked', 'gone']

export default async function CrawlerPage({ params, searchParams }: { params: Promise<{ websiteId: string }>; searchParams: Promise<{ crawl?: string; status?: string; page?: string }> }) {
  const { websiteId: projectId } = await params
  const sp = await searchParams
  let crawls, website, rules, webhook
  try {
    ;[crawls, website, rules, webhook] = await Promise.all([api.crawls(projectId), api.getWebsite(projectId), api.crawlRules(projectId), api.siteWebhook(projectId)])
  } catch (err) {
    return <ErrorBox message={errorMessage(err)} />
  }
  const hours = rules.schedule.recrawlIntervalHours
  const preset = PRESETS.some(([v]) => v === String(hours)) ? String(hours) : 'custom'
  const selected = crawls.find((c) => c.id === sp.crawl) ?? crawls[0]
  const status = URL_STATUSES.includes(sp.status ?? '') ? sp.status : undefined
  const page = Math.max(1, Number(sp.page) || 1)
  let urls = null
  let urlError: string | null = null
  if (selected) {
    try {
      urls = await api.crawlUrls(selected.id, { status, page })
    } catch (err) {
      urlError = errorMessage(err)
    }
  }
  const active = crawls.some((c) => ['queued', 'running'].includes(c.state))
  const base = `/websites/${projectId}/crawler`

  return (
    <>
      <Card title="Start a crawl" actions={<AutoRefresh active={active} />}>
        {website.verification.verified ? (
          <ActionForm action={startCrawlAction.bind(null, projectId)} submitLabel="Start crawl" pendingLabel="Queuing…" className="row">
            <Select
              label="Kind"
              name="kind"
              defaultValue="incremental"
              options={[
                ['incremental', 'Incremental: skip pages unchanged since the last crawl'],
                ['full', 'Full: fetch every page again'],
              ]}
            />
          </ActionForm>
        ) : (
          <p className="alert" style={{ margin: 0 }}>
            Crawling waits until the domain is verified (still to prove: {website.verification.missing.join(', ')}). <Link href={`/websites/${projectId}/verification`}>Verify the domain →</Link>
          </p>
        )}
      </Card>

      {selected ? (
        <Card
          title={`Crawl #${selected.id}`}
          actions={
            <div className="actions">
              {(['queued', 'running'] as const).includes(selected.state as 'queued') ? (
                <form action={crawlControlAction.bind(null, projectId, selected.id, 'pause')} className="inline-form">
                  <SubmitButton className="secondary small">Pause</SubmitButton>
                </form>
              ) : null}
              {selected.state === 'paused' ? (
                <form action={crawlControlAction.bind(null, projectId, selected.id, 'resume')} className="inline-form">
                  <SubmitButton className="small">Resume</SubmitButton>
                </form>
              ) : null}
              {['queued', 'running', 'paused'].includes(selected.state) ? (
                <form action={crawlControlAction.bind(null, projectId, selected.id, 'cancel')} className="inline-form">
                  <SubmitButton className="secondary small" confirm="Cancel this crawl? Pages not yet fetched are skipped; indexed content is kept.">
                    Cancel
                  </SubmitButton>
                </form>
              ) : null}
              {['completed', 'failed'].includes(selected.state) && selected.failed > 0 ? (
                <form action={crawlControlAction.bind(null, projectId, selected.id, 'retry-failed')} className="inline-form">
                  <SubmitButton className="small">Retry {selected.failed} failed</SubmitButton>
                </form>
              ) : null}
            </div>
          }
        >
          <p className="row">
            <Badge value={selected.state} />
            <span className="muted small-text">
              {selected.kind} · started <DateTime value={selected.startedAt ?? selected.createdAt} /> · finished <DateTime value={selected.finishedAt} /> · robots.txt{' '}
              {selected.robotsStatus ?? '—'}
            </span>
          </p>
          <ProgressBar done={selected.processed} total={selected.total} label="Crawl progress" />
          <p className="small-text muted">
            {selected.total} discovered · {selected.processed} processed · {selected.unchanged} unchanged · {selected.skipped} skipped · {selected.failed} failed
            {selected.rendered ? ` · ${selected.rendered} rendered with JavaScript` : ''}
            {selected.frontierTruncated ? ` · stopped discovering at the ${selected.maxPages}-page limit` : ''}
          </p>
          {selected.error ? <p className="alert">{selected.error}</p> : null}

          <form className="filters" style={{ marginTop: 12 }}>
            <input type="hidden" name="crawl" value={selected.id} />
            <div className="field">
              <label htmlFor="status">URL status</label>
              <select id="status" name="status" defaultValue={status ?? ''}>
                <option value="">All</option>
                {URL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="secondary">
              Show
            </button>
          </form>
          {urlError ? <ErrorBox message={urlError} /> : null}
          {urls && urls.items.length === 0 ? <EmptyState title="No URLs with this status." /> : null}
          {urls && urls.items.length > 0 ? (
            <>
              <Table caption="Crawl URLs">
                <thead>
                  <tr>
                    <th>URL</th>
                    <th>Status</th>
                    <th>HTTP</th>
                    <th>Depth</th>
                    <th>Found via</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {urls.items.map((u) => (
                    <tr key={u.id}>
                      <td className="wrap">{u.url}</td>
                      <td>
                        <Badge value={u.status} />
                        {u.rendered ? <span className="muted small-text"> · rendered</span> : null}
                      </td>
                      <td>{u.httpStatus ?? '—'}</td>
                      <td>{u.depth}</td>
                      <td>{u.discoveredFrom}</td>
                      <td className="wrap small-text">{u.error ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <Pagination basePath={base} params={{ crawl: selected.id, status }} page={urls.page} pageSize={urls.pageSize} total={urls.total} />
            </>
          ) : null}
        </Card>
      ) : (
        <EmptyState title="No crawls yet.">Start one above.</EmptyState>
      )}

      {crawls.length > 1 ? (
        <Card title="History">
          <Table caption="Crawl history">
            <thead>
              <tr>
                <th>Crawl</th>
                <th>State</th>
                <th>Kind</th>
                <th>Processed</th>
                <th>Failed</th>
                <th>Started</th>
              </tr>
            </thead>
            <tbody>
              {crawls.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`${base}?crawl=${c.id}`}>#{c.id}</Link>
                  </td>
                  <td>
                    <Badge value={c.state} />
                  </td>
                  <td>{c.kind}</td>
                  <td>
                    {c.processed}/{c.total}
                  </td>
                  <td>{c.failed}</td>
                  <td>
                    <DateTime value={c.startedAt ?? c.createdAt} />
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      ) : null}
      <Card title="Schedule and crawl rules">
        <p className="muted small-text" style={{ marginTop: 0 }}>
          <NextRun s={rules.schedule} />
        </p>
        <ActionForm action={saveCrawlRulesAction.bind(null, projectId)} submitLabel="Save crawl rules" pendingLabel="Saving…">
          <div className="form-grid">
            <Select
              label="Recrawl"
              name="schedule"
              defaultValue={preset}
              options={[...PRESETS.map(([v, t]): [string, string] => [v, Number(v) > 0 && Number(v) < rules.schedule.minRecrawlHours ? `${t} (below the plan's minimum)` : t]), ['custom', 'Custom']]}
              help={`Incremental crawls; the client's plan allows at most one every ${rules.schedule.minRecrawlHours} h.`}
            />
            <Field label="Custom interval (hours)" name="customHours" type="number" min={0} max={8760} defaultValue={preset === 'custom' ? hours : ''} help="Used when Recrawl is Custom; 0 = off." />
          </div>
          <TextArea
            label="Extra sitemaps"
            name="sitemapUrls"
            defaultValue={rules.sitemapUrls.join('\n')}
            rows={3}
            code
            help="One URL per line (at most 10), on this website. Read with robots.txt sitemaps and /sitemap.xml at the start of every crawl."
          />
          <TextArea
            label="Allowed subdomains"
            name="allowedSubdomains"
            defaultValue={rules.allowedSubdomains.join('\n')}
            rows={3}
            code
            help={`One host per line (at most 20), e.g. docs.${website.websiteHost.replace(/^www\./, '')}. Each needs its own proof of ownership unless a DNS record on the parent domain covers it.`}
          />
        </ActionForm>
      </Card>

      <Card title="Page-update webhook">
        <p className="muted" style={{ marginTop: 0 }}>
          The website can report pages that were created, updated or deleted, so they are refreshed within minutes instead of at the next crawl. Requests are signed with the secret
          below (see docs/integration/site-webhooks.md); only URLs are sent, and every page is fetched from the site itself.
        </p>
        <dl className="kv">
          <dt>Webhook URL path</dt>
          <dd>
            <code className="wrap">{webhook.webhookPath}</code> <CopyButton value={webhook.webhookPath} /> <span className="muted small-text">(on the backend&apos;s public address)</span>
          </dd>
          <dt>Secret</dt>
          <dd>{webhook.hasSecret ? 'set (stored encrypted, never shown again)' : 'not created yet: the webhook refuses every request'}</dd>
          <dt>Waiting</dt>
          <dd>
            {webhook.queued} page(s) queued for a refresh (at most {webhook.limits.queuedUrls}; up to {webhook.limits.eventsPerRequest} per request)
          </dd>
        </dl>
        <ActionForm
          action={rotateSiteWebhookAction.bind(null, projectId)}
          submitLabel={webhook.hasSecret ? 'Rotate webhook secret' : 'Create webhook secret'}
          pendingLabel="Creating…"
          confirm={webhook.hasSecret ? 'Rotate the webhook secret? The old one stops working immediately.' : undefined}
        />
      </Card>

      <Card title="Exclusion rules">
        <p className="muted" style={{ marginTop: 0 }}>
          Pages that are never crawled or indexed: one rule per line, either an exact page URL or a path starting with <code>/</code> (e.g. <code>/careers/</code>). Saving removes
          matching pages from search at once. Removing a rule brings its pages back on the next crawl.
        </p>
        <ActionForm action={saveExclusionsAction.bind(null, projectId)} submitLabel="Save rules" pendingLabel="Saving…">
          <TextArea label="Rules" name="patterns" defaultValue={(website.indexingConfig.excludePatterns ?? []).join('\n')} rows={5} code />
        </ActionForm>
      </Card>
    </>
  )
}
