import Link from 'next/link'

import { CopyButton } from '@/components/client'
import { ActionForm, Checkbox, Field, Select, TextArea } from '@/components/forms'
import { Card, ErrorBox } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'

import { saveWidgetAction } from '../../../actions'

function Snippet({ label, code }: { label: string; code: string }) {
  return (
    <div className="snippet">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <strong className="small-text">{label}</strong>
        <CopyButton value={code} />
      </div>
      <pre>{code}</pre>
    </div>
  )
}

const tokenRoute = (base: string, origin: string) => `// app/api/ai-search-token/route.ts (Next.js): your backend trades the secret key for a short-lived token.
// AI_SEARCH_SECRET_KEY stays on your server (environment), never in the page.
export async function POST() {
  // Check your own session here if only signed-in visitors may search.
  const res = await fetch('${base}/api/v1/auth/token', {
    method: 'POST',
    headers: { authorization: \`Bearer \${process.env.AI_SEARCH_SECRET_KEY}\`, 'content-type': 'application/json' },
    // origin: the token then works only from your site's pages (it must be one of the allowed origins).
    body: JSON.stringify({ ttlSeconds: 600, origin: '${origin}' }),
    cache: 'no-store',
  })
  return new Response(await res.text(), { status: res.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
}`

export default async function IntegrationPage({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId: projectId } = await params
  let data
  try {
    const [website, widget, keys] = await Promise.all([api.getWebsite(projectId), api.widget(projectId), api.credentials(projectId)])
    data = { website, widget, keys }
  } catch (err) {
    return <ErrorBox message={errorMessage(err)} />
  }
  const { website, widget, keys } = data
  const w = widget.widget
  const base = widget.embed?.baseUrl ?? 'https://YOUR-PLATFORM-ADDRESS'
  const script = (attrs: string) => (widget.embed ? `<script src="${base}${widget.embed.aliasPath}" ${attrs} async></script>` : '')
  const pinned = (attrs: string) =>
    widget.embed ? `<script src="${base}${widget.embed.path}" integrity="${widget.embed.integrity}" crossorigin="anonymous" ${attrs} async></script>` : ''
  const hasPublishable = keys.some((k) => k.kind === 'publishable' && k.status === 'active')
  const inline = w.position === 'inline' ? ' data-mode="inline" data-target="#ai-search"' : ''

  return (
    <>
      <Card title="Before embedding">
        <ul className="checklist">
          <li>
            {website.allowedOrigins.length ? '✓' : '✗'} Allowed origins (the site&apos;s exact <code>https://host</code>):{' '}
            {website.allowedOrigins.length ? website.allowedOrigins.join(', ') : 'none yet'} — <Link href={`/websites/${projectId}/security`}>Keys &amp; origins</Link>
          </li>
          <li>
            {hasPublishable ? '✓' : '–'} A publishable key (<code>rag_pk_…</code>) for mode A, or the secret key on the site&apos;s server for mode B
          </li>
          <li>
            {website.clientStatus === 'active' && website.status === 'active' ? '✓' : '✗'} Website and client active (public search is off otherwise)
          </li>
          <li>
            The site&apos;s Content-Security-Policy, if it has one, must allow <code>{base}</code> in <code>script-src</code> and <code>connect-src</code>.
          </li>
        </ul>
        {!widget.embed ? <p className="alert">The widget hasn&apos;t been built on this server (backend/public/widget is missing). Run npm run build in sdk/.</p> : null}
        {!widget.embed?.baseUrl ? (
          <p className="muted small-text">PUBLIC_SERVER_URL isn&apos;t set on the backend, so the snippets show a placeholder address.</p>
        ) : null}
      </Card>

      <Card title="Embed: A. publishable site key (any site, no backend needed)">
        <p className="muted" style={{ marginTop: 0 }}>
          Paste before <code>&lt;/body&gt;</code>. Replace <code>rag_pk_…</code> with a publishable key from Keys &amp; origins; it works only from the allowed origins.
          {inline ? ' Inline mode renders into the element with id ai-search.' : ''}
        </p>
        <Snippet label="Always the newest 1.x (updates within 5 minutes)" code={script(`data-site-key="rag_pk_…"${inline}`)} />
        <Snippet label={`Pinned to ${widget.embed?.version ?? '—'} with an SRI hash (never changes)`} code={pinned(`data-site-key="rag_pk_…"${inline}`)} />
      </Card>

      <Card title="Embed: B. short-lived tokens from the site's backend">
        <p className="muted" style={{ marginTop: 0 }}>
          For sites that want to decide who may search (signed-in users only, per-visitor limits). The widget POSTs to the site&apos;s own token route, which uses the secret key
          server-side; tokens last 10 minutes and are renewed automatically. See docs/integration/widget.md for other stacks.
        </p>
        <Snippet label="Page" code={script(`data-token-url="/api/ai-search-token"${inline}`)} />
        <Snippet label="Token route (Next.js)" code={tokenRoute(base, website.allowedOrigins[0] ?? new URL(website.websiteUrl).origin)} />
      </Card>

      <Card title="Widget settings">
        <ActionForm action={saveWidgetAction.bind(null, projectId)} submitLabel="Save widget settings" pendingLabel="Saving…">
          <div className="form-grid">
            <Field label="Assistant name" name="assistantName" defaultValue={w.assistantName} required />
            <Field label="Input placeholder" name="placeholder" defaultValue={w.placeholder} />
            <Field label="Language" name="language" defaultValue={w.language} help="en, fr, de or es labels; other tags use English labels" />
            <Field label="Colour" name="primaryColor" type="color" defaultValue={w.primaryColor} />
            <Field label="Logo URL (https, optional)" name="logoUrl" type="url" defaultValue={w.logoUrl ?? ''} />
            <Select
              label="Theme"
              name="theme"
              defaultValue={w.theme}
              options={[
                ['auto', 'Follow the visitor (light or dark)'],
                ['light', 'Light'],
                ['dark', 'Dark'],
              ]}
            />
            <Select
              label="Position"
              name="position"
              defaultValue={w.position}
              options={[
                ['bottom-right', 'Button, bottom right'],
                ['bottom-left', 'Button, bottom left'],
                ['inline', 'Inline, in an element of the page'],
              ]}
            />
          </div>
          <TextArea label="Welcome message" name="welcomeMessage" defaultValue={w.welcomeMessage} rows={2} />
          <TextArea label="Suggested questions (one per line, at most 6)" name="suggestedQuestions" defaultValue={w.suggestedQuestions.join('\n')} rows={4} />
          <Checkbox label="Show sources under each answer" name="showSources" defaultChecked={w.showSources} />
          <Checkbox label="Ask visitors whether the answer helped (thumbs up/down)" name="feedback" defaultChecked={w.feedback} />
          <Checkbox label='Show "Powered by Sitewise"' name="poweredBy" defaultChecked={w.poweredBy} />
        </ActionForm>
      </Card>

      <Card title="API for the site's own code">
        <dl className="kv">
          <dt>Search</dt>
          <dd>
            <code>POST {base}/api/v1/search</code> with <code>{'{ "query": "…", "stream": true }'}</code> for server-sent events
          </dd>
          <dt>Token</dt>
          <dd>
            <code>POST {base}/api/v1/auth/token</code> (secret key, server only)
          </dd>
          <dt>Feedback</dt>
          <dd>
            <code>POST {base}/api/v1/feedback</code>
          </dd>
          <dt>Usage</dt>
          <dd>
            <code>GET {base}/api/v1/usage</code> (secret key)
          </dd>
          <dt>SDK</dt>
          <dd>
            {widget.embed ? (
              <>
                <code>
                  {base}/widget/{widget.embed.version}/sdk/browser.js
                </code>{' '}
                and <code>server.js</code> (with <code>.d.ts</code> types) — see docs/integration/rest-api.md
              </>
            ) : (
              '—'
            )}
          </dd>
        </dl>
      </Card>
    </>
  )
}
