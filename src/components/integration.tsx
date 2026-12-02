import Link from 'next/link'

import type { ActionState } from '@/app/(dashboard)/actions'
import { CopyButton, SubmitButton } from '@/components/client'
import { ActionForm, Checkbox, Field, Select, TextArea } from '@/components/forms'
import { Badge, Card, DateTime, EmptyState, Table } from '@/components/ui'
import type { Credential, WidgetSettings } from '@/lib/schemas'

/**
 * Keys, origins, embed snippets and widget settings, shared by the admin dashboard and the client dashboard
 * (ADR-066). Each page passes its own server actions, already bound to the website.
 */

type FormAction = (prev: ActionState, fd: FormData) => Promise<ActionState>
type KeyRow = Credential & { createdByTeam?: boolean }
export type Embed = { version: string; path: string; aliasPath: string; integrity: string; baseUrl: string | null } | null

const keyName = (c: Pick<Credential, 'kind' | 'lookupPrefix'>) => `rag_${c.kind === 'secret' ? 'sk' : 'pk'}_${c.lookupPrefix}_…`

export function KeysCard({ keys, revoke, showCreator }: { keys: KeyRow[]; revoke: (credentialId: string) => Promise<void>; showCreator?: boolean }) {
  const live = keys.filter((c) => c.status === 'active' || c.status === 'expiring')
  return (
    <Card title="API keys">
      <p className="muted" style={{ marginTop: 0 }}>
        Secret keys are for the website owner&apos;s own server. Publishable keys can only search, and only from the allowed origins below. Keys are shown once and stored only as a hash.
      </p>
      {keys.length === 0 ? (
        <EmptyState title="No keys." />
      ) : (
        <Table caption="API keys">
          <thead>
            <tr>
              <th>Key</th>
              <th>Kind</th>
              <th>Status</th>
              <th>Label</th>
              {showCreator ? <th>Created by</th> : null}
              <th>Last used</th>
              <th>Expires</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {keys.map((c) => (
              <tr key={c.id}>
                <td>
                  <code>{keyName(c)}</code>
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
                {showCreator ? <td className="small-text">{c.createdByTeam ? 'Your team' : 'Platform'}</td> : null}
                <td>
                  <DateTime value={c.lastUsedAt} />
                </td>
                <td>
                  <DateTime value={c.expiresAt} />
                </td>
                <td>
                  {c.status === 'active' ? (
                    <form action={revoke.bind(null, c.id)}>
                      <SubmitButton className="secondary small" confirm="Revoke this key? Requests using it are refused immediately.">
                        Revoke
                      </SubmitButton>
                    </form>
                  ) : c.status === 'expiring' ? (
                    <form action={revoke.bind(null, c.id)}>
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
  )
}

/** Outside the key table on purpose: the table refreshes after a rotation, and this form must stay to show the new key. */
export function RotateKeyCard({ keys, action }: { keys: KeyRow[]; action: FormAction }) {
  const active = keys.filter((c) => c.status === 'active')
  if (!active.length) return null
  return (
    <Card title="Rotate a key">
      <ActionForm action={action} submitLabel="Rotate key" pendingLabel="Rotating…">
        <div className="form-grid">
          <Select label="Key" name="credentialId" options={active.map((c) => [c.id, `${keyName(c)} (${c.kind}${c.label ? `, ${c.label}` : ''})`])} />
          <Field label="Old key keeps working for (hours)" name="overlapHours" type="number" defaultValue={24} min={0} max={168} help="0 = revoke the old key immediately" />
        </div>
      </ActionForm>
    </Card>
  )
}

export function CreateKeyCard({ action }: { action: FormAction }) {
  return (
    <Card title="Create a key">
      <ActionForm action={action} submitLabel="Create key" pendingLabel="Creating…">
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
  )
}

export function OriginsCard({ origins, action }: { origins: string[]; action: FormAction }) {
  return (
    <Card title="Allowed origins">
      <p className="muted" style={{ marginTop: 0 }}>
        Browser origins that may use this website&apos;s publishable keys, one per line, exactly as <code>https://www.example.com</code>. No wildcards, no paths.
      </p>
      <ActionForm action={action} submitLabel="Save origins" pendingLabel="Saving…">
        <TextArea label="Origins" name="origins" defaultValue={origins.join('\n')} rows={4} code />
      </ActionForm>
    </Card>
  )
}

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

/** The checklist and embed snippets for both widget modes. */
export function EmbedGuide({
  embed,
  widget,
  allowedOrigins,
  websiteUrl,
  live,
  hasPublishable,
  keysHref,
  showBuildHints = true,
}: {
  embed: Embed
  widget: WidgetSettings
  allowedOrigins: string[]
  websiteUrl: string
  /** The website and its client are active, so public search is on. */
  live: boolean
  hasPublishable: boolean
  keysHref: string
  /** Server set-up hints that only administrators can act on. */
  showBuildHints?: boolean
}) {
  const base = embed?.baseUrl ?? 'https://YOUR-PLATFORM-ADDRESS'
  const script = (attrs: string) => (embed ? `<script src="${base}${embed.aliasPath}" ${attrs} async></script>` : '')
  const pinned = (attrs: string) => (embed ? `<script src="${base}${embed.path}" integrity="${embed.integrity}" crossorigin="anonymous" ${attrs} async></script>` : '')
  const inline = widget.position === 'inline' ? ' data-mode="inline" data-target="#ai-search"' : ''
  return (
    <>
      <Card title="Before embedding">
        <ul className="checklist">
          <li>
            {allowedOrigins.length ? '✓' : '✗'} Allowed origins (the site&apos;s exact <code>https://host</code>): {allowedOrigins.length ? allowedOrigins.join(', ') : 'none yet'} —{' '}
            <Link href={keysHref}>Keys &amp; origins</Link>
          </li>
          <li>
            {hasPublishable ? '✓' : '–'} A publishable key (<code>rag_pk_…</code>) for mode A, or the secret key on the site&apos;s server for mode B
          </li>
          <li>{live ? '✓' : '✗'} Website and client active (public search is off otherwise)</li>
          <li>
            The site&apos;s Content-Security-Policy, if it has one, must allow <code>{base}</code> in <code>script-src</code> and <code>connect-src</code>.
          </li>
        </ul>
        {!embed ? (
          <p className="alert">
            {showBuildHints ? "The widget hasn't been built on this server (backend/public/widget is missing). Run npm run build in sdk/." : 'The widget is not available yet. Ask your platform administrator.'}
          </p>
        ) : null}
        {showBuildHints && !embed?.baseUrl ? <p className="muted small-text">PUBLIC_SERVER_URL isn&apos;t set on the backend, so the snippets show a placeholder address.</p> : null}
      </Card>

      <Card title="Embed: A. publishable site key (any site, no backend needed)">
        <p className="muted" style={{ marginTop: 0 }}>
          Paste before <code>&lt;/body&gt;</code>. Replace <code>rag_pk_…</code> with a publishable key from Keys &amp; origins; it works only from the allowed origins.
          {inline ? ' Inline mode renders into the element with id ai-search.' : ''}
        </p>
        <Snippet label="Always the newest 1.x (updates within 5 minutes)" code={script(`data-site-key="rag_pk_…"${inline}`)} />
        <Snippet label={`Pinned to ${embed?.version ?? '—'} with an SRI hash (never changes)`} code={pinned(`data-site-key="rag_pk_…"${inline}`)} />
      </Card>

      <Card title="Embed: B. short-lived tokens from the site's backend">
        <p className="muted" style={{ marginTop: 0 }}>
          For sites that want to decide who may search (signed-in users only, per-visitor limits). The widget POSTs to the site&apos;s own token route, which uses the secret key server-side;
          tokens last 10 minutes and are renewed automatically. See docs/integration/widget.md for other stacks.
        </p>
        <Snippet label="Page" code={script(`data-token-url="/api/ai-search-token"${inline}`)} />
        <Snippet label="Token route (Next.js)" code={tokenRoute(base, allowedOrigins[0] ?? new URL(websiteUrl).origin)} />
      </Card>
    </>
  )
}

export function WidgetSettingsCard({ widget: w, action }: { widget: WidgetSettings; action: FormAction }) {
  return (
    <Card title="Widget settings">
      <ActionForm action={action} submitLabel="Save widget settings" pendingLabel="Saving…">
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
  )
}

export function ApiCard({ embed }: { embed: Embed }) {
  const base = embed?.baseUrl ?? 'https://YOUR-PLATFORM-ADDRESS'
  return (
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
          {embed ? (
            <>
              <code>
                {base}/widget/{embed.version}/sdk/browser.js
              </code>{' '}
              and <code>server.js</code> (with <code>.d.ts</code> types) — see docs/integration/rest-api.md
            </>
          ) : (
            '—'
          )}
        </dd>
      </dl>
    </Card>
  )
}
