"use client";

import React from "react";
import Link from "next/link";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  UploadCloud,
  ReceiptText,
  CalendarClock,
  AlertTriangle,
  Wallet,
  ArrowRight,
  Clock,
  FileWarning,
} from "lucide-react";
import { StatusBadge } from "@/components/invoices/StatusBadge";
import { formatCurrencySl, formatDateSl } from "@/lib/validation/invoice";
import {
  INVOICE_STATUS_LABELS,
  type Invoice,
  type InvoiceStatus,
} from "@/types/invoice";

interface MonthlyDatum {
  monthLabel: string;
  amount: number;
}

interface SupplierDatum {
  supplier: string;
  amount: number;
}

interface DashboardClientProps {
  totalInvoices: number;
  statusCounts: Record<InvoiceStatus, number>;
  payableThisMonth: number;
  dueIn7DaysCount: number;
  lowConfidenceCount: number;
  monthlyData: MonthlyDatum[];
  topSuppliers: SupplierDatum[];
  attentionInvoices: Array<Invoice & { attentionReason: "overdue" | "ocr_error" | "for_review" }>;
  samplesNotice?: boolean;
}

const STATUS_ORDER: InvoiceStatus[] = [
  "for_review",
  "confirmed",
  "exported",
  "ocr_error",
  "uploaded",
  "ocr_processing",
  "rejected",
];

export function DashboardClient({
  totalInvoices,
  statusCounts,
  payableThisMonth,
  dueIn7DaysCount,
  lowConfidenceCount,
  monthlyData,
  topSuppliers,
  attentionInvoices,
}: DashboardClientProps) {
  return (
    <div className="space-y-6">
      {/* Glava */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Nadzorna plošča
          </h1>
          <p className="text-sm text-slate-600">
            Pregled prejetih računov, zapadlosti in stanja obdelave OCR.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/racuni"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ReceiptText className="h-4 w-4" />
            Vsi računi
          </Link>
          <Link
            href="/racuni/novi"
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <UploadCloud className="h-4 w-4" />
            Naloži račun
          </Link>
        </div>
      </div>

      {totalInvoices === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <UploadCloud className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-slate-900">
            Vaš pregled računov je še prazen
          </h2>
          <p className="mt-1 text-sm text-slate-600 max-w-md mx-auto">
            Naložite prvi PDF ali sliko prejetega računa za samodejni OCR izvleček ali vnesite račun ročno.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/racuni/novi"
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <UploadCloud className="h-4 w-4" />
              Naloži prvi račun
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Glavne KPI kartice */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Za plačilo ta mesec
                </p>
                <Wallet className="h-4 w-4 text-teal-700" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900 font-mono">
                {formatCurrencySl(payableThisMonth)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Računi z zapadlostjo v tekočem mesecu
              </p>
            </div>

            <Link
              href="/racuni?overdue=1"
              className="rounded-2xl border border-slate-200 bg-white p-5 hover:border-teal-300 transition-colors block"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Zapade v 7 dneh
                </p>
                <CalendarClock className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {dueIn7DaysCount}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Aktivni neizvoženi računi
              </p>
            </Link>

            <Link
              href="/racuni?lowConfidence=1"
              className="rounded-2xl border border-slate-200 bg-white p-5 hover:border-amber-300 transition-colors block"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Nizka zanesljivost OCR
                </p>
                <AlertTriangle className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {lowConfidenceCount}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Polja pod 80 % zahtevajo pregled
              </p>
            </Link>

            <Link
              href="/racuni?status=confirmed"
              className="rounded-2xl border border-slate-200 bg-white p-5 hover:border-emerald-300 transition-colors block"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Pripravljeno za izvoz
                </p>
                <ReceiptText className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {statusCounts.confirmed ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Potrjeni računi za CSV izvoz
              </p>
            </Link>
          </div>

          {/* Razčlenitev po statusih */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">
              Število računov po statusih (skupaj {totalInvoices})
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {STATUS_ORDER.map((status) => (
                <Link
                  key={status}
                  href={`/racuni?status=${status}`}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 hover:bg-slate-100 transition-colors"
                >
                  <StatusBadge status={status} size="xs" />
                  <p className="mt-2 text-xl font-bold text-slate-900">
                    {statusCounts[status] ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-500 sr-only">
                    {INVOICE_STATUS_LABELS[status]}
                  </p>
                </Link>
              ))}
            </div>
          </div>

          {/* Grafikoni Recharts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">
                Znesek prejetih računov po mesecih
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Bruto zneski glede na datum računa (brez zavrnjenih)
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={monthlyData}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="monthLabel"
                      tick={{ fontSize: 12, fill: "#475569" }}
                    />
                    <YAxis
                      tick={{ fontSize: 12, fill: "#475569" }}
                      tickFormatter={(v) => `${v} €`}
                    />
                    <Tooltip
                      formatter={(val) => [
                        formatCurrencySl(Number(val ?? 0)),
                        "Bruto znesek",
                      ]}
                      contentStyle={{
                        borderRadius: "10px",
                        border: "1px solid #e2e8f0",
                        fontSize: "12px",
                      }}
                    />
                    <Bar
                      dataKey="amount"
                      fill="#0f766e"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">
                Top 5 dobaviteljev
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Skupni bruto znesek po dobavitelju
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={topSuppliers}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: "#475569" }}
                      tickFormatter={(v) => `${v} €`}
                    />
                    <YAxis
                      type="category"
                      dataKey="supplier"
                      width={130}
                      tick={{ fontSize: 11, fill: "#334155" }}
                    />
                    <Tooltip
                      formatter={(val) => [
                        formatCurrencySl(Number(val ?? 0)),
                        "Skupaj",
                      ]}
                      contentStyle={{
                        borderRadius: "10px",
                        border: "1px solid #e2e8f0",
                        fontSize: "12px",
                      }}
                    />
                    <Bar
                      dataKey="amount"
                      fill="#1e293b"
                      radius={[0, 6, 6, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Seznam "Zahteva pozornost" */}
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Zahteva pozornost ({attentionInvoices.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Zapadli računi, računi za pregled in napake OCR
                </p>
              </div>
              <Link
                href="/racuni?status=for_review"
                className="text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                Vsi za pregled →
              </Link>
            </div>

            {attentionInvoices.length === 0 ? (
              <p className="p-6 text-sm text-slate-600">
                Odlično — trenutno ni nobenega računa, ki bi zahteval nujno pozornost.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {attentionInvoices.slice(0, 10).map((inv) => (
                  <Link
                    key={inv.id}
                    href={`/racuni/${inv.id}`}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-slate-900">
                          {inv.supplier_name || "Neznan dobavitelj"}
                        </span>
                        <span className="text-xs font-mono text-slate-500">
                          {inv.invoice_number || "Brez številke"}
                        </span>
                        <StatusBadge status={inv.status} size="xs" />
                        {inv.attentionReason === "overdue" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                            <Clock className="h-3 w-3" />
                            Zapadlo ({formatDateSl(inv.due_date)})
                          </span>
                        )}
                        {inv.attentionReason === "ocr_error" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                            <FileWarning className="h-3 w-3" />
                            Napaka OCR
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Datum računa: {formatDateSl(inv.issue_date)} • Zapadlost:{" "}
                        {formatDateSl(inv.due_date)}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {formatCurrencySl(inv.gross_amount, inv.currency)}
                      </span>
                      <ArrowRight className="h-4 w-4 text-slate-400" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
