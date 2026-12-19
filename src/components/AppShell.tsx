import React, { useState } from 'react';
import { displayRoleLabel, UserProfile, UserRole } from '../types';
import { getInitials } from '../utils/format';
import { Icon } from './Icon';
import { OfflineBanner } from './GlobalOverlays';

export interface NavRouteItem {
  path: string;
  label: string;
  mobileLabel: string;
  icon: string;
  roles: UserRole[];
  mobilePrimary?: boolean;
}

export const NAV_ITEMS: NavRouteItem[] = [
  { path: '/', label: 'Home', mobileLabel: 'Home', icon: 'home', roles: ['admin', 'worker', 'client'], mobilePrimary: true },
  { path: '/catalog', label: 'Catalog / Cart', mobileLabel: 'Catalog', icon: 'storefront', roles: ['admin', 'worker', 'client'], mobilePrimary: true },
  { path: '/orders', label: 'Orders', mobileLabel: 'Orders', icon: 'receipt_long', roles: ['admin', 'worker', 'client'], mobilePrimary: true },
  { path: '/restock', label: 'Restock & Products', mobileLabel: 'Restock', icon: 'inventory_2', roles: ['admin', 'worker'] },
  { path: '/dashboard', label: 'Dashboard', mobileLabel: 'Dashboard', icon: 'dashboard', roles: ['admin'], mobilePrimary: true },
  { path: '/kpi', label: 'KPI', mobileLabel: 'KPI', icon: 'analytics', roles: ['admin'] },
  { path: '/users', label: 'Users', mobileLabel: 'Users', icon: 'group', roles: ['admin'] },
  { path: '/approvals', label: 'Approvals', mobileLabel: 'Approvals', icon: 'fact_check', roles: ['admin'] },
  { path: '/settings', label: 'Settings', mobileLabel: 'Settings', icon: 'settings', roles: ['admin'] },
];

interface AppShellProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  currentUser: UserProfile;
  onSignOut: () => void;
  onOpenShare: () => void;
  onOpenInstall: () => void;
  showInstallButton: boolean;
  pendingApprovalsCount: number;
  cartCount: number;
  isOffline: boolean;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  currentPath,
  onNavigate,
  currentUser,
  onSignOut,
  onOpenShare,
  onOpenInstall,
  showInstallButton,
  pendingApprovalsCount,
  cartCount,
  isOffline,
  children,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(currentUser.role));
  const mobileNav =
    currentUser.role === 'admin'
      ? visibleNav.filter((i) => i.mobilePrimary)
      : visibleNav.slice(0, 4);

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface overflow-x-hidden">
      {/* TopBar */}
      <header className="sticky top-0 z-30 h-14 bg-surface-container-lowest border-b border-outline-variant px-3 sm:px-4 md:px-6 flex items-center justify-between gap-2 min-w-0">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="flex items-center gap-2 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
        >
          <div className="w-8 h-8 rounded bg-primary text-on-primary flex items-center justify-center font-headline text-label-lg shrink-0">
            OB
          </div>
          <span className="font-headline text-title-md text-on-surface tracking-tight whitespace-nowrap">
            ORA BAND
          </span>
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenShare}
            aria-label="Share App"
            className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low transition-colors whitespace-nowrap"
          >
            <Icon name="qr_code_2" className="text-[18px]" />
            <span className="font-label text-label-md hidden sm:inline">Share App</span>
          </button>

          {showInstallButton && (
            <button
              type="button"
              onClick={onOpenInstall}
              aria-label="Install app"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded bg-primary-soft text-on-primary-soft hover:bg-surface-container transition-colors whitespace-nowrap"
            >
              <Icon name="install_desktop" className="text-[18px]" />
              <span className="font-label text-label-md hidden sm:inline">Install app</span>
            </button>
          )}

          <div className="relative pl-1.5 sm:pl-2 border-l border-outline-variant">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="inline-flex items-center gap-1.5 sm:gap-2 min-h-[40px] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="w-8 h-8 rounded-full bg-primary text-on-primary flex items-center justify-center font-label text-label-md shrink-0">
                {getInitials(currentUser.name || currentUser.email)}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-primary-soft text-on-primary-soft font-label text-label-sm whitespace-nowrap">
                {displayRoleLabel(currentUser.role)}
              </span>
            </button>

            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setMenuOpen(false)}
                  aria-hidden="true"
                />
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-24px)] rounded-xl bg-surface-container-lowest border border-outline-variant shadow-lg p-2 z-50 flex flex-col gap-1"
                >
                  <div className="px-3 py-2 border-b border-outline-variant">
                    <p className="font-label text-label-md text-on-surface truncate">
                      {currentUser.name}
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant truncate">
                      {currentUser.email}
                    </p>
                    <p className="font-body text-body-sm text-primary mt-0.5">
                      Role: {displayRoleLabel(currentUser.role)}
                      {currentUser.assignedRegion ? ` · ${currentUser.assignedRegion}` : ''}
                    </p>
                  </div>
                  {visibleNav.some((item) => !mobileNav.some((m) => m.path === item.path)) && (
                    <div className="md:hidden py-1 border-b border-outline-variant flex flex-col gap-0.5">
                      {visibleNav
                        .filter((item) => !mobileNav.some((m) => m.path === item.path))
                        .map((item) => (
                          <button
                            key={item.path}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false);
                              onNavigate(item.path);
                            }}
                            className="w-full text-left px-3 py-2 rounded font-label text-label-md text-on-surface hover:bg-surface-container-low flex items-center justify-between gap-2 transition-colors"
                          >
                            <span className="flex items-center gap-2">
                              <Icon name={item.icon} className="text-[18px] text-on-surface-variant" />
                              <span>{item.label}</span>
                            </span>
                            {item.path === '/approvals' && pendingApprovalsCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm tabular-nums">
                                {pendingApprovalsCount}
                              </span>
                            )}
                          </button>
                        ))}
                    </div>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onSignOut();
                    }}
                    className="w-full text-left px-3 py-2 rounded font-label text-label-md text-error hover:bg-error-container flex items-center gap-2 transition-colors"
                  >
                    <Icon name="logout" className="text-[18px]" />
                    <span>Sign out</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <OfflineBanner visible={isOffline} />

      {/* Shell Body */}
      <div className="flex-1 flex min-w-0">
        {/* LeftNavRail (>=768px) */}
        <aside
          aria-label="Primary Navigation"
          className="hidden md:flex w-[240px] shrink-0 bg-surface-container-lowest border-r border-outline-variant p-3 flex-col gap-1 sticky top-14 min-h-[calc(100vh-3.5rem)] self-start"
        >
          {visibleNav.map((item) => {
            const isActive =
              item.path === '/'
                ? currentPath === '/'
                : currentPath.startsWith(item.path);
            return (
              <button
                key={item.path}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onNavigate(item.path)}
                className={`w-full flex items-center justify-between gap-2 min-h-[44px] px-3 py-2 rounded transition-colors ${
                  isActive
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon name={item.icon} className="text-[20px] shrink-0" />
                  <span className="font-label text-label-lg truncate">{item.label}</span>
                </span>
                {item.path === '/approvals' && pendingApprovalsCount > 0 && (
                  <span
                    className={`inline-flex items-center justify-center min-w-[22px] h-[20px] px-1.5 rounded-full font-label text-label-sm tabular-nums ${
                      isActive
                        ? 'bg-surface-container-lowest text-primary'
                        : 'bg-warning-container text-on-warning-container'
                    }`}
                  >
                    {pendingApprovalsCount}
                  </span>
                )}
                {item.path === '/catalog' && cartCount > 0 && (
                  <span
                    className={`inline-flex items-center justify-center min-w-[22px] h-[20px] px-1.5 rounded-full font-label text-label-sm tabular-nums ${
                      isActive
                        ? 'bg-surface-container-lowest text-primary'
                        : 'bg-primary-soft text-on-primary-soft'
                    }`}
                  >
                    {cartCount}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0 p-page-mobile md:p-page-desktop pb-24 md:pb-8">
          {children}
        </main>
      </div>

      {/* BottomNavBar (<768px) */}
      <nav
        aria-label="Mobile Navigation"
        className={`md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface-container-lowest border-t border-outline-variant px-2 py-1 grid gap-1 ${
          mobileNav.length === 3 ? 'grid-cols-3' : 'grid-cols-4'
        }`}
      >
        {mobileNav.map((item) => {
          const isActive =
            item.path === '/'
              ? currentPath === '/'
              : currentPath.startsWith(item.path);
          return (
            <button
              key={item.path}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onNavigate(item.path)}
              className={`flex flex-col items-center justify-center min-h-[48px] rounded transition-colors ${
                isActive ? 'text-primary bg-primary-soft' : 'text-on-surface-variant'
              }`}
            >
              <Icon name={item.icon} className="text-[20px]" />
              <span className="font-label text-label-sm">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
