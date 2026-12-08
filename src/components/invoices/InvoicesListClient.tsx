"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Search,
  Filter,
  ArrowUpDown,
  FileSpreadsheet,
  Plus,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  CheckSquare,
  Square,
  Loader2,
  ReceiptText,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/StateViews";
import { StatusBadge } from "@/components/invoices/StatusBadge";
import { formatCurrencySl, formatDateSl } from "@/lib/validation/invoice";
import { useToast } from "@/components/ui/ToastProvider";
import {
  INVOICE_STATUS_LABELS,
  type Invoice,
  type InvoiceStatus,
} from "@/types/invoice";

interface InvoicesListClientProps {
  invoices: Invoice[];
  totalCount: number;
  page: number;
  pageSize: number;
  suppliers: string[];
  filters: {
    q: string;
    status: string;
    supplier: string;
    dateFrom: string;
    dateTo: string;
    minAmount: string;
    maxAmount: string;
    sortBy: string;
    sortDir: string;
    lowConfidence: boolean;
    overdue: boolean;
  };
}

const ALL_STATUSES: InvoiceStatus[] = [
  "uploaded",
  "ocr_processing",
  "for_review",
  "confirmed",
  "exported",
  "ocr_error",
  "rejected",
];

const QUICK_FILTERS: Array<{ label: string; status: string }> = [
  { label: "Vsi", status: "" },
  { label: "Za pregled", status: "for_review" },
  { label: "Potrjeno", status: "confirmed" },
  { label: "Izvoženo", status: "exported" },
  { label: "Napaka OCR", status: "ocr_error" },
];

export function InvoicesListClient({
  invoices,
  totalCount,
  page,
  pageSize,
  suppliers,
  filters,
}: InvoicesListClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const [q, setQ] = useState(filters.q);
  const [status, setStatus] = useState(filters.status);
  const [supplier, setSupplier] = useState(filters.supplier);
  const [dateFrom, setDateFrom] = useState(filters.dateFrom);
  const [dateTo, setDateTo] = useState(filters.dateTo);
  const [minAmount, setMinAmount] = useState(filters.minAmount);
  const [maxAmount, setMaxAmount] = useState(filters.maxAmount);
  const [showFilters, setShowFilters] = useState(
    Boolean(
      filters.supplier ||
        filters.dateFrom ||
        filters.dateTo ||
        filters.minAmount ||
        filters.maxAmount,
    ),
  );

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const confirmedOnPage = invoices.filter((inv) => inv.status === "confirmed");
  const todayIso = new Date().toISOString().slice(0, 10);

  const hasActiveFilters = Boolean(
    filters.q ||
      filters.status ||
      filters.supplier ||
      filters.dateFrom ||
      filters.dateTo ||
      filters.minAmount ||
      filters.maxAmount ||
      filters.lowConfidence ||
      filters.overdue,
  );

  function pushParams(overrides: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, val] of Object.entries(overrides)) {
      if (val === null || val === "") {
        params.delete(key);
      } else {
        params.set(key, val);
      }
    }
    router.push(`/racuni?${params.toString()}`);
  }

  function applySearchAndFilters(e?: React.FormEvent) {
    e?.preventDefault();
    pushParams({
      q: q.trim() || null,
      status: status || null,
      supplier: supplier || null,
      dateFrom: dateFrom || null,
      dateTo: dateTo || null,
      minAmount: minAmount || null,
      maxAmount: maxAmount || null,
      page: "1",
    });
  }

  function resetAllFilters() {
    setQ("");
    setStatus("");
    setSupplier("");
    setDateFrom("");
    setDateTo("");
    setMinAmount("");
    setMaxAmount("");
    router.push("/racuni");
  }

  function toggleSort(column: string) {
    const nextDir =
      filters.sortBy === column && filters.sortDir === "desc" ? "asc" : "desc";
    pushParams({ sortBy: column, sortDir: nextDir, page: "1" });
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function toggleSelectAllConfirmedOnPage() {
    const pageIds = confirmedOnPage.map((inv) => inv.id);
    const allSelected =
      pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));

    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  }

  async function handleExportSelected() {
    if (selectedIds.length === 0) return;
    setExporting(true);
    try {
      const res = await fetch("/api/exports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceIds: selectedIds }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Izvoz CSV ni uspel.");
      }

      const a = document.createElement("a");
      a.href = data.downloadUrl;
      a.download = data.export?.file_name || "racuni.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();

      showToast({
        type: "success",
        title: `Izvoženih ${selectedIds.length} računov`,
        description:
          "Datoteka CSV je bila prenesena in shranjena v zgodovino izvozov.",
      });
      setSelectedIds([]);
      router.refresh();
    } catch (err) {
      showToast({
        type: "error",
        title: "Napaka pri izvozu",
        description: err instanceof Error ? err.message : "Poskusite znova.",
      });
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Prejeti računi"
        subtitle={`Evidenca vseh prejetih računov dobaviteljev s filtriranjem in pregledom stanj (najdenih: ${totalCount}).`}
        actions={
          <div className="flex flex-wrap items-center gap-sm">
            {confirmedOnPage.length > 0 && (
              <button
                type="button"
                onClick={toggleSelectAllConfirmedOnPage}
                className="inline-flex items-center gap-xs rounded-[4px] border border-outline-variant bg-surface-container-lowest px-md py-sm text-label-md text-on-surface hover:bg-surface-container-low transition-colors duration-100"
              >
                <CheckSquare className="h-4 w-4 text-on-primary-container" />
                Izberi potrjene ({confirmedOnPage.length})
              </button>
            )}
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
        {/* Orodna vrstica za izvoz izbranih */}
        {selectedIds.length > 0 && (
          <div className="rounded-[4px] border border-primary bg-primary-container p-lg flex flex-col sm:flex-row sm:items-center justify-between gap-md">
            <p className="text-body-md text-on-primary-container">
              Izbranih potrjenih računov za izvoz v Excel CSV:{" "}
              <strong className="tabular-nums">{selectedIds.length}</strong>
            </p>
            <div className="flex items-center gap-sm">
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="rounded-[4px] border border-outline-variant bg-surface-container-lowest px-md py-xs text-label-md text-on-surface hover:bg-surface-container-low transition-colors duration-100"
              >
                Počisti izbor
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={handleExportSelected}
                className="inline-flex items-center gap-xs rounded-[4px] bg-primary px-lg py-xs text-label-md text-on-primary hover:opacity-95 disabled:opacity-60 transition-opacity duration-100"
              >
                {exporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-4 w-4" />
                )}
                Izvozi CSV (Excel)
              </button>
            </div>
          </div>
        )}

        {/* Iskanje in hitri statusni filtri */}
        <form onSubmit={applySearchAndFilters} className="flex flex-col gap-md">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-md">
            <div className="flex items-center gap-sm w-full lg:max-w-[28rem]">
              <div className="relative flex-1 flex items-center">
                <Search
                  className="h-4 w-4 text-on-surface-variant absolute left-md pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Išči po dobavitelju, št. računa ali sklicu…"
                  className="w-full pl-2xl pr-md py-sm rounded-[4px] bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-on-surface-variant/70 text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-[4px] bg-primary px-lg py-sm text-label-lg text-on-primary hover:opacity-95 transition-opacity duration-100 shrink-0"
              >
                Išči
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-sm">
              {QUICK_FILTERS.map((qf) => {
                const active =
                  filters.status === qf.status &&
                  !filters.lowConfidence &&
                  !filters.overdue;
                return (
                  <button
                    key={qf.label}
                    type="button"
                    onClick={() => {
                      setStatus(qf.status);
                      pushParams({
                        status: qf.status || null,
                        lowConfidence: null,
                        overdue: null,
                        page: "1",
                      });
                    }}
                    className={`px-md py-sm rounded-[4px] text-label-md transition-colors duration-100 ${
                      active
                        ? "bg-primary-container text-on-primary-container border border-primary/50"
                        : "bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
                    }`}
                  >
                    {qf.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                className={`inline-flex items-center gap-xs px-md py-sm rounded-[4px] text-label-md transition-colors duration-100 ${
                  showFilters
                    ? "bg-primary-container text-on-primary-container border border-primary/50"
                    : "bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <Filter className="h-4 w-4" />
                Dodatni filtri
              </button>
            </div>
          </div>

          {(filters.lowConfidence || filters.overdue) && (
            <div className="flex flex-wrap items-center gap-sm">
              {filters.lowConfidence && (
                <span className="inline-flex items-center gap-xs rounded-[4px] bg-warning-container px-md py-xs text-label-md text-on-warning-container">
                  Nizka zanesljivost OCR
                  <button
                    type="button"
                    onClick={() => pushParams({ lowConfidence: null, page: "1" })}
                    aria-label="Odstrani filter nizke zanesljivosti"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              )}
              {filters.overdue && (
                <span className="inline-flex items-center gap-xs rounded-[4px] bg-error-container px-md py-xs text-label-md text-on-error-container">
                  Zapadli neizvoženi računi
                  <button
                    type="button"
                    onClick={() => pushParams({ overdue: null, page: "1" })}
                    aria-label="Odstrani filter zapadlosti"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              )}
            </div>
          )}

          {showFilters && (
            <div className="rounded-[4px] border border-outline-variant bg-surface-container-lowest p-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-md">
              <div className="flex flex-col gap-xs">
                <label className="text-label-md text-on-surface-variant">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full rounded-[4px] border border-outline-variant bg-surface-container-lowest px-sm py-sm text-body-sm text-on-surface focus:border-primary focus:outline-none"
                >
                  <option value="">Vsi statusi</option>
                  {ALL_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {INVOICE_STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-xs">
                <label className="text-label-md text-on-surface-variant">
                  Dobavitelj
                </label>
                <select
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  className="w-full rounded-[4px] border border-outline-variant bg-surface-container-lowest px-sm py-sm text-body-sm text-on-surface focus:border-primary focus:outline-none"
                >
                  <option value="">Vsi dobavitelji</option>
                  {suppliers.map((sup) => (
                    <option key={sup} value={sup}>
                      {sup}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-xs">
                <label className="text-label-md text-on-surface-variant">
                  Datum od
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full rounded-[4px] border border-outline-variant bg-surface-container-lowest px-sm py-sm text-body-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-xs">
                <label className="text-label-md text-on-surface-variant">
                  Datum do
                </label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full rounded-[4px] border border-outline-variant bg-surface-container-lowest px-sm py-sm text-body-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-xs">
                <label className="text-label-md text-on-surface-variant">
                  Znesek od (€)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={minAmount}
                  onChange={(e) => setMinAmount(e.target.value)}
                  placeholder="0,00"
                  className="w-full rounded-[4px] border border-outline-variant bg-surface-container-lowest px-sm py-sm text-body-sm text-on-surface tabular-nums focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-xs">
                <label className="text-label-md text-on-surface-variant">
                  Znesek do (€)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={maxAmount}
                  onChange={(e) => setMaxAmount(e.target.value)}
                  placeholder="10000,00"
                  className="w-full rounded-[4px] border border-outline-variant bg-surface-container-lowest px-sm py-sm text-body-sm text-on-surface tabular-nums focus:border-primary focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-6 flex justify-end gap-sm pt-xs">
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="rounded-[4px] border border-outline-variant bg-surface-container-lowest px-md py-xs text-label-md text-on-surface hover:bg-surface-container-low transition-colors duration-100"
                >
                  Počisti filtre
                </button>
                <button
                  type="submit"
                  className="rounded-[4px] bg-primary px-lg py-xs text-label-md text-on-primary hover:opacity-95 transition-opacity duration-100"
                >
                  Uporabi filtre
                </button>
              </div>
            </div>
          )}
        </form>

        {/* Prazno stanje */}
        {invoices.length === 0 ? (
          hasActiveFilters ? (
            <EmptyState
              icon={<Search className="h-6 w-6" aria-hidden="true" />}
              title="Noben račun ne ustreza iskanemu pogoju"
              description="Za izbrane filtre ali iskalni niz ni bilo najdenega nobenega računa."
              actions={
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="px-lg py-sm rounded-[4px] border border-outline-variant bg-surface-container-lowest text-on-surface text-label-lg hover:bg-surface-container-low transition-colors duration-100"
                >
                  Počisti filtre
                </button>
              }
            />
          ) : (
            <EmptyState
              icon={<ReceiptText className="h-6 w-6" aria-hidden="true" />}
              title="Ni še prejetih računov – dodajte prvega"
              description="V evidenci trenutno ni zabeleženega nobenega prejetega računa. Naložite prvi dokument ali vnesite račun ročno."
              actions={
                <Link
                  href="/racuni/novi"
                  className="inline-flex items-center gap-sm px-lg py-sm rounded-[4px] bg-primary text-on-primary text-label-lg hover:opacity-95 transition-opacity duration-100"
                >
                  <Plus className="h-4 w-4" />
                  Dodaj prvi račun
                </Link>
              }
            />
          )
        ) : (
          <>
            {/* Namizna tabela */}
            <div className="hidden md:block bg-surface-container-lowest border border-outline-variant rounded-[4px] overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container-low border-b border-outline-variant">
                  <tr>
                    <th className="py-md pl-lg pr-sm w-10">
                      <span className="sr-only">Izbor za izvoz</span>
                    </th>
                    <th
                      scope="col"
                      className="px-md py-md text-label-md text-on-surface-variant"
                    >
                      Št. računa
                    </th>
                    <th
                      scope="col"
                      className="px-md py-md text-label-md text-on-surface-variant"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort("supplier_name")}
                        className="inline-flex items-center gap-xs hover:text-on-surface"
                      >
                        Dobavitelj
                        <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </th>
                    <th
                      scope="col"
                      className="px-md py-md text-label-md text-on-surface-variant"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort("issue_date")}
                        className="inline-flex items-center gap-xs hover:text-on-surface"
                      >
                        Prejeto / datum
                        <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </th>
                    <th
                      scope="col"
                      className="px-md py-md text-label-md text-on-surface-variant"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort("due_date")}
                        className="inline-flex items-center gap-xs hover:text-on-surface"
                      >
                        Rok plačila
                        <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </th>
                    <th
                      scope="col"
                      className="px-md py-md text-label-md text-on-surface-variant text-right"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort("gross_amount")}
                        className="inline-flex items-center gap-xs hover:text-on-surface ml-auto"
                      >
                        Znesek
                        <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </th>
                    <th
                      scope="col"
                      className="px-md py-md text-label-md text-on-surface-variant"
                    >
                      Status
                    </th>
                    <th
                      scope="col"
                      className="py-md pr-lg pl-md text-label-md text-on-surface-variant text-right"
                    >
                      Dejanje
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {invoices.map((inv) => {
                    const canExport = inv.status === "confirmed";
                    const checked = selectedIds.includes(inv.id);
                    const isOverdue =
                      Boolean(inv.due_date) &&
                      inv.due_date! < todayIso &&
                      inv.status !== "exported" &&
                      inv.status !== "rejected";

                    return (
                      <tr
                        key={inv.id}
                        className={`transition-colors duration-100 ${
                          checked
                            ? "bg-primary-container/50"
                            : "hover:bg-surface-container-low"
                        }`}
                      >
                        <td className="py-md pl-lg pr-sm">
                          {canExport ? (
                            <button
                              type="button"
                              onClick={() => toggleSelect(inv.id)}
                              aria-label={`Izberi račun ${inv.invoice_number || inv.id}`}
                              className="text-on-primary-container"
                            >
                              {checked ? (
                                <CheckSquare className="h-4 w-4" />
                              ) : (
                                <Square className="h-4 w-4 text-outline" />
                              )}
                            </button>
                          ) : (
                            <span
                              className="block h-4 w-4"
                              title="Izvoziti je mogoče samo potrjene račune"
                            />
                          )}
                        </td>
                        <td className="px-md py-md text-body-md text-on-surface tabular-nums">
                          <Link
                            href={`/racuni/${inv.id}`}
                            className="underline hover:text-on-primary-container"
                          >
                            {inv.invoice_number || "—"}
                          </Link>
                        </td>
                        <td className="px-md py-md">
                          <div className="flex flex-col">
                            <span className="text-title-md text-on-surface">
                              {inv.supplier_name || "Neznan dobavitelj"}
                            </span>
                            <div className="flex items-center gap-sm">
                              {inv.supplier_vat_id && (
                                <span className="text-body-sm text-on-surface-variant tabular-nums">
                                  {inv.supplier_vat_id}
                                </span>
                              )}
                              {inv.has_low_confidence &&
                                inv.status === "for_review" && (
                                  <span className="inline-flex items-center gap-xs rounded-[4px] bg-warning-container px-xs py-0.5 text-label-sm text-on-warning-container">
                                    <AlertTriangle className="h-3 w-3" />
                                    Nizek OCR
                                  </span>
                                )}
                            </div>
                          </div>
                        </td>
                        <td className="px-md py-md text-body-md text-on-surface-variant tabular-nums whitespace-nowrap">
                          {formatDateSl(inv.issue_date)}
                        </td>
                        <td
                          className={`px-md py-md text-body-md tabular-nums whitespace-nowrap ${
                            isOverdue
                              ? "text-error font-medium"
                              : "text-on-surface-variant"
                          }`}
                        >
                          {formatDateSl(inv.due_date)}
                        </td>
                        <td className="px-md py-md text-body-md text-on-surface tabular-nums text-right whitespace-nowrap">
                          {formatCurrencySl(inv.gross_amount, inv.currency)}
                        </td>
                        <td className="px-md py-md">
                          <StatusBadge status={inv.status} size="xs" />
                        </td>
                        <td className="py-md pr-lg pl-md text-right">
                          <Link
                            href={`/racuni/${inv.id}`}
                            className="inline-flex items-center px-md py-xs rounded-[4px] bg-surface-container-lowest border border-outline-variant text-on-surface text-label-md hover:bg-surface-container-low transition-colors duration-100"
                          >
                            Odpri
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobilne kartice */}
            <div className="md:hidden flex flex-col gap-sm">
              {invoices.map((inv) => {
                const canExport = inv.status === "confirmed";
                const checked = selectedIds.includes(inv.id);
                const isOverdue =
                  Boolean(inv.due_date) &&
                  inv.due_date! < todayIso &&
                  inv.status !== "exported" &&
                  inv.status !== "rejected";

                return (
                  <article
                    key={inv.id}
                    className={`rounded-[4px] border bg-surface-container-lowest p-lg flex flex-col gap-md ${
                      checked
                        ? "border-primary bg-primary-container/30"
                        : "border-outline-variant"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-sm">
                      <div className="flex items-start gap-sm min-w-0">
                        {canExport && (
                          <button
                            type="button"
                            onClick={() => toggleSelect(inv.id)}
                            aria-label={`Izberi račun ${inv.invoice_number || inv.id}`}
                            className="mt-0.5 text-on-primary-container"
                          >
                            {checked ? (
                              <CheckSquare className="h-5 w-5" />
                            ) : (
                              <Square className="h-5 w-5 text-outline" />
                            )}
                          </button>
                        )}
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
                      </div>
                      <StatusBadge status={inv.status} size="xs" />
                    </div>

                    <div className="flex items-center justify-between gap-sm pt-sm border-t border-outline-variant">
                      <div className="flex flex-col">
                        <span
                          className={`text-body-sm tabular-nums ${
                            isOverdue ? "text-error" : "text-on-surface-variant"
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
                        className="px-md py-sm rounded-[4px] border border-outline-variant bg-surface-container-lowest text-on-surface text-label-md shrink-0"
                      >
                        Preglej
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Straniranje */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-sm">
                <p className="text-body-sm text-on-surface-variant tabular-nums">
                  Stran <strong className="text-on-surface">{page}</strong> od{" "}
                  <strong className="text-on-surface">{totalPages}</strong>
                </p>
                <div className="flex items-center gap-sm">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => pushParams({ page: String(page - 1) })}
                    className="inline-flex items-center gap-xs rounded-[4px] border border-outline-variant bg-surface-container-lowest px-md py-xs text-label-md text-on-surface hover:bg-surface-container-low disabled:opacity-40 transition-colors duration-100"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Prejšnja
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => pushParams({ page: String(page + 1) })}
                    className="inline-flex items-center gap-xs rounded-[4px] border border-outline-variant bg-surface-container-lowest px-md py-xs text-label-md text-on-surface hover:bg-surface-container-low disabled:opacity-40 transition-colors duration-100"
                  >
                    Naslednja
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}
