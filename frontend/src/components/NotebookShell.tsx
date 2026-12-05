'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import React, { useEffect, useRef, useState } from 'react';
import { apiFetch, getSession, setSession } from '../lib/api';
import { Icon } from './Icon';
import { useTheme } from './Providers';

export interface StudioAction {
  id: string;
  label: string;
  icon: string;
  iconColor?: string;
  badge?: string;
  onClick?: () => void;
}

interface NotebookShellProps {
  portalName: string;
  roleBadge: string;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  viewMode?: 'grid' | 'list';
  onViewModeChange?: (mode: 'grid' | 'list') => void;
  leftTitle?: string;
  leftRail?: React.ReactNode;
  rightTitle?: string;
  rightBanner?: React.ReactNode;
  studioActions?: StudioAction[];
  rightExtra?: React.ReactNode;
  promptPlaceholder?: string;
  onPromptSubmit?: (text: string) => void;
  sourceCountLabel?: string;
  children: React.ReactNode;
}

const PORTALS = [
  { href: '/', label: 'All Portals', icon: 'dashboard', desc: 'Portal Launcher' },
  { href: '/admin', label: 'Admin Portal', icon: 'admin_panel_settings', desc: 'Director & Billing' },
  { href: '/teacher', label: 'Teacher & Staff', icon: 'school', desc: 'Classroom Floor' },
  { href: '/family', label: 'Family Portal', icon: 'family_restroom', desc: 'Parent & Student' },
  { href: '/kiosk', label: 'Front-Desk Kiosk', icon: 'qr_code_scanner', desc: 'Check-In / Out' },
];

export function NotebookShell({
  portalName,
  roleBadge,
  searchPlaceholder = 'Search...',
  searchValue = '',
  onSearchChange,
  viewMode = 'grid',
  onViewModeChange,
  leftTitle = 'Sources',
  leftRail,
  rightTitle = 'Studio',
  rightBanner,
  studioActions,
  rightExtra,
  promptPlaceholder = 'Ask or run a quick action...',
  onPromptSubmit,
  sourceCountLabel,
  children,
}: NotebookShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { dark, toggleDark } = useTheme();
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [mobileDrawer, setMobileDrawer] = useState<null | 'left' | 'right'>(null);
  const [openMenu, setOpenMenu] = useState<null | 'portal' | 'settings' | 'apps' | 'avatar'>(null);
  const [usageModalOpen, setUsageModalOpen] = useState(false);
  const [promptText, setPromptText] = useState('');
  const [displayName, setDisplayName] = useState<string | null>(null);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const session = getSession();
    if (session.fullName) {
      setDisplayName(session.fullName);
    } else if (session.token) {
      apiFetch<{ user?: { fullName?: string } }>('/me')
        .then((me) => {
          if (me?.user?.fullName) {
            setDisplayName(me.user.fullName);
            setSession({ fullName: me.user.fullName });
          }
        })
        .catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    const visiblePortals =
    roleBadge === 'Admin'
      ? PORTALS.filter((p) => p.href === '/admin' || p.href === '/kiosk')
      : roleBadge === 'Teacher' || roleBadge === 'Staff'
        ? PORTALS.filter((p) => p.href === '/teacher' || p.href === '/kiosk')
        : roleBadge === 'Parent'
          ? PORTALS.filter((p) => p.href === '/family')
          : PORTALS;

  return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleLogout = () => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('xorbay_session');
    }
    setOpenMenu(null);
    router.push('/login');
  };

  const hasRightPanel = Boolean(studioActions || rightExtra || rightBanner);

  const handlePrompt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptText.trim() || !onPromptSubmit) return;
    onPromptSubmit(promptText.trim());
    setPromptText('');
  };

  const initials = displayName
    ? displayName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? '')
        .join('')
    : 'XP';

  const portalHome =
    roleBadge === 'Super Admin'
      ? '/super-admin'
      : roleBadge === 'Admin'
        ? '/admin'
        : roleBadge === 'Teacher' || roleBadge === 'Staff'
          ? '/teacher'
          : roleBadge === 'Parent'
            ? '/family'
            : '/login';

  return (
    <div className="flex min-h-screen flex-col bg-gemini-bg text-gemini-text">
      {/* Top Gemini NotebookLM Header */}
      <header ref={headerRef} className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 bg-gemini-bg/95 px-3 backdrop-blur-sm sm:gap-3 sm:px-4 md:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Link href={portalHome} className="flex shrink-0 items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-surface">
              <Icon name="graphic_eq" className="text-gemini-primary" size={22} />
            </span>
            <span className="google-sans-flex hidden text-lg font-medium tracking-tight sm:inline">
              Xorbay Play
            </span>
          </Link>

          <span className="max-w-[160px] truncate rounded-full bg-gemini-surface px-3 py-1.5 text-xs font-medium text-gemini-text sm:max-w-none sm:px-3.5 sm:text-sm">
            {displayName || portalName}
          </span>
        </div>

        {/* Center Pill Search (Desktop/Tablet) */}
        {onSearchChange && (
          <div className="hidden max-w-md flex-1 md:block">
            <div className="flex items-center gap-2.5 rounded-full border border-gemini-border bg-gemini-surfaceAlt px-4 py-2 focus-within:border-gemini-primary">
              <Icon name="search" className="text-gemini-muted" size={18} />
              <input
                type="text"
                value={searchValue}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent text-sm text-gemini-text placeholder:text-gemini-muted focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {onViewModeChange && (
            <div className="hidden items-center rounded-full border border-gemini-border bg-gemini-surfaceAlt p-0.5 sm:flex">
              <button
                type="button"
                onClick={() => onViewModeChange('grid')}
                className={`flex h-8 w-9 items-center justify-center rounded-full transition ${
                  viewMode === 'grid' ? 'bg-gemini-elevated shadow-sm' : 'text-gemini-muted'
                }`}
                aria-label="Grid view"
              >
                <Icon name="grid_view" size={18} />
              </button>
              <button
                type="button"
                onClick={() => onViewModeChange('list')}
                className={`flex h-8 w-9 items-center justify-center rounded-full transition ${
                  viewMode === 'list' ? 'bg-gemini-elevated shadow-sm' : 'text-gemini-muted'
                }`}
                aria-label="List view"
              >
                <Icon name="view_list" size={18} />
              </button>
            </div>
          )}

          {/* Settings Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'settings' ? null : 'settings'))}
              className="flex h-9 w-9 items-center justify-center rounded-full text-gemini-muted transition hover:bg-gemini-hover"
              aria-label="Settings"
            >
              <Icon name="settings" size={20} />
            </button>

            {openMenu === 'settings' && (
              <div className="absolute right-0 mt-2 w-64 rounded-3xl border border-gemini-border bg-gemini-elevated p-2 shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    toggleDark();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center justify-between rounded-2xl px-3 py-2.5 text-sm hover:bg-gemini-hover"
                >
                  <span className="flex items-center gap-3">
                    <Icon name={dark ? 'light_mode' : 'dark_mode'} size={18} />
                    <span>{dark ? 'Light mode' : 'Dark mode'}</span>
                  </span>
                  <Icon name="chevron_right" size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUsageModalOpen(true);
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-sm hover:bg-gemini-hover"
                >
                  <Icon name="donut_large" size={18} />
                  <span>System Status</span>
                </button>
                <Link
                  href="/kiosk"
                  onClick={() => setOpenMenu(null)}
                  className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-sm hover:bg-gemini-hover"
                >
                  <Icon name="qr_code_scanner" size={18} />
                  <span>Open Front-Desk Kiosk</span>
                </Link>
              </div>
            )}
          </div>

          <span className="hidden rounded-lg border border-gemini-border bg-gemini-surface px-2.5 py-1 text-xs font-medium sm:inline-block">
            {roleBadge}
          </span>

          {/* User Avatar Ring & Account Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'avatar' ? null : 'avatar'))}
              className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-gemini-primary bg-gemini-pill text-xs font-semibold text-gemini-pillText transition hover:opacity-90 sm:h-9 sm:w-9"
              aria-label="Account menu"
            >
              {initials}
            </button>
            {openMenu === 'avatar' && (
              <div className="absolute right-0 mt-2 w-56 rounded-3xl border border-gemini-border bg-gemini-elevated p-2 shadow-lg">
                <div className="px-3 py-2 text-xs text-gemini-muted">
                  <div className="font-medium text-gemini-text">{displayName || roleBadge}</div>
                  <div>{roleBadge}</div>
                </div>
                <div className="my-1 border-t border-gemini-border" />
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-sm text-allergy hover:bg-gemini-hover"
                >
                  <Icon name="logout" size={18} />
                  <span>Log out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Search & Drawer Toggles (< xl) */}
      {(onSearchChange || leftRail || hasRightPanel) && (
        <div className="flex flex-col gap-2 px-3 pb-2 md:px-6 xl:hidden">
          {onSearchChange && (
            <div className="flex items-center gap-2 rounded-full border border-gemini-border bg-gemini-surfaceAlt px-3.5 py-2 md:hidden">
              <Icon name="search" className="text-gemini-muted" size={18} />
              <input
                type="text"
                value={searchValue}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent text-sm text-gemini-text placeholder:text-gemini-muted focus:outline-none"
              />
            </div>
          )}

          {(leftRail || hasRightPanel) && (
            <div className="flex items-center gap-2">
              {leftRail && (
                <button
                  type="button"
                  onClick={() => setMobileDrawer('left')}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-gemini-surface px-3 py-2 text-xs font-medium hover:bg-gemini-hover lg:hidden"
                >
                  <Icon name="menu_open" size={16} />
                  <span>{leftTitle}</span>
                </button>
              )}
              {hasRightPanel && (
                <button
                  type="button"
                  onClick={() => setMobileDrawer('right')}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-gemini-surface px-3 py-2 text-xs font-medium hover:bg-gemini-hover xl:hidden"
                >
                  <Icon name="auto_awesome" size={16} className="text-gemini-primary" />
                  <span>{rightTitle}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main 3-Column NotebookLM Workspace */}
      <div className="mx-auto flex w-full max-w-[1600px] flex-1 gap-4 px-3 pb-4 pt-1 sm:px-4 md:px-6">
        {/* Desktop Left Rail */}
        {leftRail && (
          <aside
            className={`hidden flex-col rounded-3xl bg-gemini-surface transition-all lg:flex ${
              leftOpen ? 'w-72 p-4' : 'w-14 items-center p-2'
            }`}
          >
            <div className="mb-3 flex w-full items-center justify-between">
              {leftOpen && <h2 className="text-sm font-medium text-gemini-text">{leftTitle}</h2>}
              <button
                type="button"
                onClick={() => setLeftOpen((v) => !v)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-gemini-muted hover:bg-gemini-hover"
                aria-label="Toggle left panel"
              >
                <Icon name="dock_to_right" size={18} />
              </button>
            </div>
            {leftOpen && <div className="flex-1 overflow-y-auto">{leftRail}</div>}
          </aside>
        )}

        {/* Center Canvas */}
        <main className="flex min-w-0 flex-1 flex-col rounded-3xl border border-gemini-border bg-gemini-bg p-3.5 sm:p-5 md:p-6">
          <div className="flex-1 overflow-y-auto">{children}</div>

          {onPromptSubmit && (
            <form onSubmit={handlePrompt} className="mt-4 pt-2">
              <div className="mx-auto flex max-w-3xl items-center gap-2.5 rounded-full border border-gemini-border bg-gemini-surfaceAlt px-3.5 py-2 shadow-sm focus-within:border-gemini-primary sm:gap-3 sm:px-4 sm:py-2.5">
                <Icon name="tune" className="text-gemini-muted" size={18} />
                <input
                  type="text"
                  value={promptText}
                  onChange={(e) => setPromptText(e.target.value)}
                  placeholder={promptPlaceholder}
                  className="min-w-0 flex-1 bg-transparent text-sm text-gemini-text placeholder:text-gemini-muted focus:outline-none"
                />
                {sourceCountLabel && (
                  <span className="hidden text-xs text-gemini-muted sm:inline">
                    {sourceCountLabel}
                  </span>
                )}
                <button
                  type="submit"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gemini-hover text-gemini-text transition hover:bg-gemini-pill hover:text-gemini-pillText"
                  aria-label="Submit"
                >
                  <Icon name="arrow_upward" size={18} />
                </button>
              </div>
              <p className="mt-2 text-center text-[11px] text-gemini-muted">
                Xorbay Play
              </p>
            </form>
          )}
        </main>

        {/* Desktop Right Studio Rail */}
        {hasRightPanel && (
          <aside
            className={`hidden flex-col rounded-3xl bg-gemini-surface transition-all xl:flex ${
              rightOpen ? 'w-80 p-4' : 'w-14 items-center p-2'
            }`}
          >
            <div className="mb-3 flex w-full items-center justify-between">
              {rightOpen && <h2 className="text-sm font-medium text-gemini-text">{rightTitle}</h2>}
              <button
                type="button"
                onClick={() => setRightOpen((v) => !v)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-gemini-muted hover:bg-gemini-hover"
                aria-label="Toggle studio panel"
              >
                <Icon name="dock_to_left" size={18} />
              </button>
            </div>
            {rightOpen && (
              <div className="flex flex-1 flex-col gap-3 overflow-y-auto">
                {rightBanner}
                {studioActions && (
                  <div className="grid grid-cols-2 gap-2.5">
                    {studioActions.map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        onClick={act.onClick}
                        className="flex flex-col items-start gap-1.5 rounded-2xl border border-gemini-border bg-gemini-elevated p-3 text-left transition hover:bg-gemini-hover"
                      >
                        <div className="flex w-full items-center justify-between">
                          <Icon
                            name={act.icon}
                            size={18}
                            className={act.iconColor || 'text-gemini-primary'}
                          />
                          {act.badge && (
                            <span className="rounded-full bg-gemini-pill px-2 py-0.5 text-[10px] font-medium text-gemini-pillText">
                              {act.badge}
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-medium text-gemini-text">{act.label}</span>
                      </button>
                    ))}
                  </div>
                )}
                {rightExtra}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Mobile Slide-Over Drawer for Sources / Studio */}
      {mobileDrawer && (
        <div className="fixed inset-0 z-50 flex bg-black/40 xl:hidden">
          <div
            className={`flex h-full w-80 max-w-[85vw] flex-col bg-gemini-surface p-4 shadow-xl ${
              mobileDrawer === 'right' ? 'ml-auto' : ''
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-medium">
                {mobileDrawer === 'left' ? leftTitle : rightTitle}
              </h2>
              <button
                type="button"
                onClick={() => setMobileDrawer(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-elevated"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <div
              className="flex-1 space-y-3 overflow-y-auto"
              onClick={() => setMobileDrawer(null)}
            >
              {mobileDrawer === 'left' ? (
                leftRail
              ) : (
                <>
                  {rightBanner}
                  {studioActions && (
                    <div className="grid grid-cols-2 gap-2.5">
                      {studioActions.map((act) => (
                        <button
                          key={act.id}
                          type="button"
                          onClick={act.onClick}
                          className="flex flex-col items-start gap-1.5 rounded-2xl border border-gemini-border bg-gemini-elevated p-3 text-left"
                        >
                          <Icon
                            name={act.icon}
                            size={18}
                            className={act.iconColor || 'text-gemini-primary'}
                          />
                          <span className="text-xs font-medium">{act.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {rightExtra}
                </>
              )}
            </div>
          </div>
          <div className="flex-1" onClick={() => setMobileDrawer(null)} />
        </div>
      )}

      {/* Usage & Limits Modal (NotebookLM Style) */}
      {usageModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-4xl bg-gemini-elevated p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">Xorbay Play Status</h3>
              <button
                type="button"
                onClick={() => setUsageModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-surface hover:bg-gemini-hover"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <p className="mt-2 text-xs text-gemini-muted">
              System health and sync status for your school.
            </p>
            <div className="mt-4 space-y-3">
              <div className="rounded-2xl bg-gemini-surface p-4">
                <div className="flex justify-between text-sm font-medium">
                  <span>System Status</span>
                  <span className="text-xs text-success">Online</span>
                </div>
                <div className="mt-2 h-2 w-full rounded-full bg-gemini-pill">
                  <div className="h-2 w-full rounded-full bg-gemini-primary" />
                </div>
              </div>
              <div className="rounded-2xl bg-gemini-surface p-4">
                <div className="flex justify-between text-sm font-medium">
                  <span>Pending Updates</span>
                  <span className="text-xs">All saved</span>
                </div>
                <div className="mt-2 h-2 w-full rounded-full bg-gemini-pill">
                  <div className="h-2 w-1/12 rounded-full bg-gemini-primary" />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
