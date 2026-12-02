import type { Metadata } from 'next'

import { LinkForm } from './LinkForm'

export const metadata: Metadata = { title: 'Set your password' }

/** Invitation and password-reset links land here; the token is in the URL fragment, read by the form. */
export default function PortalLinkPage() {
  return (
    <main className="auth">
      <div className="card">
        <h1 style={{ marginTop: 0, fontSize: 22 }}>Sitewise</h1>
        <LinkForm />
      </div>
    </main>
  )
}
