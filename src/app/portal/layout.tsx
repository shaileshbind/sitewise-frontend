import type { Metadata } from 'next'

/** The client dashboard (ADR-066): its own titles; robots stay off as for the whole app. */
export const metadata: Metadata = {
  title: { default: 'Dashboard', template: '%s · Sitewise' },
  description: 'Your websites, pages, analytics and integration',
}

export default function PortalRootLayout({ children }: { children: React.ReactNode }) {
  return children
}
