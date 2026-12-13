import { ScreenHeader } from '../components/ScreenHeader'

export function InsightsScreen() {
  return (
    <section className="space-y-6">
      <ScreenHeader label="Overview" title="Insights" />
      <p className="text-base text-ink/60">
        Spending breakdown and trends over time will appear here.
      </p>
    </section>
  )
}
