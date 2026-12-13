import { Link } from 'react-router'
import { ScreenHeader } from '../components/ScreenHeader'

export function SetupScreen() {
  return (
    <section className="space-y-6">
      <ScreenHeader label="Welcome" title="Setup" />
      <p className="text-base text-ink/60">
        First-run account setup and Google Sheets connection will appear here.
      </p>
      <Link
        to="/"
        className="inline-flex min-h-[44px] items-center rounded-full bg-ink px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        Continue to Home
      </Link>
    </section>
  )
}
