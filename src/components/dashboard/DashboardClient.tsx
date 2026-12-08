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
  Plus,
  ReceiptText,
  CalendarClock,
  AlertTriangle,
  Wallet,
  CheckCircle2,
  FileWarning,
  Clock,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/StateViews";
import { StatusBadge } from "@/components/invoices/StatusBadge";
import { formatCurrencySl, formatDateSl } from "@/lib/validation/invoice";
import type { Invoice, InvoiceStatus } from "@/types/invoice";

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
  attentionInvoices: Array<
    Invoice & { attentionReason: "overdue" | "ocr_error" | "for_review" }
  >;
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
  const maxSupplierAmount =
    topSuppliers.length > 0
      ? Math.max(...topSuppliers.map((s) => s.amount), 1)
      : 1;
  const topSuppliersTotal = topSuppliers.reduce((acc, s) => acc + s.amount, 0);

  return (
    <>
      <PageHeader
        title="Nadzorna plošča"
        subtitle="Pregled prejetih računov, zapadlih obveznosti, kakovosti OCR in mesečnih stroškov."
        actions={
          <div className="flex items-center gap-sm">
            <Link
              href="/racuni"
              className="inline-flex items-center justify-center gap-sm px-lg py-sm rounded-[4px] border border-outline-variant bg-surface-container-lowest text-on-surface text-label-lg hover:bg-surface-container-low transition-colors duration-100"
            >
              <ReceiptText className="h-4 w-4" aria-hidden="true" />
              Vsi računi
            </Link>
            <Link
              href="/racuni/novi"
              className="inline-flex items-center justify-center gap-sm px-lg py-sm rounded-[4px] bg-primary text-on-primary text-label-lg hover:opacity-95 transition-opacity duration-100"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nov prejeti račun
            </Link>
          </div>
        }
      />

      <main className="flex-1 p-lg md:p-2xl flex flex-col gap-xl max-w-6xl w-full">
        {totalInvoices === 0 ? (
          <EmptyState
            icon={<ReceiptText className="h-6 w-6" aria-hidden="true" />}
            title="Ni še prejetih računov – dodajte prvega"
            description="V evidenci trenutno ni zabeleženega nobenega prejetega računa. Naložite prvi PDF ali sliko računa za samodejni izvleček OCR ali vnesite podatke ročno."
            actions={
              <Link
                href="/racuni/novi"
                className="inline-flex items-center gap-sm px-lg py-sm rounded-[4px] bg-primary text-on-primary text-label-lg hover:opacity-95 transition-opacity duration-100"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Dodaj prvi račun
              </Link>
            }
          />
        ) : (
          <>
            {/* Ključni kazalniki (KPI): 2x2 na telefonu, 4 stolpci na namizju */}
            <section
              aria-label="Finančni povzetek"
              className="grid grid-cols-2 md:grid-cols-4 gap-sm md:gap-lg items-stretch"
            >
              <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-[4px] p-lg md:p-xl flex flex-col justify-between gap-md">
                <header className="flex items-center justify-between gap-sm">
                  <h2 className="text-label-md text-on-surface-variant">
                    Za plačilo ta mesec
                  </h2>
                  <Wallet
                    className="h-5 w-5 text-on-primary-container shrink-0"
                    aria-hidden="true"
                  />
                </header>
                <div className="flex flex-col gap-xs">
                  <p className="text-headline-md md:text-headline-lg text-on-surface tabular-nums">
                    {formatCurrencySl(payableThisMonth)}
                  </p>
                  <p className="text-body-sm text-on-surface-variant">
                    Zapadlost v tekočem mesecu
                  </p>
                </div>
              </article>

              <Link
                href="/racuni?overdue=1"
                className="h-full bg-surface-container-lowest border border-outline-variant rounded-[4px] p-lg md:p-xl flex flex-col justify-between gap-md hover:bg-surface-container-low transition-colors duration-100"
              >
                <header className="flex items-center justify-between gap-sm">
                  <h2 className="text-label-md text-on-surface-variant">
                    Zapade v 7 dneh
                  </h2>
                  <CalendarClock
                    className={`h-5 w-5 shrink-0 ${
                      dueIn7DaysCount > 0 ? "text-error" : "text-on-surface-variant"
                    }`}
                    aria-hidden="true"
                  />
                </header>
                <div className="flex flex-col gap-xs">
                  <p
                    className={`text-headline-md md:text-headline-lg tabular-nums ${
                      dueIn7DaysCount > 0 ? "text-error" : "text-on-surface"
                    }`}
                  >
                    {dueIn7DaysCount}
                  </p>
                  <p className="text-body-sm text-on-surface-variant">
                    Aktivni neizvoženi računi
                  </p>
                </div>
              </Link>

              <Link
                href="/racuni?lowConfidence=1"
                className="h-full bg-surface-container-lowest border border-outline-variant rounded-[4px] p-lg md:p-xl flex flex-col justify-between gap-md hover:bg-surface-container-low transition-colors duration-100"
              >
                <header className="flex items-center justify-between gap-sm">
                  <h2 className="text-label-md text-on-surface-variant">
                    Nizka zanesljivost OCR
                  </h2>
                  <AlertTriangle
                    className="h-5 w-5 text-warning shrink-0"
                    aria-hidden="true"
                  />
                </header>
                <div className="flex flex-col gap-xs">
                  <p className="text-headline-md md:text-headline-lg text-on-surface tabular-nums">
                    {lowConfidenceCount}
                  </p>
                  <p className="text-body-sm text-on-surface-variant">
                    Polja pod 80 % zanesljivosti
                  </p>
                </div>
              </Link>

              <Link
                href="/racuni?status=confirmed"
                className="h-full bg-surface-container-lowest border border-outline-variant rounded-[4px] p-lg md:p-xl flex flex-col justify-between gap-md hover:bg-surface-container-low transition-colors duration-100"
              >
                <header className="flex items-center justify-between gap-sm">
                  <h2 className="text-label-md text-on-surface-variant">
                    Pripravljeno za izvoz
                  </h2>
                  <CheckCircle2
                    className="h-5 w-5 text-success shrink-0"
                    aria-hidden="true"
                  />
                </header>
                <div className="flex flex-col gap-xs">
                  <p className="text-headline-md md:text-headline-lg text-on-surface tabular-nums">
                    {statusCounts.confirmed ?? 0}
                  </p>
                  <p className="text-body-sm text-on-surface-variant">
                    Potrjeni računi za CSV
                  </p>
                </div>
              </Link>
            </section>

            {/* Pregled po statusih */}
            <section className="bg-surface-container-lowest border border-outline-variant rounded-[4px] p-lg md:p-xl flex flex-col gap-md">
              <h2 className="text-headline-sm text-on-surface">
                Pregled računov po statusih (skupaj {totalInvoices})
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-sm">
                {STATUS_ORDER.map((status) => (
                  <Link
                    key={status}
                    href={`/racuni?status=${status}`}
                    className="rounded-[4px] border border-outline-variant bg-surface-container-low p-md hover:bg-surface-container transition-colors duration-100 flex flex-col justify-between gap-sm"
                  >
                    <StatusBadge status={status} size="xs" />
                    <p className="text-headline-md text-on-surface tabular-nums">
                      {statusCounts[status] ?? 0}
                    </p>
                  </Link>
                ))}
              </div>
            </section>

            {/* Glavna mreža: Zahteva pozornost + Top dobavitelji / Mesečni graf */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-xl items-start">
              {/* Levi stolpec (2/3): Zahteva pozornost */}
              <section className="lg:col-span-2 flex flex-col gap-md">
                <div className="flex items-center justify-between gap-md">
                  <h2 className="text-headline-sm text-on-surface">
                    Zahteva pozornost ({attentionInvoices.length})
                  </h2>
                  <Link
                    href="/racuni?status=for_review"
                    className="text-label-lg text-on-primary-container underline hover:opacity-80"
                  >
                    Prikaži vse račune
                  </Link>
                </div>

                {attentionInvoices.length === 0 ? (
                  <div className="bg-surface-container-lowest border border-outline-variant rounded-[4px] p-xl text-body-md text-on-surface-variant">
                    Trenutno ni nobenega računa, ki bi zahteval takojšnjo obravnavo.
                  </div>
                ) : (
                  <>
                    {/* Namizna tabela */}
                    <div className="hidden md:block bg-surface-container-lowest border border-outline-variant rounded-[4px] overflow-hidden">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-surface-container-low border-b border-outline-variant">
                          <tr>
                            <th
                              scope="col"
                              className="px-md py-md text-label-md text-on-surface-variant"
                            >
                              Dobavitelj
                            </th>
                            <th
                              scope="col"
                              className="px-md py-md text-label-md text-on-surface-variant"
                            >
                              Rok plačila
                            </th>
                            <th
                              scope="col"
                              className="px-md py-md text-label-md text-on-surface-variant text-right"
                            >
                              Znesek
                            </th>
                            <th
                              scope="col"
                              className="px-md py-md text-label-md text-on-surface-variant"
                            >
                              Status
                            </th>
                            <th
                              scope="col"
                              className="px-md py-md text-label-md text-on-surface-variant text-right"
                            >
                              Dejanje
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant">
                          {attentionInvoices.slice(0, 8).map((inv) => (
                            <tr
                              key={inv.id}
                              className="hover:bg-surface-container-low transition-colors duration-100"
                            >
                              <td className="px-md py-md">
                                <Link
                                  href={`/racuni/${inv.id}`}
                                  className="flex flex-col group"
                                >
                                  <span className="text-title-md text-on-surface group-hover:underline">
                                    {inv.supplier_name || "Neznan dobavitelj"}
                                  </span>
                                  <span className="text-body-sm text-on-surface-variant tabular-nums">
                                    {inv.invoice_number || "Brez številke"}
                                  </span>
                                </Link>
                              </td>
                              <td
                                className={`px-md py-md text-body-md tabular-nums ${
                                  inv.attentionReason === "overdue"
                                    ? "text-error font-medium"
                                    : "text-on-surface-variant"
                                }`}
                              >
                                {formatDateSl(inv.due_date)}
                              </td>
                              <td className="px-md py-md text-body-md text-on-surface tabular-nums text-right">
                                {formatCurrencySl(inv.gross_amount, inv.currency)}
                              </td>
                              <td className="px-md py-md">
                                <div className="flex flex-wrap items-center gap-xs">
                                  <StatusBadge status={inv.status} size="xs" />
                                  {inv.attentionReason === "overdue" && (
                                    <span className="inline-flex items-center gap-xs px-sm py-xs rounded-[4px] bg-error-container text-on-error-container text-label-sm">
                                      <Clock className="h-3 w-3" />
                                      Zapadlo
                                    </span>
                                  )}
                                  {inv.attentionReason === "ocr_error" && (
                                    <span className="inline-flex items-center gap-xs px-sm py-xs rounded-[4px] bg-error-container text-on-error-container text-label-sm">
                                      <FileWarning className="h-3 w-3" />
                                      OCR
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-md py-md text-right">
                                <Link
                                  href={`/racuni/${inv.id}`}
                                  className="inline-flex items-center px-md py-xs rounded-[4px] bg-surface-container-lowest border border-outline-variant text-on-surface text-label-md hover:bg-surface-container-low transition-colors duration-100"
                                >
                                  Preglej
                                </Link>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobilne kartice */}
                    <div className="md:hidden flex flex-col gap-sm">
                      {attentionInvoices.slice(0, 8).map((inv) => (
                        <article
                          key={inv.id}
                          className="bg-surface-container-lowest border border-outline-variant rounded-[4px] p-lg flex flex-col gap-md"
                        >
                          <div className="flex items-start justify-between gap-sm">
                            <Link
                              href={`/racuni/${inv.id}`}
                              className="flex flex-col gap-xs min-w-0"
                            >
                              <span className="text-title-md text-on-surface underline truncate">
                                {inv.supplier_name || "Neznan dobavitelj"}
                              </span>
                              <span className="text-body-sm text-on-surface-variant tabular-nums">
                                {inv.invoice_number || "Brez številke"}
                              </span>
                            </Link>
                            <StatusBadge status={inv.status} size="xs" />
                          </div>
                          <div className="flex items-center justify-between gap-sm pt-sm border-t border-outline-variant">
                            <div className="flex flex-col">
                              <span
                                className={`text-body-sm tabular-nums ${
                                  inv.attentionReason === "overdue"
                                    ? "text-error"
                                    : "text-on-surface-variant"
                                }`}
                              >
                                Rok: {formatDateSl(inv.due_date)}
                              </span>
                              <span className="text-headline-sm text-on-surface tabular-nums">
                                {formatCurrencySl(inv.gross_amount, inv.currency)}
                              </span>
                            </div>
                            <Link
                              href={`/racuni/${inv.id}`}
                              className="px-md py-sm rounded-[4px] bg-primary text-on-primary text-label-md shrink-0"
                            >
                              Preglej
                            </Link>
                          </div>
                        </article>
                      ))}
                    </div>
                  </>
                )}
              </section>

              {/* Desni stolpec (1/3): Top 5 dobaviteljev */}
              <section className="flex flex-col gap-md">
                <h2 className="text-headline-sm text-on-surface">
                  Top 5 dobaviteljev
                </h2>
                <article className="bg-surface-container-lowest border border-outline-variant rounded-[4px] p-xl flex flex-col gap-lg">
                  {topSuppliers.length === 0 ? (
                    <p className="text-body-sm text-on-surface-variant">
                      Podatki o dobaviteljih še niso na voljo.
                    </p>
                  ) : (
                    <>
                      {topSuppliers.map((item) => {
                        const pct = Math.max(
                          6,
                          Math.round((item.amount / maxSupplierAmount) * 100),
                        );
                        return (
                          <div key={item.supplier} className="flex flex-col gap-xs">
                            <div className="flex items-center justify-between gap-sm">
                              <span className="text-body-sm text-on-surface truncate">
                                {item.supplier}
                              </span>
                              <span className="text-body-sm text-on-surface tabular-nums shrink-0">
                                {formatCurrencySl(item.amount)}
                              </span>
                            </div>
                            <div className="w-full h-2 rounded-[4px] bg-surface-container overflow-hidden">
                              <div
                                className="h-full bg-primary rounded-[4px]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                      <div className="pt-md border-t border-outline-variant flex items-center justify-between">
                        <span className="text-label-md text-on-surface-variant">
                          Skupaj top 5
                        </span>
                        <span className="text-title-md text-on-surface tabular-nums">
                          {formatCurrencySl(topSuppliersTotal)}
                        </span>
                      </div>
                    </>
                  )}
                </article>
              </section>
            </div>

            {/* Mesečni grafikon stroškov */}
            <section className="bg-surface-container-lowest border border-outline-variant rounded-[4px] p-xl flex flex-col gap-md">
              <div className="flex flex-col gap-xs">
                <h2 className="text-headline-sm text-on-surface">
                  Zneski prejetih računov po mesecih
                </h2>
                <p className="text-body-sm text-on-surface-variant">
                  Bruto zneski glede na datum računa v zadnjih šestih mesecih (brez zavrnjenih).
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={monthlyData}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#D5CCB8" />
                    <XAxis
                      dataKey="monthLabel"
                      tick={{ fontSize: 12, fill: "#4E4632" }}
                    />
                    <YAxis
                      tick={{ fontSize: 12, fill: "#4E4632" }}
                      tickFormatter={(v) => `${v} €`}
                    />
                    <Tooltip
                      formatter={(val) => [
                        formatCurrencySl(Number(val ?? 0)),
                        "Bruto znesek",
                      ]}
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderRadius: "4px",
                        border: "1px solid #D5CCB8",
                        fontSize: "13px",
                        color: "#1F1B11",
                      }}
                    />
                    <Bar
                      dataKey="amount"
                      fill="#DAA520"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </>
        )}
      </main>
    </>
  );
}
