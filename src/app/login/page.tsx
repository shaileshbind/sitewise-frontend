import type { Metadata } from 'next'

import { LoginForm } from './LoginForm'

export const metadata: Metadata = { title: 'Sign in' }

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { expired } = await searchParams
  return (
    <main className="auth">
      <div className="card">
        <h1 style={{ marginTop: 0, fontSize: 22 }}>RAG Platform</h1>
        <p className="muted">Sign in with your platform administrator account.</p>
        {expired ? (
          <p className="notice" role="status">
            Your session ended. Sign in again.
          </p>
        ) : null}
        <LoginForm />
      </div>
    </main>
  )
}
