import { useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { AddSheet } from './AddSheet'
import { SyncStatusDot } from '../sync/SyncStatusDot'
import { ActivityIcon, HomeIcon, InsightsIcon, JarsIcon, PlusIcon } from './Icons'

export interface AppLayoutProps {
  children?: ReactNode
}

const HIDDEN_NAV_PATHS = new Set(['/setup', '/checkin'])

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
        {!hideNav ? (
          // Sits in the top padding strip, above any header buttons.
          <div className="absolute top-0 right-3 z-20">
            <SyncStatusDot />
          </div>
        ) : null}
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

      <AddSheet open={sheetOpen} onClose={() => setSheetOpen(false)} />
    </div>
  )
}
