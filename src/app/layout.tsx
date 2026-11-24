import type { Metadata } from 'next'

import './globals.css'

export const metadata: Metadata = {
  title: { default: 'RAG Platform', template: '%s · RAG Platform' },
  description: 'Administration for the multi-client RAG search platform',
  robots: { index: false, follow: false },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
