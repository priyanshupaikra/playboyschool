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

export interface CollapsedNavItem {
  id: string;
  label: string;
  icon: string;
  active?: boolean;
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
  leftCollapsedItems?: CollapsedNavItem[];
  rightTitle?: string;
  rightBanner?: React.ReactNode;
  studioActions?: StudioAction[];
  rightExtra?: React.ReactNode;
  studioColumns?: 1 | 2;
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
  leftCollapsedItems,
  rightTitle = 'Studio',
  rightBanner,
  studioActions,
  rightExtra,
  studioColumns = 2,
  promptPlaceholder = 'Ask or run a quick action...',
  onPromptSubmit,
  sourceCountLabel,
  children,
}: NotebookShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, dark, setTheme, toggleDark } = useTheme();
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [railTooltip, setRailTooltip] = useState<{
    label: string;
    top: number;
    side: 'left' | 'right';
    x: number;
  } | null>(null);
  const [mobileDrawer, setMobileDrawer] = useState<null | 'left' | 'right'>(null);
  const [openMenu, setOpenMenu] = useState<null | 'portal' | 'settings' | 'apps' | 'avatar' | 'bell'>(null);
  const [usageModalOpen, setUsageModalOpen] = useState(false);
  const [userSettingsOpen, setUserSettingsOpen] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [promptText, setPromptText] = useState('');
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [schoolName, setSchoolName] = useState<string | null>(null);
  const [broadcasts, setBroadcasts] = useState<Array<{ id: string; title?: string; body?: string; sender_name?: string }>>([]);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const session = getSession();
    if (session.fullName) {
      setDisplayName(session.fullName);
    }
    if (session.token) {
      apiFetch<{ user?: { fullName?: string }; organization_name?: string | null }>('/me')
        .then((me) => {
          if (me?.user?.fullName) {
            setDisplayName(me.user.fullName);
            setSession({ fullName: me.user.fullName });
          }
          if (me?.organization_name) {
            setSchoolName(me.organization_name);
          }
        })
        .catch(() => undefined);
    }
    if (session.token) {
      apiFetch<{ broadcasts: Array<{ id: string; title?: string; body?: string; sender_name?: string }> }>('/broadcasts')
        .then((res) => setBroadcasts(res.broadcasts ?? []))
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
    <div className="flex min-h-screen flex-col bg-gemini-bg text-gemini-text lg:h-screen lg:overflow-hidden">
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

          {roleBadge !== 'Super Admin' && (
            <span className="max-w-[160px] truncate rounded-full bg-gemini-surface px-3 py-1.5 text-xs font-medium text-gemini-text sm:max-w-none sm:px-3.5 sm:text-sm">
              {schoolName || portalName}
            </span>
          )}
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

          {/* In-App Notification Bell */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'bell' ? null : 'bell'))}
              className="relative flex h-9 w-9 items-center justify-center rounded-full text-gemini-muted transition hover:bg-gemini-hover"
              aria-label="Notifications"
            >
              <Icon name="notifications" size={20} />
              {broadcasts.length > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-gemini-primary" />
              )}
            </button>
            {openMenu === 'bell' && (
              <div className="absolute right-0 mt-2 max-h-80 w-72 overflow-y-auto rounded-3xl border border-gemini-border bg-gemini-elevated p-3 shadow-lg">
                <div className="mb-2 text-xs font-medium text-gemini-muted">Notifications</div>
                {broadcasts.length === 0 ? (
                  <div className="py-4 text-center text-xs text-gemini-muted">No announcements yet.</div>
                ) : (
                  <div className="space-y-2">
                    {broadcasts.slice(0, 6).map((b) => (
                      <div key={b.id} className="rounded-2xl bg-gemini-surface p-3 text-xs">
                        <div className="font-medium text-gemini-text">{b.title || 'Announcement'}</div>
                        <div className="mt-0.5 text-gemini-muted">{b.body}</div>
                        {b.sender_name && (
                          <div className="mt-1 text-[10px] text-gemini-muted">From {b.sender_name}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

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
                    setUserSettingsOpen(true);
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-sm hover:bg-gemini-hover"
                >
                  <Icon name="tune" size={18} />
                  <span>User Settings</span>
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
                  onClick={() => {
                    setUserSettingsOpen(true);
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-sm hover:bg-gemini-hover"
                >
                  <Icon name="tune" size={18} />
                  <span>User Settings</span>
                </button>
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
      <div className="mx-auto flex w-full max-w-[1600px] flex-1 gap-4 px-3 pb-4 pt-1 sm:px-4 md:px-6 lg:min-h-0 lg:overflow-hidden">
        {/* Desktop Left Rail */}
        {leftRail && (
          <aside
            className={`hidden flex-col rounded-3xl bg-gemini-surface transition-all lg:flex lg:min-h-0 ${
              leftOpen ? 'w-72 p-4' : 'w-16 items-center p-2.5'
            }`}
          >
            <div className={`mb-3 flex w-full shrink-0 items-center ${leftOpen ? 'justify-between' : 'justify-center'}`}>
              {leftOpen && <h2 className="text-sm font-medium text-gemini-text">{leftTitle}</h2>}
              <button
                type="button"
                onClick={() => {
                  setLeftOpen((v) => !v);
                  setRailTooltip(null);
                }}
                onMouseEnter={(e) => {
                  if (leftOpen) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  setRailTooltip({ label: `Expand ${leftTitle}`, top: rect.top + rect.height / 2, side: 'left', x: rect.right + 10 });
                }}
                onMouseLeave={() => setRailTooltip(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-gemini-muted hover:bg-gemini-hover"
                aria-label="Toggle left panel"
              >
                <Icon name="dock_to_right" size={18} />
              </button>
            </div>
            {leftOpen ? (
              <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden pr-1.5">{leftRail}</div>
            ) : (
              leftCollapsedItems && (
                <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-1.5 overflow-y-auto overflow-x-hidden py-1">
                  {leftCollapsedItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={item.onClick}
                      onMouseEnter={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setRailTooltip({ label: item.label, top: rect.top + rect.height / 2, side: 'left', x: rect.right + 10 });
                      }}
                      onMouseLeave={() => setRailTooltip(null)}
                      aria-label={item.label}
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition ${
                        item.active
                          ? 'bg-gemini-pill text-gemini-pillText'
                          : 'text-gemini-text hover:bg-gemini-hover'
                      }`}
                    >
                      <Icon name={item.icon} size={19} />
                    </button>
                  ))}
                </div>
              )
            )}
          </aside>
        )}

        {/* Center Canvas */}
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-3xl border border-gemini-border bg-gemini-bg lg:min-h-0">
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-3.5 sm:p-5 md:p-6">{children}</div>

          {onPromptSubmit && (
            <form onSubmit={handlePrompt} className="px-3.5 pb-3.5 pt-2 sm:px-5 sm:pb-5 md:px-6 md:pb-6">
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
            className={`hidden flex-col rounded-3xl bg-gemini-surface transition-all xl:flex xl:min-h-0 ${
              rightOpen ? (studioColumns === 1 ? 'w-64 p-4' : 'w-80 p-4') : 'w-16 items-center p-2.5'
            }`}
          >
            <div className={`mb-3 flex w-full shrink-0 items-center ${rightOpen ? 'justify-between' : 'justify-center'}`}>
              {rightOpen && <h2 className="text-sm font-medium text-gemini-text">{rightTitle}</h2>}
              <button
                type="button"
                onClick={() => {
                  setRightOpen((v) => !v);
                  setRailTooltip(null);
                }}
                onMouseEnter={(e) => {
                  if (rightOpen) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  setRailTooltip({
                    label: `Expand ${rightTitle}`,
                    top: rect.top + rect.height / 2,
                    side: 'right',
                    x: window.innerWidth - rect.left + 10,
                  });
                }}
                onMouseLeave={() => setRailTooltip(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-gemini-muted hover:bg-gemini-hover"
                aria-label="Toggle studio panel"
              >
                <Icon name="dock_to_left" size={18} />
              </button>
            </div>
            {rightOpen ? (
              <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overflow-x-hidden pr-1.5">
                {rightBanner}
                {studioActions && (
                  <div className={studioColumns === 1 ? 'grid grid-cols-1 gap-2' : 'grid grid-cols-2 gap-2.5'}>
                    {studioActions.map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        onClick={act.onClick}
                        className={
                          studioColumns === 1
                            ? 'flex items-center justify-between gap-2.5 rounded-2xl border border-gemini-border bg-gemini-elevated px-3.5 py-2.5 text-left transition hover:bg-gemini-hover'
                            : 'flex flex-col items-start gap-1.5 rounded-2xl border border-gemini-border bg-gemini-elevated p-3 text-left transition hover:bg-gemini-hover'
                        }
                      >
                        {studioColumns === 1 ? (
                          <>
                            <span className="flex items-center gap-2.5">
                              <Icon
                                name={act.icon}
                                size={18}
                                className={act.iconColor || 'text-gemini-primary'}
                              />
                              <span className="text-xs font-medium text-gemini-text">{act.label}</span>
                            </span>
                            {act.badge && (
                              <span className="rounded-full bg-gemini-pill px-2 py-0.5 text-[10px] font-medium text-gemini-pillText">
                                {act.badge}
                              </span>
                            )}
                          </>
                        ) : (
                          <>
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
                          </>
                        )}
                      </button>
                    ))}
                  </div>
                )}
                {rightExtra}
              </div>
            ) : (
              studioActions && (
                <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-2 overflow-y-auto overflow-x-hidden py-1">
                  {studioActions.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      onClick={act.onClick}
                      onMouseEnter={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setRailTooltip({
                          label: act.label,
                          top: rect.top + rect.height / 2,
                          side: 'right',
                          x: window.innerWidth - rect.left + 10,
                        });
                      }}
                      onMouseLeave={() => setRailTooltip(null)}
                      aria-label={act.label}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-gemini-border bg-gemini-elevated transition hover:bg-gemini-hover"
                    >
                      <Icon
                        name={act.icon}
                        size={18}
                        className={act.iconColor || 'text-gemini-primary'}
                      />
                    </button>
                  ))}
                </div>
              )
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
                    <div className={studioColumns === 1 ? 'grid grid-cols-1 gap-2' : 'grid grid-cols-2 gap-2.5'}>
                      {studioActions.map((act) => (
                        <button
                          key={act.id}
                          type="button"
                          onClick={act.onClick}
                          className={
                            studioColumns === 1
                              ? 'flex items-center gap-2.5 rounded-2xl border border-gemini-border bg-gemini-elevated px-3.5 py-2.5 text-left'
                              : 'flex flex-col items-start gap-1.5 rounded-2xl border border-gemini-border bg-gemini-elevated p-3 text-left'
                          }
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

      {/* User Settings Modal */}
      {userSettingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-4xl bg-gemini-elevated p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">User Settings</h3>
              <button
                type="button"
                onClick={() => setUserSettingsOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-surface hover:bg-gemini-hover"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="mt-5 space-y-5">
              <div>
                <div className="text-xs font-medium text-gemini-muted">Appearance</div>
                <div className="mt-2 grid grid-cols-3 gap-1.5 rounded-full bg-gemini-surface p-1">
                  {(
                    [
                      { id: 'light', label: 'Light', icon: 'light_mode' },
                      { id: 'dark', label: 'Dark', icon: 'dark_mode' },
                      { id: 'system', label: 'System', icon: 'contrast' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTheme(opt.id)}
                      className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-full text-xs font-medium transition ${
                        theme === opt.id
                          ? 'bg-gemini-pill text-gemini-pillText shadow-sm'
                          : 'text-gemini-muted hover:text-gemini-text'
                      }`}
                    >
                      <Icon name={opt.icon} size={16} />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-gemini-surface p-4">
                <div>
                  <div className="text-sm font-medium">Notifications</div>
                  <div className="text-xs text-gemini-muted">Receive updates & alerts</div>
                </div>
                <button
                  type="button"
                  onClick={() => setNotificationsEnabled((v) => !v)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                    notificationsEnabled
                      ? 'bg-gemini-pill text-gemini-pillText'
                      : 'bg-gemini-elevated text-gemini-muted'
                  }`}
                >
                  {notificationsEnabled ? 'On' : 'Off'}
                </button>
              </div>

              <div className="rounded-2xl bg-gemini-surface p-4 text-xs">
                <div className="text-gemini-muted">Signed in as</div>
                <div className="mt-1 text-sm font-medium text-gemini-text">
                  {displayName || roleBadge}
                </div>
                <div className="text-gemini-muted">{roleBadge}</div>
              </div>
            </div>
          </div>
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

      {/* Floating Hover Tooltip for Collapsed Icon Rails */}
      {railTooltip && (
        <div
          style={{
            top: railTooltip.top,
            ...(railTooltip.side === 'left' ? { left: railTooltip.x } : { right: railTooltip.x }),
          }}
          className="pointer-events-none fixed z-50 -translate-y-1/2 whitespace-nowrap rounded-full border border-gemini-border bg-gemini-elevated px-3 py-1.5 text-xs font-medium text-gemini-text shadow-lg"
        >
          {railTooltip.label}
        </div>
      )}
    </div>
  );
}
