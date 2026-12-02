'use client'

import { useActionState, useEffect, useState } from 'react'

import { submitKeepingValues } from '@/components/client'
import type { LinkInfo } from '@/lib/portal/schemas'

import { acceptLinkAction, describeLinkAction, type LinkFormState } from '../actions'

const initial: LinkFormState = {}

/**
 * Reads the link's token from the URL fragment (browsers never send it to a server), removes it from the address
 * bar and history, asks the server what the link is for, then lets the person choose a password.
 */
export function LinkForm() {
  const [info, setInfo] = useState<{ token: string; link?: LinkInfo; error?: string } | null>(null)
  const [state, action, pending] = useActionState(acceptLinkAction, initial)

  useEffect(() => {
    const token = window.location.hash.slice(1)
    if (token) window.history.replaceState(null, '', window.location.pathname)
    describeLinkAction(token).then(
      (r) => setInfo({ token, ...r }),
      () => setInfo({ token, error: 'The platform is not reachable right now. Try again shortly.' }),
    )
  }, [])

  if (!info) return <p className="muted">Checking your link…</p>
  if (!info.link) {
    return (
      <p className="alert" role="alert">
        {info.error}
      </p>
    )
  }
  const { link, token } = info
  const invite = link.kind === 'invite'
  return (
    <form action={action} onSubmit={submitKeepingValues(action)} noValidate>
      <p>
        {invite ? (
          <>
            You&apos;re invited to the <strong>{link.clientName}</strong> dashboard as <strong>{link.email}</strong>. Choose a password to finish.
          </>
        ) : (
          <>
            Choose a new password for <strong>{link.email}</strong> ({link.clientName}). Every other session of this login ends.
          </>
        )}
      </p>
      {state.error ? (
        <p className="alert" role="alert">
          {state.error}
        </p>
      ) : null}
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="email" value={link.email} autoComplete="username" />
      {invite ? (
        <div className="field">
          <label htmlFor="name">Your name</label>
          <input id="name" name="name" defaultValue={link.name ?? ''} autoComplete="name" maxLength={200} />
        </div>
      ) : null}
      <div className="field">
        <label htmlFor="password">New password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={12} required aria-describedby="password-help" />
        <span id="password-help" className="help">
          At least 12 characters. A few unrelated words make a good one.
        </span>
      </div>
      <div className="field">
        <label htmlFor="confirm">Repeat the password</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </div>
      <button type="submit" disabled={pending} style={{ width: '100%' }}>
        {pending ? 'Saving…' : invite ? 'Set password and sign in' : 'Change password and sign in'}
      </button>
    </form>
  )
}
