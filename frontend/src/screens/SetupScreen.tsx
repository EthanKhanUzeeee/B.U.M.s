import { useState, type ReactNode } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { BigAmount } from '../components/BigAmount'
import { PlusIcon } from '../components/Icons'
import { ScreenHeader } from '../components/ScreenHeader'
import { db } from '../data/db'
import { upsert } from '../data/repo'
import { createDefaultSettings, starterCategories, starterPresets } from '../data/seed'
import type { AccountKind, CategoryKind } from '../data/types'
import { useSettingsStatus } from '../hooks/useLiveData'
import { ACCOUNT_EMOJI_CHOICES, ACCOUNT_KIND_OPTIONS, parsePesoInput } from './accounts-helpers'

export interface RequireSetupProps {
  children?: ReactNode
}

/** Redirects to /setup until settings.setupDone === true is loaded from Dexie. */
export function RequireSetup({ children }: RequireSetupProps) {
  const { settings, loaded } = useSettingsStatus()
  const location = useLocation()

  if (!loaded) {
    return null
  }

  if (settings?.setupDone !== true && location.pathname !== '/setup') {
    return <Navigate to="/setup" replace />
  }

  return <>{children ?? <Outlet />}</>
}

interface AccountDraft {
  tempId: string
  name: string
  kind: AccountKind
  emoji: string
  balanceText: string
}

interface PresetDraft {
  id: string
  name: string
  emoji: string
  categoryId: string
  kind: CategoryKind
  enabled: boolean
  amountText: string
  accountTempId: string
}

interface JarDraft {
  name: string
  emoji: string
  targetText: string
}

const JAR_EMOJI_CHOICES = ['🎯', '🛡️', '✈️', '💻', '🎓', '🏠'] as const

const CATEGORY_KIND_BY_ID = new Map(starterCategories.map((c) => [c.id, c.kind]))

/** Names the step in the heading while "Step N of 3" stays in the screen label. */
const STEP_COPY = {
  1: {
    title: 'Add accounts',
    hint: 'Add the accounts you spend from with what is in them today.',
  },
  2: {
    title: 'Choose presets',
    hint: `Toggle your starter one-tap presets. ${starterCategories.length} starter categories are created automatically.`,
  },
  3: {
    title: 'Set a savings goal',
    hint: 'Optionally create your first goal jar to set money aside, or skip for now.',
  },
} as const

function buildInitialAccounts(): AccountDraft[] {
  return [
    {
      tempId: crypto.randomUUID(),
      name: 'Cash',
      kind: 'cash',
      emoji: '💵',
      balanceText: '0',
    },
  ]
}

function buildInitialPresets(defaultAccountTempId: string): PresetDraft[] {
  const categoryIds = Object.fromEntries(starterCategories.map((cat) => [cat.name, cat.id]))
  return starterPresets(defaultAccountTempId, categoryIds).map((preset) => ({
    id: preset.id,
    name: preset.name,
    emoji: preset.emoji,
    categoryId: preset.categoryId,
    kind: CATEGORY_KIND_BY_ID.get(preset.categoryId) ?? 'need',
    enabled: true,
    amountText: String(preset.amount / 100),
    accountTempId: preset.accountId,
  }))
}

export function SetupScreen() {
  const navigate = useNavigate()

  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [accountsDraft, setAccountsDraft] = useState<AccountDraft[]>(buildInitialAccounts)
  const [presetsDraft, setPresetsDraft] = useState<PresetDraft[]>(() =>
    buildInitialPresets(accountsDraft[0]?.tempId ?? ''),
  )
  const [jarDraft, setJarDraft] = useState<JarDraft>({
    name: '',
    emoji: '🎯',
    targetText: '',
  })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const totalPreviewCentavos = accountsDraft.reduce((sum, item) => {
    const parsed = parsePesoInput(item.balanceText)
    return parsed.ok ? sum + parsed.centavos : sum
  }, 0)

  function updateAccountDraft(tempId: string, patch: Partial<AccountDraft>) {
    setAccountsDraft((prev) =>
      prev.map((item) => {
        if (item.tempId !== tempId) return item
        const next = { ...item, ...patch }
        if (patch.kind && patch.kind !== item.kind && !patch.emoji) {
          const prevDefault =
            ACCOUNT_KIND_OPTIONS.find((opt) => opt.value === item.kind)?.defaultEmoji ?? '💵'
          const nextDefault =
            ACCOUNT_KIND_OPTIONS.find((opt) => opt.value === patch.kind)?.defaultEmoji ?? '💵'
          if (item.emoji === prevDefault) {
            next.emoji = nextDefault
          }
        }
        return next
      }),
    )
  }

  function addAccountDraft() {
    setAccountsDraft((prev) => [
      ...prev,
      {
        tempId: crypto.randomUUID(),
        name: '',
        kind: 'ewallet',
        emoji: '📱',
        balanceText: '0',
      },
    ])
    setError(null)
  }

  function removeAccountDraft(tempId: string) {
    setAccountsDraft((prev) => {
      if (prev.length <= 1) return prev
      const filtered = prev.filter((item) => item.tempId !== tempId)
      const fallbackTempId = filtered[0]?.tempId ?? ''
      setPresetsDraft((presets) =>
        presets.map((preset) =>
          preset.accountTempId === tempId ? { ...preset, accountTempId: fallbackTempId } : preset,
        ),
      )
      return filtered
    })
  }

  function handleStep1Next() {
    if (accountsDraft.length === 0) {
      setError('Add at least one account to continue.')
      return
    }

    for (const draft of accountsDraft) {
      if (!draft.name.trim()) {
        setError('Every account needs a name.')
        return
      }
      const parsed = parsePesoInput(draft.balanceText)
      if (!parsed.ok) {
        setError(`Invalid balance for "${draft.name.trim()}": ${parsed.error}`)
        return
      }
    }

    const firstId = accountsDraft[0]?.tempId ?? ''
    const validIds = new Set(accountsDraft.map((item) => item.tempId))
    setPresetsDraft((prev) =>
      prev.map((preset) =>
        validIds.has(preset.accountTempId) ? preset : { ...preset, accountTempId: firstId },
      ),
    )

    setError(null)
    setStep(2)
  }

  function handleStep2Next() {
    for (const preset of presetsDraft) {
      if (!preset.enabled) continue
      const parsed = parsePesoInput(preset.amountText)
      if (!parsed.ok) {
        setError(`Invalid amount for "${preset.name}": ${parsed.error}`)
        return
      }
    }

    setError(null)
    setStep(3)
  }

  function goBack() {
    setError(null)
    setStep((prev) => (prev === 3 ? 2 : 1))
  }

  /** One primary action for the shared row: advance a step, or finish setup. */
  function handlePrimaryAction() {
    if (step === 1) {
      handleStep1Next()
      return
    }
    if (step === 2) {
      handleStep2Next()
      return
    }
    void finishSetup(true)
  }

  async function finishSetup(includeJar: boolean) {
    const trimmedJarName = jarDraft.name.trim()
    const trimmedJarTarget = jarDraft.targetText.trim()
    const shouldCreateJar = includeJar && (trimmedJarName.length > 0 || trimmedJarTarget.length > 0)

    let jarTargetCentavos = 0
    if (shouldCreateJar) {
      if (!trimmedJarName) {
        setError('Give your jar a name, or tap Skip.')
        return
      }
      const parsedTarget = parsePesoInput(jarDraft.targetText)
      if (!parsedTarget.ok) {
        setError(`Invalid jar target: ${parsedTarget.error}`)
        return
      }
      jarTargetCentavos = parsedTarget.centavos
    }

    setSaving(true)
    setError(null)

    try {
      await db.transaction(
        'rw',
        [db.accounts, db.categories, db.presets, db.jars, db.settings],
        async () => {
          const tempToSavedId = new Map<string, string>()

          for (const draft of accountsDraft) {
            const parsed = parsePesoInput(draft.balanceText)
            const openingBalance = parsed.ok ? parsed.centavos : 0
            const saved = await upsert('accounts', {
              name: draft.name.trim(),
              kind: draft.kind,
              emoji: draft.emoji.trim() || '💵',
              openingBalance,
              lastCheckedAt: null,
              archived: false,
            })
            tempToSavedId.set(draft.tempId, saved.id)
          }

          for (const category of starterCategories) {
            await upsert('categories', category)
          }

          const fallbackAccountId = tempToSavedId.values().next().value ?? ''
          for (const preset of presetsDraft) {
            if (!preset.enabled) continue
            const parsed = parsePesoInput(preset.amountText)
            if (!parsed.ok) continue
            const accountId = tempToSavedId.get(preset.accountTempId) ?? fallbackAccountId
            await upsert('presets', {
              name: preset.name,
              emoji: preset.emoji,
              categoryId: preset.categoryId,
              amount: parsed.centavos,
              accountId,
              useCount: 0,
              recentEdits: 0,
              archived: false,
            })
          }

          if (shouldCreateJar) {
            await upsert('jars', {
              name: trimmedJarName,
              emoji: jarDraft.emoji.trim() || '🎯',
              target: jarTargetCentavos,
              deadline: null,
              pinOrder: 1,
              archived: false,
            })
          }

          const defaults = createDefaultSettings()
          await upsert('settings', {
            ...defaults,
            setupDone: true,
          })
        },
      )

      navigate('/', { replace: true })
    } finally {
      setSaving(false)
    }
  }

  // Setup renders without the app nav, and the app frame caps it at 480px. At md it
  // becomes its own full-height page so the presets step can widen to a 2-column grid.
  const stepWidth = step === 2 ? 'md:max-w-[880px]' : 'md:max-w-[480px]'

  return (
    <section className="md:fixed md:inset-0 md:z-10 md:overflow-y-auto md:bg-mist md:px-10 md:py-12">
      <div
        className={`mx-auto w-full max-w-[480px] space-y-6 md:rounded-[32px] md:bg-white md:p-8 ${stepWidth}`}
      >
        <ScreenHeader label={`Welcome · Step ${step} of 3`} title="Setup" />

        <div className="flex gap-2" aria-label="Setup progress">
          {([1, 2, 3] as const).map((index) => (
            <div
              key={index}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                index <= step ? 'bg-ink' : 'bg-mist'
              }`}
            />
          ))}
        </div>

        <div className="space-y-1.5">
          <h2 className="text-2xl font-bold leading-none tracking-tight text-ink">
            {STEP_COPY[step].title}
          </h2>
          <p className="text-sm text-ink/65">{STEP_COPY[step].hint}</p>
        </div>

        {step === 1 ? (
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="pt-1">
                <p className="text-xs font-medium text-ink/55">Starting total</p>
                <BigAmount centavos={totalPreviewCentavos} size="lg" />
              </div>
            </div>

            <div className="space-y-4">
              {accountsDraft.map((draft, index) => (
                <div
                  key={draft.tempId}
                  className="space-y-3 rounded-[28px] border border-ink/8 bg-mist p-5 even:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-ink/55">
                      Account {index + 1}
                    </span>
                    {accountsDraft.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => removeAccountDraft(draft.tempId)}
                        className="min-h-[44px] rounded-full px-3 text-xs font-semibold text-plum hover:bg-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor={`setup-account-name-${draft.tempId}`}
                      className="block text-xs font-medium text-ink/65"
                    >
                      Account name
                    </label>
                    <input
                      id={`setup-account-name-${draft.tempId}`}
                      type="text"
                      placeholder="Cash, GCash, BPI"
                      value={draft.name}
                      onChange={(event) =>
                        updateAccountDraft(draft.tempId, { name: event.target.value })
                      }
                      className="min-h-[44px] w-full rounded-2xl border border-ink/10 bg-white px-4 text-base text-ink placeholder:text-ink/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2" role="group" aria-label="Account kind">
                    {ACCOUNT_KIND_OPTIONS.map((option) => {
                      const selected = draft.kind === option.value
                      return (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => updateAccountDraft(draft.tempId, { kind: option.value })}
                          className={`min-h-[44px] rounded-2xl px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                            selected
                              ? 'bg-ink text-white'
                              : 'bg-white text-ink/75 ring-1 ring-ink/10 hover:bg-blush'
                          }`}
                        >
                          {option.label}
                        </button>
                      )
                    })}
                  </div>

                  <div className="grid grid-cols-[1fr_auto] gap-3">
                    <div className="space-y-1.5">
                      <label
                        htmlFor={`setup-account-balance-${draft.tempId}`}
                        className="block text-xs font-medium text-ink/65"
                      >
                        Opening balance (₱)
                      </label>
                      <input
                        id={`setup-account-balance-${draft.tempId}`}
                        type="text"
                        inputMode="decimal"
                        placeholder="0.00"
                        value={draft.balanceText}
                        onChange={(event) =>
                          updateAccountDraft(draft.tempId, { balanceText: event.target.value })
                        }
                        className="min-h-[44px] w-full rounded-2xl border border-ink/10 bg-white px-4 text-base text-ink tabular-nums placeholder:text-ink/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor={`setup-account-emoji-${draft.tempId}`}
                        className="block text-xs font-medium text-ink/65"
                      >
                        Emoji
                      </label>
                      <input
                        id={`setup-account-emoji-${draft.tempId}`}
                        type="text"
                        value={draft.emoji}
                        onChange={(event) =>
                          updateAccountDraft(draft.tempId, { emoji: event.target.value })
                        }
                        className="min-h-[44px] w-16 rounded-2xl border border-ink/10 bg-white px-2 text-center text-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {ACCOUNT_EMOJI_CHOICES.map((choice) => (
                      <button
                        key={choice}
                        type="button"
                        aria-label={`Choose ${choice} for ${draft.name || `Account ${index + 1}`}`}
                        onClick={() => updateAccountDraft(draft.tempId, { emoji: choice })}
                        className={`flex h-11 w-11 items-center justify-center rounded-full text-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                          draft.emoji === choice
                            ? 'bg-ink text-white'
                            : 'bg-white ring-1 ring-ink/10 hover:bg-blush'
                        }`}
                      >
                        {choice}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={addAccountDraft}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-dashed border-ink/25 bg-white px-5 text-sm font-semibold text-ink transition-colors hover:bg-mist focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <PlusIcon className="h-4 w-4" />
              <span>Add another account</span>
            </button>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-5">
            <div className="grid gap-3 md:grid-cols-2 md:items-start">
              {presetsDraft.map((preset) => {
                const cardClass =
                  preset.kind === 'want' ? 'bg-blush border-ink/5' : 'bg-mist border-ink/8'

                return (
                  <div
                    key={preset.id}
                    className={`space-y-3 rounded-[28px] border p-4 ${cardClass}`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <label
                        htmlFor={`preset-toggle-${preset.id}`}
                        className="flex min-h-[44px] flex-1 cursor-pointer items-center gap-3"
                      >
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-lg shadow-xs ring-1 ring-ink/8">
                          {preset.emoji}
                        </span>
                        <span className="text-base font-semibold text-ink">{preset.name}</span>
                      </label>
                      <input
                        id={`preset-toggle-${preset.id}`}
                        type="checkbox"
                        checked={preset.enabled}
                        onChange={(event) => {
                          const checked = event.target.checked
                          setPresetsDraft((prev) =>
                            prev.map((item) =>
                              item.id === preset.id ? { ...item, enabled: checked } : item,
                            ),
                          )
                        }}
                        className="h-5 w-5 accent-ink"
                      />
                    </div>

                    {preset.enabled ? (
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label
                            htmlFor={`preset-amount-${preset.id}`}
                            className="block text-xs font-medium text-ink/65"
                          >
                            Amount (₱)
                          </label>
                          <input
                            id={`preset-amount-${preset.id}`}
                            type="text"
                            inputMode="decimal"
                            value={preset.amountText}
                            onChange={(event) => {
                              const value = event.target.value
                              setPresetsDraft((prev) =>
                                prev.map((item) =>
                                  item.id === preset.id ? { ...item, amountText: value } : item,
                                ),
                              )
                            }}
                            className="min-h-[44px] w-full rounded-2xl border border-ink/10 bg-white px-3 text-sm text-ink tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor={`preset-account-${preset.id}`}
                            className="block text-xs font-medium text-ink/65"
                          >
                            Default account
                          </label>
                          <select
                            id={`preset-account-${preset.id}`}
                            value={preset.accountTempId}
                            onChange={(event) => {
                              const value = event.target.value
                              setPresetsDraft((prev) =>
                                prev.map((item) =>
                                  item.id === preset.id ? { ...item, accountTempId: value } : item,
                                ),
                              )
                            }}
                            className="min-h-[44px] w-full rounded-2xl border border-ink/10 bg-white px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                          >
                            {accountsDraft.map((account) => (
                              <option key={account.tempId} value={account.tempId}>
                                {account.name.trim() || 'Account'}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-5">
            <div className="space-y-4 rounded-[28px] bg-plum p-5 text-white">
              <div className="space-y-1.5">
                <label htmlFor="setup-jar-name" className="block text-xs font-medium text-white/80">
                  Jar name
                </label>
                <input
                  id="setup-jar-name"
                  type="text"
                  placeholder="e.g. Emergency fund"
                  value={jarDraft.name}
                  onChange={(event) =>
                    setJarDraft((prev) => ({ ...prev, name: event.target.value }))
                  }
                  className="min-h-[44px] w-full rounded-2xl border border-white/15 bg-white/10 px-4 text-base text-white placeholder:text-white/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                />
              </div>

              <div className="grid grid-cols-[1fr_auto] gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="setup-jar-target"
                    className="block text-xs font-medium text-white/80"
                  >
                    Target amount (₱)
                  </label>
                  <input
                    id="setup-jar-target"
                    type="text"
                    inputMode="decimal"
                    placeholder="5000"
                    value={jarDraft.targetText}
                    onChange={(event) =>
                      setJarDraft((prev) => ({ ...prev, targetText: event.target.value }))
                    }
                    className="min-h-[44px] w-full rounded-2xl border border-white/15 bg-white/10 px-4 text-base text-white tabular-nums placeholder:text-white/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="setup-jar-emoji"
                    className="block text-xs font-medium text-white/80"
                  >
                    Emoji
                  </label>
                  <input
                    id="setup-jar-emoji"
                    type="text"
                    value={jarDraft.emoji}
                    onChange={(event) =>
                      setJarDraft((prev) => ({ ...prev, emoji: event.target.value }))
                    }
                    className="min-h-[44px] w-16 rounded-2xl border border-white/15 bg-white/10 px-2 text-center text-xl text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {JAR_EMOJI_CHOICES.map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    aria-label={`Choose ${choice} for jar`}
                    onClick={() => setJarDraft((prev) => ({ ...prev, emoji: choice }))}
                    className={`flex h-11 w-11 items-center justify-center rounded-full text-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                      jarDraft.emoji === choice
                        ? 'bg-white text-ink'
                        : 'bg-white/15 text-white hover:bg-white/25'
                    }`}
                  >
                    {choice}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="rounded-2xl bg-blush px-4 py-2.5 text-sm font-medium text-plum"
          >
            {error}
          </p>
        ) : null}

        <div className="flex items-center gap-3 md:sticky md:bottom-0 md:bg-white md:pt-4">
          {step > 1 ? (
            <button
              type="button"
              disabled={saving}
              onClick={goBack}
              className="min-h-[44px] rounded-full bg-mist px-5 text-sm font-semibold text-ink transition-colors hover:bg-blush disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              Back
            </button>
          ) : null}

          <div className="ml-auto flex items-center gap-3">
            {step === 3 ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => void finishSetup(false)}
                className="min-h-[44px] rounded-full bg-white px-5 text-sm font-semibold text-ink ring-1 ring-ink/15 transition-colors hover:bg-blush disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                Skip
              </button>
            ) : null}
            <button
              type="button"
              disabled={saving}
              onClick={handlePrimaryAction}
              className="min-h-[44px] rounded-full bg-ink px-7 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              {step === 3 ? (saving ? 'Saving...' : 'Finish') : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
