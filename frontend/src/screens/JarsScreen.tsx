import { ScreenHeader } from '../components/ScreenHeader'

export function JarsScreen() {
  return (
    <section className="space-y-6">
      <ScreenHeader label="Savings & Goals" title="Jars" />
      <p className="text-base text-ink/60">
        Your goal jars and set-aside targets will appear here.
      </p>
    </section>
  )
}
