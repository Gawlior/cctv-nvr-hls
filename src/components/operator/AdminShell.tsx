"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Camera,
  ExternalLink,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  ScrollText,
  Server,
  ShieldCheck,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import type { SessionUser } from "@/lib/types";
import { cn } from "@/lib/utils";
import { RoleBadge } from "./StatusBadge";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
  exact?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/cameras", label: "Kamera", icon: Camera },
  { href: "/admin/nvrs", label: "NVR", icon: Server },
  { href: "/admin/users", label: "Manajemen User", icon: Users, adminOnly: true },
  { href: "/admin/audit", label: "Log Akses", icon: ScrollText, adminOnly: true },
];

function isNavActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

interface SidebarContentProps {
  user: SessionUser;
  pathname: string;
  onNavigate?: () => void;
  onLogout: () => void;
  loggingOut: boolean;
}

function SidebarContent({ user, pathname, onNavigate, onLogout, loggingOut }: SidebarContentProps) {
  const items = NAV_ITEMS.filter((item) => !item.adminOnly || user.role === "admin");

  return (
    <>
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-white/10 px-5">
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/10 text-accent"
          aria-hidden="true"
        >
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-50">CCTV Operator</p>
          <p className="truncate text-[11px] uppercase tracking-wider text-slate-500">Panel Operator</p>
        </div>
      </div>

      <nav aria-label="Navigasi admin" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {items.map((item) => {
          const active = isNavActive(pathname, item);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg border px-3 py-2 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
                active
                  ? "border-accent/25 bg-accent/10 text-accent shadow-glow"
                  : "border-transparent text-slate-400 hover:bg-white/5 hover:text-slate-100",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="shrink-0 space-y-3 border-t border-white/10 px-3 py-4">
        <Link href="/" onClick={onNavigate} className="btn-secondary w-full justify-start">
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
          Lihat Portal Publik
        </Link>

        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-100" title={user.name ?? user.email}>
                {user.name?.trim() || user.email}
              </p>
              <p className="truncate text-xs text-slate-400" title={user.email}>
                {user.email}
              </p>
            </div>
            <RoleBadge role={user.role} />
          </div>
          <button type="button" onClick={onLogout} disabled={loggingOut} className="btn-danger mt-3 w-full">
            {loggingOut ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <LogOut className="h-4 w-4" aria-hidden="true" />
            )}
            {loggingOut ? "Keluar..." : "Logout"}
          </button>
        </div>
      </div>
    </>
  );
}

export interface AdminShellProps {
  user: SessionUser;
  onLogout: () => void;
  loggingOut?: boolean;
  children: ReactNode;
}

export function AdminShell({ user, onLogout, loggingOut = false, children }: AdminShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  return (
    <div className="min-h-screen bg-ink-950 text-slate-100">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-white/10 bg-ink-900/85 backdrop-blur lg:flex">
        <SidebarContent
          user={user}
          pathname={pathname}
          onLogout={onLogout}
          loggingOut={loggingOut}
        />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside
            id="admin-mobile-sidebar"
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi admin"
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-white/10 bg-ink-900 shadow-2xl shadow-black/50"
          >
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Tutup menu navigasi"
              className="absolute right-3 top-3.5 z-10 rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
            <SidebarContent
              user={user}
              pathname={pathname}
              onNavigate={() => setMobileOpen(false)}
              onLogout={onLogout}
              loggingOut={loggingOut}
            />
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-64">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-white/10 bg-ink-950/85 px-4 backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Buka menu navigasi"
            aria-expanded={mobileOpen}
            aria-controls="admin-mobile-sidebar"
            className="rounded-lg border border-white/10 bg-white/5 p-2 text-slate-200 transition hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="flex min-w-0 items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <span className="truncate text-sm font-semibold text-slate-50">CCTV Operator</span>
          </div>
          <RoleBadge role={user.role} className="ml-auto shrink-0" />
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
