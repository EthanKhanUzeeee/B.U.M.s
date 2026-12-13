import { Link, useParams } from 'react-router'
import { ScreenHeader } from '../components/ScreenHeader'

export function AccountDetailScreen() {
  const { id } = useParams<{ id: string }>()

  return (
    <section className="space-y-6">
      <ScreenHeader label={id ? `Account · ${id}` : 'Account detail'} title="Account" />
      <p className="text-base text-ink/60">
        Balance and transaction history for account {id ?? 'unknown'} will appear here.
      </p>
      <Link
        to="/accounts"
        className="inline-flex min-h-[44px] items-center rounded-full bg-mist px-4 text-sm font-medium text-ink transition-colors hover:bg-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        Back to Accounts
      </Link>
    </section>
  )
}
