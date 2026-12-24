v0 — 2026-12-13

# BUMs data contract

No backend. The frontend stores data on-device only (Dexie / IndexedDB). Google Sheets sync was removed on 2026-12-24 (T035). This file is the single source of truth for data shapes. Only the hub edits it.

## Rules
- Money is stored as **integer centavos** (₱75.50 → 7550). Never floats.
- IDs are `crypto.randomUUID()` strings.
- Timestamps are ISO 8601 strings in local time with offset (e.g. `2026-12-13T20:05:00+08:00`).
- The ledger (`entries`) is **append-only**. An edit or undo appends a new entry with `supersedes = <old id>`; an undo appends one with `voided = true`. The live ledger = entries not superseded by a later entry, minus voided ones.
- Every record has `updatedAt` and `synced` (0/1, unused since T035; kept so old data and backup files stay valid).

## Tables (Dexie stores)

### accounts
| field | type | notes |
|---|---|---|
| id | string | |
| name | string | "Cash", "GCash", "BPI" |
| kind | `cash` \| `bank` \| `ewallet` | |
| emoji | string | Icon key such as "lunch" (see `components/item-icons.tsx`); older rows may hold an emoji, shown as its matching icon |
| openingBalance | int centavos | set at first-run |
| lastCheckedAt | string \| null | last balance check |
| archived | boolean | |
| updatedAt | string | |
| deleted | boolean (optional) | missing means false. A deleted account also has archived = true; its row and entries are kept so its history stays readable |

### categories
| id | string | |
| name | string | "Lunch", "Commute" |
| emoji | string | Icon key such as "lunch" (see `components/item-icons.tsx`); older rows may hold an emoji, shown as its matching icon |
| kind | `need` \| `want` | user-editable |
| archived | boolean | |
| updatedAt | string | |

### presets
| id | string | |
| name | string | |
| emoji | string | Icon key such as "lunch" (see `components/item-icons.tsx`); older rows may hold an emoji, shown as its matching icon |
| categoryId | string | |
| amount | int centavos | default amount |
| accountId | string | default account |
| useCount | int | for sorting |
| recentEdits | int | consecutive amount edits; offer default update at 3 |
| archived | boolean | |
| updatedAt | string | |

### jars
| id | string | |
| name | string | |
| emoji | string | Icon key such as "lunch" (see `components/item-icons.tsx`); older rows may hold an emoji, shown as its matching icon |
| target | int centavos | |
| deadline | string (YYYY-MM-DD) \| null | |
| pinOrder | 1 \| 2 \| 3 \| null | max 3 pinned |
| archived | boolean | |
| updatedAt | string | |
| deleted | boolean (optional) | missing means false. A deleted jar also has archived = true and pinOrder = null; its row and entries are kept so its history stays readable |

### entries (ledger)
| field | type | notes |
|---|---|---|
| id | string | |
| type | `expense` \| `income` \| `transfer` \| `jar_add` \| `jar_withdraw` \| `adjustment` | |
| amount | int centavos | always positive; adjustment uses signed `delta` instead |
| delta | int centavos \| null | adjustment only, signed |
| accountId | string \| null | source account (expense, transfer from, income to, adjustment) |
| toAccountId | string \| null | transfer only |
| fee | int centavos | transfer only, default 0; deducted from `accountId` and counted as spending |
| categoryId | string \| null | expense only |
| jarId | string \| null | jar entries only |
| presetId | string \| null | if logged from a preset |
| note | string | jar_withdraw requires a reason here; adjustment from check-in uses "unlogged" |
| verdict | `worth` \| `regret` \| null | trade-off alert answer |
| occurredAt | string | when the money moved |
| supersedes | string \| null | id of the entry this replaces |
| voided | boolean | |
| updatedAt | string | |

### settings (single row, id = "settings")
| checkinTime | string "HH:MM" | default "20:00" |
| alertThreshold | int centavos | default 10000 (₱100) |
| alertsPerDay | int | default 3 |
| lastCheckinDate | string \| null | |
| streak | int | |
| setupDone | boolean | |
| updatedAt | string | |

## Derived values (pure functions in `src/data/`)
- `accountBalance(a)` = openingBalance − expenses − transfers out − fees + transfers in + income + adjustment deltas (live entries only).
- `totalBalance` = sum of non-archived account balances.
- `jarSaved(j)` = jar_add − jar_withdraw for that jar.
- `freeToSpend` = totalBalance − sum of jarSaved over non-archived jars.
- Spending for insights = expenses + transfer fees.

## Moving data between devices
- Settings > Backup exports one JSON file with every table; importing it replaces all data on that device.
