import { Link } from 'react-router'
import { ScreenHeader } from '../components/ScreenHeader'

export function CheckInScreen() {
  return (
    <section className="space-y-6">
      <ScreenHeader label="Reconcile" title="Check-in" />
      <p className="text-base text-ink/60">
        Guided balance check-in across your accounts will appear here.
      </p>
      <Link
        to="/"
        className="inline-flex min-h-[44px] items-center rounded-full bg-mist px-4 text-sm font-medium text-ink transition-colors hover:bg-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        Back to Home
      </Link>
    </section>
  )
}
