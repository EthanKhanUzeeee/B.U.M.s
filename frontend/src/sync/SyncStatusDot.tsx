import { Link } from 'react-router'
import { syncDotState, usePendingCount, useSyncStatus } from './use-sync'

/** Small sync indicator for the top-right of the app frame; tapping opens Settings. */
export function SyncStatusDot() {
  const { online, email, phase } = useSyncStatus()
  const pending = usePendingCount()
  const needsSignIn = email !== null && phase === 'needs-auth'
  const { label, dotClass } = syncDotState(online, pending, needsSignIn)

  return (
    <Link
      to="/settings"
      aria-label={label}
      title={label}
      className="flex h-10 min-w-[44px] items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      <span aria-hidden="true" className={`block h-2.5 w-2.5 rounded-full ${dotClass}`} />
    </Link>
  )
}
