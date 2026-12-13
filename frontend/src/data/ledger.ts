import type { Account, Entry, Jar } from './types'

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/**
 * Return only live ledger entries by dropping superseded and voided entries.
 */
export function liveEntries(entries: readonly Entry[]): Entry[] {
  const supersededIds = new Set<string>()
  for (const entry of entries) {
    if (entry.supersedes) {
      supersededIds.add(entry.supersedes)
    }
  }
  return entries.filter((entry) => !entry.voided && !supersededIds.has(entry.id))
}

function accountBalanceFromLive(account: Account, live: readonly Entry[]): number {
  let balance = account.openingBalance

  for (const entry of live) {
    switch (entry.type) {
      case 'expense':
        if (entry.accountId === account.id) {
          balance -= entry.amount
        }
        break
      case 'income':
        if (entry.accountId === account.id) {
          balance += entry.amount
        }
        break
      case 'transfer':
        if (entry.accountId === account.id) {
          balance -= entry.amount + entry.fee
        }
        if (entry.toAccountId === account.id) {
          balance += entry.amount
        }
        break
      case 'adjustment':
        if (entry.accountId === account.id) {
          balance += entry.delta ?? 0
        }
        break
      case 'jar_add':
      case 'jar_withdraw':
        break
    }
  }

  return balance
}

/**
 * Compute an account's current balance in integer centavos from openingBalance and live entries.
 */
export function accountBalance(account: Account, entries: readonly Entry[]): number {
  return accountBalanceFromLive(account, liveEntries(entries))
}

/**
 * Sum balances across all non-archived accounts in integer centavos.
 */
export function totalBalance(accounts: readonly Account[], entries: readonly Entry[]): number {
  const live = liveEntries(entries)
  let total = 0
  for (const account of accounts) {
    if (!account.archived) {
      total += accountBalanceFromLive(account, live)
    }
  }
  return total
}

function jarSavedFromLive(jar: Jar, live: readonly Entry[]): number {
  let saved = 0
  for (const entry of live) {
    if (entry.jarId !== jar.id) {
      continue
    }
    if (entry.type === 'jar_add') {
      saved += entry.amount
    } else if (entry.type === 'jar_withdraw') {
      saved -= entry.amount
    }
  }
  return saved
}

/**
 * Compute total centavos earmarked in a jar from live jar_add and jar_withdraw entries.
 */
export function jarSaved(jar: Jar, entries: readonly Entry[]): number {
  return jarSavedFromLive(jar, liveEntries(entries))
}

/**
 * Compute un-earmarked balance: totalBalance minus jarSaved over non-archived jars.
 */
export function freeToSpend(
  accounts: readonly Account[],
  jars: readonly Jar[],
  entries: readonly Entry[],
): number {
  const live = liveEntries(entries)
  let total = 0
  for (const account of accounts) {
    if (!account.archived) {
      total += accountBalanceFromLive(account, live)
    }
  }

  let earmarked = 0
  for (const jar of jars) {
    if (!jar.archived) {
      earmarked += jarSavedFromLive(jar, live)
    }
  }

  return total - earmarked
}

function isWithinRange(occurredAt: string, from: string, to: string): boolean {
  if (DATE_ONLY_PATTERN.test(from) && DATE_ONLY_PATTERN.test(to)) {
    const day = occurredAt.slice(0, 10)
    return day >= from && day <= to
  }

  const time = Date.parse(occurredAt)
  const fromMs = Date.parse(from)
  const toMs = Date.parse(to)
  if (Number.isNaN(time) || Number.isNaN(fromMs) || Number.isNaN(toMs)) {
    return false
  }
  return time >= fromMs && time <= toMs
}

/**
 * Sum spending (expenses + transfer fees) across live entries within [from, to] inclusive.
 */
export function spendingBetween(entries: readonly Entry[], from: string, to: string): number {
  const live = liveEntries(entries)
  let total = 0

  for (const entry of live) {
    if (!isWithinRange(entry.occurredAt, from, to)) {
      continue
    }
    if (entry.type === 'expense') {
      total += entry.amount
    } else if (entry.type === 'transfer') {
      total += entry.fee
    }
  }

  return total
}
