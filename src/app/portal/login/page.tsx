import type { Metadata } from 'next'

import { LoginForm } from '@/app/login/LoginForm'

import { portalLogin } from '../actions'

export const metadata: Metadata = { title: 'Sign in' }

export default async function PortalLoginPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { expired } = await searchParams
  return (
    <main className="auth">
      <div className="card">
        <h1 style={{ marginTop: 0, fontSize: 22 }}>Sitewise</h1>
        <p className="muted">Sign in to your organisation&apos;s dashboard.</p>
        {expired ? (
          <p className="notice" role="status">
            Your session ended. Sign in again.
          </p>
        ) : null}
        <LoginForm action={portalLogin} />
        <p className="muted small-text">Forgot your password? Ask an owner of your team, or your platform administrator, for a reset link.</p>
      </div>
    </main>
  )
}
