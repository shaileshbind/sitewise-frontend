'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useFormStatus } from 'react-dom'

/** Small interactive pieces. Nothing here ever handles a token or the backend URL. */

export function SubmitButton({ children, pendingLabel, className, confirm }: { children: React.ReactNode; pendingLabel?: string; className?: string; confirm?: string }) {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      aria-busy={pending}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault()
      }}
    >
      {pending ? (pendingLabel ?? 'Working…') : children}
    </button>
  )
}

export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      className="secondary small"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          setCopied(true)
          setTimeout(() => setCopied(false), 2000)
        } catch {
          setCopied(false)
        }
      }}
    >
      {copied ? 'Copied' : label}
    </button>
  )
}

/** A secret shown exactly once: it lives only in this component's props, never in a URL or storage. */
export function SecretOnce({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <div className="secret" role="status">
      <p>
        <strong>{label}</strong> — copy it now. It is stored only as a hash and can&apos;t be shown again.
      </p>
      <div className="secret-row">
        <code className="secret-value">{value}</code>
        <CopyButton value={value} />
      </div>
      {children}
    </div>
  )
}

export function ClientTabs({ projectId }: { projectId: string }) {
  const pathname = usePathname()
  const base = `/clients/${projectId}`
  const tabs = [
    ['', 'Overview'],
    ['/crawler', 'Crawler'],
    ['/cms', 'CMS'],
    ['/documents', 'Documents'],
    ['/playground', 'Playground'],
    ['/security', 'Keys & origins'],
    ['/settings', 'Settings'],
  ] as const
  return (
    <nav className="tabs" aria-label="Client sections">
      {tabs.map(([path, label]) => {
        const href = `${base}${path}`
        const active = path === '' ? pathname === base : pathname.startsWith(href)
        return (
          <Link key={path} href={href} aria-current={active ? 'page' : undefined} className={active ? 'active' : undefined}>
            {label}
          </Link>
        )
      })}
    </nav>
  )
}

/** Re-renders the page every few seconds while something is in progress (e.g. a crawl), then stops. */
export function AutoRefresh({ active, everyMs = 3000 }: { active: boolean; everyMs?: number }) {
  const router = useRouter()
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => router.refresh(), everyMs)
    return () => clearInterval(t)
  }, [active, everyMs, router])
  return active ? (
    <span className="muted small-text" aria-live="polite">
      Updating every {Math.round(everyMs / 1000)} s…
    </span>
  ) : null
}

export function MainNav() {
  const pathname = usePathname()
  const links = [
    ['/', 'Overview'],
    ['/clients', 'Clients'],
    ['/audit', 'Audit log'],
  ] as const
  return (
    <nav className="mainnav" aria-label="Main">
      {links.map(([href, label]) => {
        const active = href === '/' ? pathname === '/' : pathname.startsWith(href)
        return (
          <Link key={href} href={href} aria-current={active ? 'page' : undefined}>
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
