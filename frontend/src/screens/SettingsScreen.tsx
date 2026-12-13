import { Link } from 'react-router'
import { ScreenHeader } from '../components/ScreenHeader'

export function SettingsScreen() {
  return (
    <section className="space-y-6">
      <ScreenHeader label="Preferences" title="Settings" />
      <p className="text-base text-ink/60">
        Sync, backup, and app preferences will appear here.
      </p>
      <Link
        to="/setup"
        className="inline-flex min-h-[44px] items-center rounded-full bg-mist px-4 text-sm font-medium text-ink transition-colors hover:bg-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        Open Setup
      </Link>
    </section>
  )
}
