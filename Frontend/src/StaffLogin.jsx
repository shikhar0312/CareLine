import { createClient } from '@supabase/supabase-js'
import { useCallback, useEffect, useState } from 'react'
import StaffDashboard from './StaffDashboard'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '')
const supabase = /^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(supabaseUrl ?? '') &&
  /^sb_publishable_[\w-]+$/.test(publishableKey ?? '')
  ? createClient(supabaseUrl, publishableKey, { auth: { flowType: 'pkce' } })
  : null

const accessMessages = {
  checking: 'Checking staff access…',
  approved: 'Staff access approved.',
  denied: 'This Google account does not have staff access.',
  expired: 'Your session expired. Sign out and sign in again.',
  unavailable: 'The staff access check is temporarily unavailable.',
}

function StaffSession() {
  const [session, setSession] = useState(undefined)
  const [check, setCheck] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(() => {
    const query = new URLSearchParams(window.location.search)
    const fragment = new URLSearchParams(window.location.hash.slice(1))
    return query.has('error') || fragment.has('error') ? 'Google sign-in could not be completed.' : ''
  })

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession)
    })
    return () => subscription.unsubscribe()
  }, [])

  const token = session?.access_token
  const access = check?.token === token && check?.attempt === attempt ? check.status : 'checking'

  const recordAccess = useCallback(status => {
    setCheck({ token, attempt, status })
  }, [token, attempt])

  useEffect(() => {
    if (access === 'approved') window.history.replaceState(null, '', '/staff/dashboard')
    else if (session === null || (session && access !== 'checking')) {
      window.history.replaceState(null, '', '/staff')
    }
  }, [access, session])

  useEffect(() => {
    if (!token) return

    const controller = new AbortController()
    async function checkAccess() {
      try {
        const response = await fetch(`${apiBaseUrl}/staff/access`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
          redirect: 'error',
          cache: 'no-store',
        })
        if (!controller.signal.aborted) {
          const result = response.ok ? await response.json() : null
          if (controller.signal.aborted) return
          if (result?.status === 'ok') recordAccess('approved')
          else if (response.status === 401) recordAccess('expired')
          else if (response.status === 403) recordAccess('denied')
          else recordAccess('unavailable')
        }
      } catch {
        if (!controller.signal.aborted) recordAccess('unavailable')
      }
    }
    checkAccess()
    return () => controller.abort()
  }, [token, recordAccess])

  async function signIn() {
    setBusy(true)
    setError('')
    try {
      const { error: signInError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: new URL('/staff', window.location.origin).href,
          queryParams: { prompt: 'select_account' },
        },
      })
      if (!signInError) return
    } catch {
      // Display the same message for provider errors and network failures.
    }
    setError('Google sign-in could not be started. Try again.')
    setBusy(false)
  }

  async function signOut() {
    setBusy(true)
    setError('')
    try {
      const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
      if (signOutError) setError('Sign-out failed. Try again.')
    } catch {
      setError('Sign-out failed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <h1>{access === 'approved' ? 'Staff dashboard' : 'Staff sign-in'}</h1>
      <div role="status">
        {session === undefined && <p>Loading staff sign-in…</p>}
        {session && access !== 'approved' && <p>{accessMessages[access]}</p>}
        {error && <p>{error}</p>}
      </div>
      <div className="staff-actions">
        {session === null && <button disabled={busy} onClick={signIn}>Sign in with Google</button>}
        {session && (
          <>
            <button className="secondary" disabled={busy || access === 'checking'} onClick={() => setAttempt(attempt + 1)}>
              Check access again
            </button>
            <button disabled={busy} onClick={signOut}>Log out</button>
          </>
        )}
      </div>
      {session && access === 'approved' && !busy && (
        <StaffDashboard token={token} apiBaseUrl={apiBaseUrl} onAccessLost={recordAccess} />
      )}
    </>
  )
}

export default function StaffLogin() {
  return (
    <main id="main" className="page staff-page">
      {supabase && apiBaseUrl ? <StaffSession /> : <><h1>Staff sign-in</h1><p>Staff sign-in is currently unavailable.</p></>}
    </main>
  )
}
