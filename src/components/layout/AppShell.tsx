"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ReceiptText,
  UploadCloud,
  FileSpreadsheet,
  LogOut,
  FileText,
} from "lucide-react";
import { signOutAction } from "@/lib/auth/actions";

interface AppShellProps {
  userEmail: string;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/", label: "Nadzorna plošča", shortLabel: "Domov", icon: LayoutDashboard },
  { href: "/racuni", label: "Računi", shortLabel: "Računi", icon: ReceiptText },
  { href: "/racuni/novi", label: "Naloži račun", shortLabel: "Naloži", icon: UploadCloud },
  { href: "/izvozi", label: "Izvozi CSV", shortLabel: "Izvozi", icon: FileSpreadsheet },
];

export function AppShell({ userEmail, children }: AppShellProps) {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/racuni") {
      return pathname === "/racuni" || (pathname.startsWith("/racuni/") && pathname !== "/racuni/novi");
    }
    return pathname.startsWith(href);
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      {/* Namizna stranska vrstica */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-slate-200 bg-white">
        <div className="flex items-center gap-2.5 px-5 h-16 border-b border-slate-200">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white">
            <FileText className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-base font-bold tracking-tight text-slate-900">
              RačuniAvto
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              Prejeti računi & OCR
            </p>
          </div>
        </div>

        <nav
          aria-label="Glavna navigacija"
          className="flex-1 px-3 py-4 space-y-1"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-teal-50 text-teal-800 border border-teal-200"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-teal-700" : "text-slate-400"
                  }`}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <p
            className="text-xs font-medium text-slate-700 truncate mb-2"
            title={userEmail}
          >
            {userEmail}
          </p>
          <form action={signOutAction}>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              Odjava
            </button>
          </form>
        </div>
      </aside>

      {/* Mobilna zgornja vrstica */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-14 border-b border-slate-200 bg-white">
        <Link href="/" className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
            <FileText className="h-4 w-4" />
          </div>
          <span className="text-base font-bold text-slate-900">RačuniAvto</span>
        </Link>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 max-w-[140px] truncate">
            {userEmail}
          </span>
          <form action={signOutAction}>
            <button
              type="submit"
              aria-label="Odjava"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </form>
        </div>
      </header>

      {/* Glavna vsebina */}
      <main className="flex-1 md:pl-64 pb-20 md:pb-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </div>
      </main>

      {/* Mobilna spodnja navigacija */}
      <nav
        aria-label="Mobilna navigacija"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 grid grid-cols-4 border-t border-slate-200 bg-white"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center py-2 text-[11px] font-medium ${
                active ? "text-teal-700" : "text-slate-500 hover:text-slate-900"
              }`}
            >
              <Icon className="h-5 w-5 mb-0.5" />
              <span>{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
