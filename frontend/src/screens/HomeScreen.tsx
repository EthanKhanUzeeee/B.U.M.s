import { Link } from 'react-router'
import { ScreenHeader } from '../components/ScreenHeader'

export function HomeScreen() {
  return (
    <section className="space-y-6">
      <ScreenHeader label="Free to spend" title="Home" />
      <p className="text-base text-ink/60">
        Your free-to-spend balance, quick actions, and spending cards will appear here.
      </p>
      <div className="flex flex-wrap gap-2 pt-2">
        <Link
          to="/accounts"
          className="inline-flex min-h-[44px] items-center rounded-full bg-mist px-4 text-sm font-medium text-ink transition-colors hover:bg-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          Accounts
        </Link>
        <Link
          to="/checkin"
          className="inline-flex min-h-[44px] items-center rounded-full bg-mist px-4 text-sm font-medium text-ink transition-colors hover:bg-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          Check-in
        </Link>
        <Link
          to="/settings"
          className="inline-flex min-h-[44px] items-center rounded-full bg-mist px-4 text-sm font-medium text-ink transition-colors hover:bg-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          Settings
        </Link>
      </div>
    </section>
  )
}
