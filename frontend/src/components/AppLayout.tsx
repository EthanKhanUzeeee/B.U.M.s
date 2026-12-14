import { useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { AddSheet } from './AddSheet'
import { SyncStatusDot } from '../sync/SyncStatusDot'
import {
  ActivityIcon,
  GridIcon,
  HomeIcon,
  InsightsIcon,
  JarsIcon,
  PlusIcon,
  SlidersIcon,
} from './Icons'

export interface AppLayoutProps {
  children?: ReactNode
}

const HIDDEN_NAV_PATHS = new Set(['/setup', '/checkin'])

/**
 * Bottom-bar link on mobile, sidebar row on desktop: one element, `lg:` variants
 * override the mobile layout so a single `<nav>` serves both breakpoints.
 */
const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink lg:min-h-[44px] lg:flex-row lg:justify-start lg:gap-3 lg:rounded-full lg:px-4 lg:py-2.5 lg:text-sm ${
    isActive
      ? 'text-ink lg:bg-ink lg:text-white'
      : 'text-ink/40 hover:text-ink/70 lg:text-ink/60 lg:hover:bg-mist lg:hover:text-ink'
  }`

/** Sidebar-only destinations; hidden on mobile so the bottom bar keeps its 5 slots. */
const sidebarLinkClass = ({ isActive }: { isActive: boolean }) =>
  `hidden lg:flex lg:min-h-[44px] lg:items-center lg:gap-3 lg:rounded-full lg:px-4 lg:py-2.5 lg:text-sm lg:font-medium lg:transition-colors lg:focus-visible:outline-2 lg:focus-visible:outline-offset-2 lg:focus-visible:outline-ink ${
    isActive ? 'lg:bg-ink lg:text-white' : 'lg:text-ink/60 lg:hover:bg-mist lg:hover:text-ink'
  }`

/**
 * Mobile-first app frame: bottom navigation below `lg`, fixed left sidebar at `lg`,
 * plus the quick-add sheet (bottom sheet on mobile, centered dialog at `lg`).
 */
export function AppLayout({ children }: AppLayoutProps) {
  const { pathname } = useLocation()
  const [sheetOpen, setSheetOpen] = useState(false)

  const hideNav = HIDDEN_NAV_PATHS.has(pathname)

  return (
    <div className="min-h-dvh w-full bg-mist">
      <div
        className={`relative mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-white sm:shadow-xs ${
          hideNav ? '' : 'lg:max-w-none lg:bg-transparent lg:shadow-none lg:pl-[248px]'
        }`}
      >
        {!hideNav ? (
          // Sits in the top padding strip, above any header buttons. Sidebar shows its own dot at `lg`.
          <div className="absolute top-0 right-3 z-20 lg:hidden">
            <SyncStatusDot />
          </div>
        ) : null}
        <main
          className={
            hideNav
              ? 'flex-1 px-5 pt-10 pb-[calc(2rem+env(safe-area-inset-bottom))]'
              : 'flex-1 px-5 pt-10 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:mx-auto lg:w-full lg:max-w-[1120px] lg:px-10 lg:pt-10 lg:pb-12'
          }
        >
          {children ?? <Outlet />}
        </main>

        {!hideNav ? (
          <nav
            aria-label="Primary navigation"
            className="fixed bottom-0 left-1/2 z-30 w-full max-w-[480px] -translate-x-1/2 border-t border-ink/8 bg-white/95 px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur-md lg:top-0 lg:bottom-0 lg:left-0 lg:h-dvh lg:w-[248px] lg:max-w-[248px] lg:translate-x-0 lg:flex lg:flex-col lg:gap-1 lg:border-t-0 lg:border-r lg:border-ink/8 lg:overflow-y-auto lg:bg-white lg:px-4 lg:pt-8 lg:pb-6 lg:backdrop-blur-none"
          >
            <div className="mb-6 hidden px-3 lg:block" aria-hidden="true">
              <span className="text-2xl font-extrabold tracking-tight text-ink">BUMs</span>
            </div>

            <div className="grid grid-cols-5 items-end lg:flex lg:flex-col lg:items-stretch lg:gap-1">
              <NavLink to="/" end className={navLinkClass}>
                <HomeIcon className="h-5 w-5" />
                <span>Home</span>
              </NavLink>

              <NavLink to="/activity" className={navLinkClass}>
                <ActivityIcon className="h-5 w-5" />
                <span>Activity</span>
              </NavLink>

              <div className="flex justify-center pb-0.5 lg:hidden">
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

              <NavLink to="/accounts" className={({ isActive }) => `${sidebarLinkClass({ isActive })}`}>
                <GridIcon className="h-5 w-5" />
                <span>Accounts</span>
              </NavLink>

              <NavLink to="/settings" className={({ isActive }) => `${sidebarLinkClass({ isActive })}`}>
                <SlidersIcon className="h-5 w-5" />
                <span>Settings</span>
              </NavLink>

              <div className="hidden lg:mt-4 lg:block">
                <button
                  type="button"
                  onClick={() => setSheetOpen(true)}
                  className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-pink px-5 text-base font-semibold text-white shadow-lg shadow-pink/30 transition-transform active:scale-[0.99] hover:bg-pink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  + Add
                </button>
              </div>
            </div>

            <div className="hidden lg:mt-auto lg:flex lg:items-center lg:gap-2 lg:px-3 lg:pt-4">
              <SyncStatusDot />
              <span className="text-xs font-medium text-ink/40">Sync</span>
            </div>
          </nav>
        ) : null}
      </div>

      <AddSheet open={sheetOpen} onClose={() => setSheetOpen(false)} />
    </div>
  )
}
