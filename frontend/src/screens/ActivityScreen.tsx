import { ScreenHeader } from '../components/ScreenHeader'

export function ActivityScreen() {
  return (
    <section className="space-y-6">
      <ScreenHeader label="Ledger" title="Activity" />
      <p className="text-base text-ink/60">
        Recent expenses, transfers, income, and adjustments will appear here.
      </p>
    </section>
  )
}
