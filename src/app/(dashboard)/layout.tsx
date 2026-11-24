import { requireAdmin } from '@/lib/auth'

import { logout } from '../actions'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin()
  return (
    <>
      <header className="topbar">
        <strong>RAG Platform</strong>
        <div className="who">
          <span>{admin.email}</span>
          <form action={logout}>
            <button type="submit" className="secondary">
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main className="page">{children}</main>
    </>
  )
}
