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
 * Bottom-bar link on mobile, sidebar row on desktop: one element, `md:` variants
 * override the mobile layout so a single `<nav>` serves both breakpoints.
 */
const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink md:min-h-[44px] md:flex-row md:justify-start md:gap-3 md:rounded-full md:px-4 md:py-2.5 md:text-sm ${
    isActive
      ? 'text-fg md:bg-raised'
      : 'text-fg/40 hover:text-fg/60 md:text-fg/60 md:hover:bg-raised md:hover:text-fg'
  }`

/** Sidebar-only destinations; hidden on mobile so the bottom bar keeps its 5 slots. */
const sidebarLinkClass = ({ isActive }: { isActive: boolean }) =>
  `hidden md:flex md:min-h-[44px] md:items-center md:gap-3 md:rounded-full md:px-4 md:py-2.5 md:text-sm md:font-medium md:transition-colors md:focus-visible:outline-2 md:focus-visible:outline-offset-2 md:focus-visible:outline-pink ${
    isActive ? 'md:bg-raised md:text-fg' : 'md:text-fg/60 md:hover:bg-raised md:hover:text-fg'
  }`

/**
 * Mobile-first app frame: bottom navigation below `md`, fixed left sidebar at `md`,
 * plus the quick-add sheet (bottom sheet on mobile, centered dialog at `md`).
 */
export function AppLayout({ children }: AppLayoutProps) {
  const { pathname } = useLocation()
  const [sheetOpen, setSheetOpen] = useState(false)

  const hideNav = HIDDEN_NAV_PATHS.has(pathname)

  return (
    <div className="min-h-dvh w-full bg-canvas">
      <div
        className={`relative mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-canvas ${
          hideNav ? '' : 'md:max-w-none md:pl-[248px]'
        }`}
      >
        {!hideNav ? (
          // Sits in the top padding strip, above any header buttons. Sidebar shows its own dot at `md`.
          <div className="absolute top-0 right-3 z-20 md:hidden">
            <SyncStatusDot />
          </div>
        ) : null}
        <main
          className={
            hideNav
              ? 'flex-1 px-5 pt-10 pb-[calc(2rem+env(safe-area-inset-bottom))]'
              : 'flex-1 px-5 pt-10 pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:mx-auto md:w-full md:max-w-[1120px] md:px-10 md:pt-10 md:pb-12'
          }
        >
          {children ?? <Outlet />}
        </main>

        {!hideNav ? (
          <nav
            aria-label="Primary navigation"
            className="fixed bottom-0 left-1/2 z-30 w-full max-w-[480px] -translate-x-1/2 border-t border-fg/10 bg-canvas/95 px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur-md md:top-0 md:bottom-0 md:left-0 md:h-dvh md:w-[248px] md:max-w-[248px] md:translate-x-0 md:flex md:flex-col md:gap-1 md:border-t-0 md:border-r md:border-fg/10 md:overflow-y-auto md:bg-canvas md:px-4 md:pt-8 md:pb-6 md:backdrop-blur-none"
          >
            <div className="mb-6 hidden px-3 md:block" aria-hidden="true">
              <span className="text-[32px] font-bold tracking-[-0.03em] text-fg">BUMs</span>
            </div>

            <div className="grid grid-cols-5 items-end md:flex md:flex-col md:items-stretch md:gap-1">
              <NavLink to="/" end className={navLinkClass}>
                <HomeIcon className="h-5 w-5" />
                <span>Home</span>
              </NavLink>

              <NavLink to="/activity" className={navLinkClass}>
                <ActivityIcon className="h-5 w-5" />
                <span>Activity</span>
              </NavLink>

              <div className="flex justify-center pb-0.5 md:hidden">
                <button
                  type="button"
                  aria-label="Add entry"
                  onClick={() => setSheetOpen(true)}
                  className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-pink text-canvas transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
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

              <NavLink
                to="/accounts"
                className={({ isActive }) => `${sidebarLinkClass({ isActive })}`}
              >
                <GridIcon className="h-5 w-5" />
                <span>Accounts</span>
              </NavLink>

              <NavLink
                to="/settings"
                className={({ isActive }) => `${sidebarLinkClass({ isActive })}`}
              >
                <SlidersIcon className="h-5 w-5" />
                <span>Settings</span>
              </NavLink>

              <div className="hidden md:mt-4 md:block">
                <button
                  type="button"
                  onClick={() => setSheetOpen(true)}
                  className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-pink px-5 text-base font-medium text-canvas transition-transform active:scale-[0.98] hover:bg-pink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink"
                >
                  + Add
                </button>
              </div>
            </div>

            <div className="hidden md:mt-auto md:flex md:items-center md:gap-2 md:px-3 md:pt-4">
              <SyncStatusDot />
              <span className="font-mono text-xs uppercase tracking-[0.08em] text-fg/60">Sync</span>
            </div>
          </nav>
        ) : null}
      </div>

      <AddSheet open={sheetOpen} onClose={() => setSheetOpen(false)} />
    </div>
  )
}
