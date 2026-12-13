import { ScreenHeader } from '../components/ScreenHeader'

export function AccountsScreen() {
  return (
    <section className="space-y-6">
      <ScreenHeader label="Wallets & Banks" title="Accounts" />
      <p className="text-base text-ink/60">
        Your linked cash, bank, and e-wallet accounts will appear here.
      </p>
    </section>
  )
}
