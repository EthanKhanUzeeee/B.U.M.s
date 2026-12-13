import { useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import {
  ActivityIcon,
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  HomeIcon,
  InsightsIcon,
  JarsIcon,
  PlusIcon,
  RepeatIcon,
  SlidersIcon,
} from './Icons'
import { Sheet } from './Sheet'

export interface AppLayoutProps {
  children?: ReactNode
}

const HIDDEN_NAV_PATHS = new Set(['/setup', '/checkin'])

const QUICK_ADD_ITEMS = [
  {
    id: 'expense',
    label: 'Expense',
    description: 'Log money spent from an account',
    icon: ArrowUpRightIcon,
  },
  {
    id: 'transfer',
    label: 'Transfer',
    description: 'Move funds between accounts',
    icon: RepeatIcon,
  },
  {
    id: 'income',
    label: 'Income',
    description: 'Record salary or incoming funds',
    icon: ArrowDownLeftIcon,
  },
  {
    id: 'jar-entry',
    label: 'Jar entry',
    description: 'Add to or spend from a goal jar',
    icon: JarsIcon,
  },
  {
    id: 'adjustment',
    label: 'Adjustment',
    description: 'Reconcile an account balance',
    icon: SlidersIcon,
  },
] as const

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
    isActive ? 'text-ink' : 'text-ink/40 hover:text-ink/70'
  }`

/** Centered mobile-first app frame with fixed bottom navigation and quick-add sheet. */
export function AppLayout({ children }: AppLayoutProps) {
  const { pathname } = useLocation()
  const [sheetOpen, setSheetOpen] = useState(false)

  const hideNav = HIDDEN_NAV_PATHS.has(pathname)

  return (
    <div className="min-h-dvh w-full bg-mist">
      <div className="relative mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-white sm:shadow-xs">
        <main
          className={
            hideNav
              ? 'flex-1 px-5 pt-10 pb-[calc(2rem+env(safe-area-inset-bottom))]'
              : 'flex-1 px-5 pt-10 pb-[calc(6.5rem+env(safe-area-inset-bottom))]'
          }
        >
          {children ?? <Outlet />}
        </main>

        {!hideNav ? (
          <nav
            aria-label="Primary navigation"
            className="fixed bottom-0 left-1/2 z-30 w-full max-w-[480px] -translate-x-1/2 border-t border-ink/8 bg-white/95 px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur-md"
          >
            <div className="grid grid-cols-5 items-end">
              <NavLink to="/" end className={navLinkClass}>
                <HomeIcon className="h-5 w-5" />
                <span>Home</span>
              </NavLink>

              <NavLink to="/activity" className={navLinkClass}>
                <ActivityIcon className="h-5 w-5" />
                <span>Activity</span>
              </NavLink>

              <div className="flex justify-center pb-0.5">
                <button
                  type="button"
                  aria-label="Add entry"
                  onClick={() => setSheetOpen(true)}
                  className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-pink text-white shadow-lg shadow-pink/30 transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <PlusIcon className="h-6 w-6" />
                </button>
              </div>

              <NavLink to="/jars" className={navLinkClass}>
                <JarsIcon className="h-5 w-5" />
                <span>Jars</span>
              </NavLink>

              <NavLink to="/insights" className={navLinkClass}>
                <InsightsIcon className="h-5 w-5" />
                <span>Insights</span>
              </NavLink>
            </div>
          </nav>
        ) : null}
      </div>

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="New entry">
        <ul className="space-y-2">
          {QUICK_ADD_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  className="flex min-h-[56px] w-full items-center gap-3.5 rounded-2xl bg-mist px-4 py-3 text-left transition-colors hover:bg-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-ink shadow-xs ring-1 ring-ink/8">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-base font-semibold tracking-tight text-ink">
                      {item.label}
                    </span>
                    <span className="block text-xs text-ink/55">{item.description}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </Sheet>
    </div>
  )
}
