import { useEffect, useState, useSyncExternalStore } from 'react'
import { Outlet } from 'react-router'
import { isSyncConfigured } from '../sync/config'
import { loadGis } from '../sync/google'
import { continueOffline, signIn } from '../sync/sync-engine'
import { useSyncStatus } from '../sync/use-sync'

const buttonClass =
  'min-h-[48px] w-full rounded-xl px-4 text-base font-medium transition active:scale-[0.98] disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink'

/** Shows the login screen at any URL until this page load has signed in. */
export function RequireLogin() {
  const { unlocked } = useSyncStatus()
  // Without a client ID there is nothing to log in to.
  if (unlocked || !isSyncConfigured()) return <Outlet />
  return <LoginScreen />
}

function subscribeOnline(listener: () => void): () => void {
  window.addEventListener('online', listener)
  window.addEventListener('offline', listener)
  return () => {
    window.removeEventListener('online', listener)
    window.removeEventListener('offline', listener)
  }
}

function LoginScreen() {
  const { phase } = useSyncStatus()
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [scriptFailed, setScriptFailed] = useState(false)

  // Loaded ahead of the tap so the popup can open inside it.
  useEffect(() => {
    loadGis().then(
      () => setScriptFailed(false),
      () => setScriptFailed(true),
    )
  }, [online])

  async function handleSignIn() {
    setBusy(true)
    setError(null)
    const failure = await signIn()
    setError(failure)
    setBusy(false)
    if (failure) {
      loadGis().then(
        () => setScriptFailed(false),
        () => setScriptFailed(true),
      )
    }
  }

  const busyLabel = phase === 'syncing' ? 'Loading your data…' : 'Signing in…'

  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas p-4 md:p-8">
      <div className="w-full max-w-[480px] space-y-8 rounded-[20px] bg-tile p-6">
        <div className="space-y-3">
          <div aria-hidden="true" className="h-1 w-12 bg-pink" />
          <h1 className="text-[56px] leading-none font-bold tracking-[-0.03em] text-fg">B.U.M.s</h1>
          <p className="text-base text-fg/60">Sign in to open your budget.</p>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            className={`${buttonClass} bg-pink text-canvas hover:bg-pink/90`}
            disabled={busy}
            aria-busy={busy}
            onClick={() => void handleSignIn()}
          >
            {busy ? busyLabel : 'Sign in with Google'}
          </button>
          {!online || scriptFailed ? (
            <button
              type="button"
              className={`${buttonClass} bg-raised text-fg hover:bg-raised/80`}
              disabled={busy}
              onClick={continueOffline}
            >
              Continue offline
            </button>
          ) : null}
          {error ? (
            <p role="alert" className="flex items-start gap-2 text-sm text-fg">
              <span aria-hidden="true" className="mt-1 h-2 w-2 shrink-0 rounded-full bg-bad" />
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </main>
  )
}
