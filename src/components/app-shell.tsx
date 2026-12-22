"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Role } from "@prisma/client";
import {
  Bell,
  ChevronsLeft,
  ChevronsRight,
  CircleHelp,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { EscapeBackButton } from "@/components/escape-back";
import { BRAND_NAME, BRAND_TAGLINE } from "@/lib/brand";
import { navFor, quickNewFor } from "@/components/nav-items";
import type { NavBrand } from "@/lib/divisions";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/server/auth-actions";
import { isSuperAdmin, roleLabel, type Access } from "@/lib/permissions";

export type ShellAlert = { label: string; count: number; href: string };

const COLLAPSE_KEY = "yatharth-sidebar-collapsed";
const THEME_KEY = "yatharth-theme";
const PREFS_EVENT = "yatharth-prefs";

/** Subscribe to our own preference changes (this tab) and storage changes (other tabs). */
function subscribePrefs(onChange: () => void) {
  window.addEventListener(PREFS_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(PREFS_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readFlag(key: string, on: string) {
  try {
    return window.localStorage.getItem(key) === on;
  } catch {
    return false;
  }
}

function writeFlag(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(PREFS_EVENT));
}

function subscribeDesktop(onChange: () => void) {
  const mq = window.matchMedia("(min-width: 1024px)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Small click-to-open menu that closes on outside click or Esc. */
function Dropdown({
  button,
  children,
  label,
  width = "w-64",
}: {
  button: React.ReactNode;
  children: (close: () => void) => React.ReactNode;
  label: string;
  width?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
        className="block rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-saffron/40"
      >
        {button}
      </button>
      {open ? (
        <div
          role="menu"
          className={cn(
            "absolute right-0 top-full z-40 mt-2 rounded-2xl border border-line bg-card p-2 shadow-[0_12px_32px_rgba(15,17,21,0.14)]",
            width,
          )}
        >
          {children(() => setOpen(false))}
        </div>
      ) : null}
    </div>
  );
}

const iconButton =
  "grid size-11 place-items-center rounded-full text-ink transition hover:bg-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-saffron/40";

const menuRow = "flex min-h-11 items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink hover:bg-soft";

function TopBar({
  user,
  alerts,
  onMenu,
}: {
  user: { name: string; email: string; role: Role; access: Access };
  alerts: ShellAlert[];
  onMenu: () => void;
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const dark = useSyncExternalStore(
    subscribePrefs,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );
  const searchRef = useRef<HTMLInputElement>(null);
  const live = alerts.filter((a) => a.count > 0);
  const alertCount = live.reduce((s, a) => s + a.count, 0);
  const quick = quickNewFor(user);

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

  function toggleTheme() {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    writeFlag(THEME_KEY, next ? "dark" : "light");
  }

  return (
    <div className="no-print sticky top-0 z-30 -mx-4 mb-4 flex items-center justify-between gap-2 bg-bg/85 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:gap-4 lg:px-8 lg:pb-4 lg:pt-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onMenu}
          className={cn(iconButton, "border border-line bg-card lg:hidden")}
          aria-label="Open menu"
          title="Menu"
        >
          <Menu size={20} />
        </button>
        <EscapeBackButton className="hidden rounded-full border border-line bg-card px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted hover:bg-soft hover:text-ink lg:inline-block" />
      </div>
      <div className="flex min-w-0 items-center gap-2 lg:gap-3">
        <div className="flex items-center gap-1 rounded-full border border-line bg-card p-1">
          {searchOpen ? (
            <form action="/search" className="relative">
              <Search size={15} className="pointer-events-none absolute left-3 top-2.5 text-muted" />
              <input
                ref={searchRef}
                name="q"
                placeholder="Invoice, party, SKU"
                aria-label="Search"
                onBlur={(e) => {
                  if (!e.currentTarget.value) setSearchOpen(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setSearchOpen(false);
                  }
                }}
                className="w-40 rounded-full bg-soft py-2.5 pl-9 pr-3 text-base text-ink outline-none placeholder:text-muted sm:w-56 sm:text-sm"
              />
            </form>
          ) : (
            <button type="button" className={iconButton} aria-label="Search" title="Search" onClick={() => setSearchOpen(true)}>
              <Search size={18} />
            </button>
          )}
          <button
            type="button"
            className={iconButton}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            title={dark ? "Light mode" : "Dark mode"}
            onClick={toggleTheme}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <Dropdown
            label="Alerts"
            width="w-72"
            button={
              <span className={cn(iconButton, "relative")}>
                <Bell size={18} />
                {alertCount > 0 ? (
                  <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1 text-[10px] font-bold text-white">
                    {alertCount > 99 ? "99+" : alertCount}
                  </span>
                ) : null}
              </span>
            }
          >
            {(close) => (
              <div>
                <p className="px-3 pb-2 pt-1 text-xs font-semibold uppercase tracking-wide text-muted">Needs attention</p>
                {live.length === 0 ? (
                  <p className="px-3 py-3 text-sm text-muted">Nothing needs attention right now.</p>
                ) : (
                  live.map((a) => (
                    <Link key={a.label} href={a.href} onClick={close} role="menuitem" className={cn(menuRow, "justify-between")}>
                      <span>{a.label}</span>
                      <span className="rounded-full bg-tint-peach px-2 py-0.5 text-xs font-bold text-accent-peach">{a.count}</span>
                    </Link>
                  ))
                )}
              </div>
            )}
          </Dropdown>
        </div>
        {quick.length > 0 ? (
          <Dropdown
            label="Create new"
            width="w-56"
            button={
              <span className="inline-flex min-h-11 items-center gap-2 rounded-full bg-ink px-3.5 text-sm font-semibold text-card hover:opacity-90 sm:px-5">
                <Plus size={16} /> <span className="hidden sm:inline">New</span>
              </span>
            }
          >
            {(close) =>
              quick.map((q) => (
                <Link key={q.href} href={q.href} onClick={close} role="menuitem" className={menuRow}>
                  {q.label}
                </Link>
              ))
            }
          </Dropdown>
        ) : null}
        <Dropdown
          label="Account"
          width="w-60"
          button={
            <span className="flex items-center gap-3 rounded-full border border-line bg-card p-1 text-left hover:bg-soft sm:pr-4">
              <span className="grid size-10 place-items-center rounded-full bg-tint-lavender text-xs font-bold text-accent-lavender">
                {initials(user.name || user.email)}
              </span>
              <span className="hidden leading-tight sm:block">
                <span className="block max-w-36 truncate text-sm font-semibold text-ink">{user.name || user.email}</span>
                <span className="block text-xs text-muted">{roleLabel(user.role)}</span>
              </span>
            </span>
          }
        >
          {(close) => (
            <div>
              <div className="px-3 pb-2 pt-1">
                <div className="truncate text-sm font-semibold text-ink">{user.name}</div>
                <div className="truncate text-xs text-muted">{user.email}</div>
              </div>
              {isSuperAdmin(user) ? (
                <Link href="/settings" onClick={close} role="menuitem" className={menuRow}>
                  <Settings size={15} /> Settings
                </Link>
              ) : null}
              <Link href="/help" onClick={close} role="menuitem" className={menuRow}>
                <CircleHelp size={15} /> Help
              </Link>
              <form action={logoutAction}>
                <button role="menuitem" className={cn(menuRow, "w-full text-left font-semibold text-bad")}>
                  <LogOut size={15} /> Sign out
                </button>
              </form>
            </div>
          )}
        </Dropdown>
      </div>
    </div>
  );
}

export function AppShell({
  children,
  companyName,
  user,
  brands = [],
  alerts = [],
}: {
  children: React.ReactNode;
  companyName: string;
  user: { name: string; email: string; role: Role; access: Access };
  brands?: NavBrand[];
  alerts?: ShellAlert[];
}) {
  const pathname = usePathname();
  const groups = useMemo(() => navFor(user, brands), [user, brands]);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const collapsedPref = useSyncExternalStore(subscribePrefs, () => readFlag(COLLAPSE_KEY, "1"), () => false);
  const desktop = useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => true,
  );
  // The drawer remembers the page it was opened on, so it closes by itself after navigating.
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawerOpen = !desktop && drawerPath === pathname;
  const closeDrawer = () => setDrawerPath(null);
  // The icon-only rail is a desktop option; the phone drawer always shows labels.
  const collapsed = collapsedPref && desktop;

  useEffect(() => {
    if (!drawerOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setDrawerPath(null);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  function toggleCollapsed() {
    if (!desktop) {
      closeDrawer();
      return;
    }
    writeFlag(COLLAPSE_KEY, collapsedPref ? "0" : "1");
  }

  const showCompany = companyName && companyName !== `${BRAND_NAME} ${BRAND_TAGLINE}`;

  return (
    <div className="min-h-screen bg-bg">
      {drawerOpen ? (
        <div className="fixed inset-0 z-40 bg-ink/40 lg:hidden" aria-hidden="true" onClick={closeDrawer} />
      ) : null}
      <aside
        className={cn(
          "no-print fixed inset-y-0 left-0 z-50 flex w-[min(18rem,85vw)] flex-col rounded-r-3xl border border-line bg-card pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] transition-[transform,width] duration-200",
          "lg:inset-y-3 lg:left-3 lg:z-20 lg:translate-x-0 lg:rounded-3xl lg:pb-0 lg:pt-0",
          drawerOpen ? "translate-x-0 shadow-2xl" : "-translate-x-[110%]",
          collapsed ? "lg:w-20" : "lg:w-72",
        )}
        aria-label="Main menu"
      >
        <div className={cn("flex items-center gap-2 pb-2 pt-5", collapsed ? "flex-col px-2" : "px-5")}>
          <div className={cn("min-w-0", collapsed ? "" : "flex-1")}>
            {collapsed ? (
              <BrandLogo height={20} className="mx-auto max-w-[60px]" priority />
            ) : (
              <>
                <BrandLogo height={40} className="max-w-[190px]" priority />
                {showCompany ? <p className="mt-1.5 truncate text-xs text-muted">{companyName}</p> : null}
              </>
            )}
          </div>
          <button
            type="button"
            onClick={toggleCollapsed}
            className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-soft hover:text-ink lg:size-8"
            aria-label={!desktop ? "Close menu" : collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={!desktop ? "Close menu" : collapsed ? "Expand menu" : "Collapse menu"}
          >
            {!desktop ? <X size={20} /> : collapsed ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />}
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          {groups.map((group) => {
            const expanded = !closed[group.id];
            return (
              <div key={group.id} className="mt-3">
                {!collapsed ? (
                  <button
                    type="button"
                    className="mb-1.5 w-full px-3 text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-muted hover:text-ink"
                    aria-expanded={expanded}
                    onClick={() => setClosed((prev) => ({ ...prev, [group.id]: !prev[group.id] }))}
                  >
                    {group.label}
                  </button>
                ) : (
                  <div className="mx-auto mb-1.5 h-px w-8 bg-line" />
                )}
                {collapsed || expanded
                  ? group.items.map((item) => {
                      if (item.sub && collapsed) return null;
                      const active = item.exact
                        ? pathname === item.href
                        : pathname === item.href || pathname.startsWith(item.href + "/");
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          title={item.label}
                          className={cn(
                            "mb-1 flex items-center rounded-full leading-none transition",
                            collapsed
                              ? "justify-center px-2 py-3"
                              : item.sub
                                ? "ml-6 min-h-10 gap-2.5 px-3 py-2 text-[13px] lg:min-h-0"
                                : "min-h-11 gap-3 px-4 py-2.5 text-sm lg:min-h-0",
                            active
                              ? "bg-sprout font-semibold text-[#23262c]"
                              : item.sub
                                ? "text-muted hover:bg-soft hover:text-ink"
                                : "bg-soft text-ink/80 hover:text-ink",
                          )}
                        >
                          <Icon size={item.sub ? 14 : 17} className="shrink-0" />
                          {!collapsed ? <span className="truncate">{item.label}</span> : null}
                        </Link>
                      );
                    })
                  : null}
              </div>
            );
          })}
        </nav>
      </aside>
      <main
        className={cn(
          "min-h-screen px-4 pb-[max(2.5rem,env(safe-area-inset-bottom))] transition-[margin] duration-200 sm:px-6 lg:px-8",
          collapsed ? "lg:ml-[6.5rem]" : "lg:ml-[19.5rem]",
        )}
      >
        <TopBar user={user} alerts={alerts} onMenu={() => setDrawerPath(pathname)} />
        {children}
      </main>
    </div>
  );
}
