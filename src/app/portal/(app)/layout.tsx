import { PortalNav } from '@/components/client'
import { requireClientUser } from '@/lib/portal/auth'

import { portalLogout } from '../actions'

/** Every client dashboard page: the signed-in client user, checked against the backend on each request. */
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const me = await requireClientUser()
  return (
    <>
      <header className="topbar">
        <div className="row">
          <strong>{me.client.name}</strong>
          <PortalNav />
        </div>
        <div className="who">
          <span>{me.user.email}</span>
          <form action={portalLogout}>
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
