'use client'

import { useActionState } from 'react'

import { submitKeepingValues } from '@/components/client'

import { login, type LoginState } from '../actions'

const initial: LoginState = { error: null }

/** Also the client dashboard's sign-in form, with its own action (ADR-066). */
export function LoginForm({ action: signIn = login }: { action?: (prev: LoginState, form: FormData) => Promise<LoginState> }) {
  const [state, action, pending] = useActionState(signIn, initial)
  return (
    <form action={action} onSubmit={submitKeepingValues(action)} noValidate>
      {state.error ? (
        <p className="alert" role="alert">
          {state.error}
        </p>
      ) : null}
      <div className="field">
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="username" required />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      <button type="submit" disabled={pending} style={{ width: '100%' }}>
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  )
}
