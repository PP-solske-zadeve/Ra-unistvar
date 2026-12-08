"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  FileText,
  PlusCircle,
  FileSpreadsheet,
  LogOut,
  Receipt,
} from "lucide-react";
import { signOutAction } from "@/lib/auth/actions";

interface AppShellProps {
  userEmail: string;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/", label: "Nadzorna plošča", shortLabel: "Nadzorna", icon: LayoutDashboard },
  { href: "/racuni", label: "Prejeti računi", shortLabel: "Računi", icon: FileText },
  { href: "/racuni/novi", label: "Vnos računa", shortLabel: "Vnos", icon: PlusCircle },
  { href: "/izvozi", label: "Izvozi CSV", shortLabel: "Izvozi", icon: FileSpreadsheet },
];

export function AppShell({ userEmail, children }: AppShellProps) {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/racuni") {
      return (
        pathname === "/racuni" ||
        (pathname.startsWith("/racuni/") && pathname !== "/racuni/novi")
      );
    }
    return pathname.startsWith(href);
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-surface text-on-surface">
      {/* Namizni levi stranski meni */}
      <aside className="hidden md:flex md:w-60 md:shrink-0 md:flex-col md:justify-between md:fixed md:inset-y-0 bg-surface-container-lowest border-r border-outline-variant">
        <div className="flex flex-col gap-xl p-lg">
          <Link href="/" className="flex items-center gap-md px-sm py-xs">
            <div className="w-8 h-8 rounded-[4px] bg-primary text-on-primary flex items-center justify-center shrink-0">
              <Receipt className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-title-md text-on-surface truncate">
                Avtomatski Računi
              </span>
              <span className="text-label-md text-on-surface-variant truncate">
                Prejeti računi
              </span>
            </div>
          </Link>

          <nav aria-label="Glavna navigacija" className="flex flex-col gap-xs">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-md px-md py-sm rounded-[4px] text-label-lg transition-colors duration-100 ${
                    active
                      ? "bg-primary-container text-on-primary-container"
                      : "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-lg border-t border-outline-variant flex flex-col gap-sm">
          <div className="flex flex-col gap-xs min-w-0">
            <span className="text-title-md text-on-surface truncate" title={userEmail}>
              {userEmail}
            </span>
            <span className="text-label-md text-on-surface-variant">
              Prijavljen uporabnik
            </span>
          </div>
          <form action={signOutAction}>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-sm rounded-[4px] border border-outline-variant bg-surface-container-lowest px-md py-sm text-label-md text-on-surface hover:bg-surface-container-low transition-colors duration-100"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Odjava
            </button>
          </form>
        </div>
      </aside>

      {/* Mobilna zgornja vrstica */}
      <header className="md:hidden sticky top-0 z-20 bg-surface-container-lowest border-b border-outline-variant px-lg py-md flex items-center justify-between gap-md">
        <Link href="/" className="flex items-center gap-sm min-w-0">
          <div className="w-8 h-8 rounded-[4px] bg-primary text-on-primary flex items-center justify-center shrink-0">
            <Receipt className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-headline-sm text-on-surface truncate">
              Avtomatski Računi
            </span>
            <span className="text-label-md text-on-surface-variant truncate">
              {userEmail}
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-sm shrink-0">
          <Link
            href="/racuni/novi"
            className="inline-flex items-center justify-center gap-xs px-md py-sm rounded-[4px] bg-primary text-on-primary text-label-md hover:opacity-95 transition-opacity duration-100"
          >
            + Nov račun
          </Link>
          <form action={signOutAction}>
            <button
              type="submit"
              aria-label="Odjava"
              className="rounded-[4px] border border-outline-variant bg-surface-container-lowest p-sm text-on-surface-variant hover:bg-surface-container-low transition-colors duration-100"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </header>

      {/* Glavna delovna površina */}
      <div className="flex-1 min-w-0 flex flex-col md:pl-60 pb-20 md:pb-0">
        {children}
      </div>

      {/* Spodnja mobilna navigacija */}
      <nav
        aria-label="Mobilna navigacija"
        className="md:hidden bg-surface-container-lowest border-t border-outline-variant px-md py-sm grid grid-cols-4 gap-xs fixed bottom-0 inset-x-0 z-20"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-xs py-xs rounded-[4px] transition-colors duration-100 ${
                active
                  ? "bg-primary-container text-on-primary-container"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span className="text-label-md">{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
