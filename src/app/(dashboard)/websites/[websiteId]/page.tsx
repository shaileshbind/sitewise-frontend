import Link from 'next/link'

import { Badge, Card, DateTime, ErrorBox, Num, ProgressBar, Stat } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'

export default async function WebsiteOverviewPage({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId: projectId } = await params
  let data
  try {
    const [website, credentials, crawls, index, cms, usage] = await Promise.all([
      api.getWebsite(projectId),
      api.credentials(projectId),
      api.crawls(projectId),
      api.indexStatus(projectId),
      api.cms(projectId),
      api.usage(projectId),
    ])
    data = { website, credentials, crawls, index, cms, usage }
  } catch (err) {
    return <ErrorBox message={errorMessage(err)} />
  }
  const { website, credentials, crawls, index, cms, usage } = data
  const activeKeys = credentials.filter((c) => c.status === 'active' || c.status === 'expiring')
  const lastCrawl = crawls[0]
  const docs = index.documents
  const docTotal = Object.values(docs).reduce((s, n) => s + n, 0)
  const cmsDocs = cms ? Object.values(cms.documents).reduce((s, n) => s + n, 0) : 0
  const reqQuota = website.quotaMonthlyRequests

  return (
    <>
      <section className="stats" aria-label="Website summary">
        <Stat label="Documents" value={<Num value={docTotal} />} hint={`${docs.indexed ?? 0} indexed · ${docs.pending ?? 0} pending · ${docs.failed ?? 0} failed`} />
        <Stat label="Chunks" value={<Num value={index.chunks} />} hint={`embedding space ${index.activeEmbeddingSpace ?? '—'}${index.reembedTargetSpace ? ` → ${index.reembedTargetSpace} (re-embedding)` : ''}`} />
        <Stat label="Searches this month" value={<Num value={usage.quota.requests} />} hint={reqQuota ? `of ${reqQuota.toLocaleString('en')} allowed` : 'no monthly quota'} />
        <Stat label="Active API keys" value={activeKeys.length} hint={`${activeKeys.filter((k) => k.kind === 'secret').length} secret · ${activeKeys.filter((k) => k.kind === 'publishable').length} publishable`} />
      </section>

      <div className="grid">
        <Card title="Website crawl" actions={<Link href={`/websites/${projectId}/crawler`}>Crawler →</Link>}>
          {lastCrawl ? (
            <>
              <p className="row">
                <Badge value={lastCrawl.state} /> <span className="muted small-text">{lastCrawl.kind} crawl started <DateTime value={lastCrawl.startedAt ?? lastCrawl.createdAt} /></span>
              </p>
              <ProgressBar done={lastCrawl.processed} total={lastCrawl.total} label="Crawl progress" />
              {lastCrawl.error ? <p className="small-text">{lastCrawl.error}</p> : null}
            </>
          ) : (
            <p className="muted">No crawl yet.</p>
          )}
        </Card>

        <Card title="CMS content" actions={<Link href={`/websites/${projectId}/cms`}>CMS →</Link>}>
          {cms ? (
            <dl className="kv">
              <dt>CMS</dt>
              <dd>{cms.config.baseUrl}</dd>
              <dt>Published documents</dt>
              <dd>
                {cmsDocs} indexed or pending{cms.latestRun ? ` · last sync found ${cms.latestRun.publishedTotal} published` : ''}
              </dd>
              <dt>Last sync</dt>
              <dd>
                <DateTime value={cms.lastSyncedAt} />
              </dd>
            </dl>
          ) : (
            <p className="muted">No CMS connected. Website crawling only.</p>
          )}
        </Card>

        <Card title="Usage and quota" actions={<Link href={`/websites/${projectId}/settings`}>Quotas →</Link>}>
          {reqQuota ? <ProgressBar done={usage.quota.requests} total={reqQuota} label="Monthly search quota" /> : null}
          <dl className="kv" style={{ marginTop: 12 }}>
            <dt>Answered</dt>
            <dd>{usage.searches.answered ?? 0}</dd>
            <dt>No answer</dt>
            <dd>{usage.searches.no_answer ?? 0}</dd>
            <dt>Errors</dt>
            <dd>{usage.searches.error ?? 0}</dd>
            <dt>AI tokens</dt>
            <dd>
              <Num value={usage.usage.inputTokens + usage.usage.outputTokens} />
            </dd>
            <dt>Soft limit alert</dt>
            <dd>{usage.quota.softAlertedAt ? <DateTime value={usage.quota.softAlertedAt} /> : <span className="muted">not reached</span>}</dd>
          </dl>
        </Card>

        <Card title="Details">
          <dl className="kv">
            <dt>Contact</dt>
            <dd>{[website.contactName, website.contactEmail].filter(Boolean).join(' · ') || <span className="muted">—</span>}</dd>
            <dt>Subdomains</dt>
            <dd>{website.includeSubdomains ? 'included' : 'not included'}</dd>
            <dt>Allowed origins</dt>
            <dd>{website.allowedOrigins.length ? website.allowedOrigins.join(', ') : <span className="muted">none</span>}</dd>
            <dt>Answer model</dt>
            <dd>{website.aiConfig.chatModel ?? 'platform default'}</dd>
            <dt>Created</dt>
            <dd>
              <DateTime value={website.createdAt} />
            </dd>
          </dl>
        </Card>
      </div>
    </>
  )
}
