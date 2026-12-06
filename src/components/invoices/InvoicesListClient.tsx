"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Search,
  Filter,
  ArrowUpDown,
  FileSpreadsheet,
  UploadCloud,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  CheckSquare,
  Square,
  Loader2,
  ReceiptText,
  X,
} from "lucide-react";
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
      filters.status ||
        filters.supplier ||
        filters.dateFrom ||
        filters.dateTo ||
        filters.minAmount ||
        filters.maxAmount ||
        filters.lowConfidence ||
        filters.overdue,
    ),
  );

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const confirmedOnPage = invoices.filter((inv) => inv.status === "confirmed");

  const todayIso = new Date().toISOString().slice(0, 10);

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

      // Sproži prenos datoteke
      const a = document.createElement("a");
      a.href = data.downloadUrl;
      a.download = data.export?.file_name || "racuni.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();

      showToast({
        type: "success",
        title: `Izvoženih ${selectedIds.length} računov`,
        description: "Datoteka CSV je bila prenesena in shranjena v zgodovino izvozov.",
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
    <div className="space-y-5">
      {/* Glava */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Prejeti računi
          </h1>
          <p className="text-sm text-slate-600">
            Skupaj najdenih: <strong>{totalCount}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {confirmedOnPage.length > 0 && (
            <button
              type="button"
              onClick={toggleSelectAllConfirmedOnPage}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <CheckSquare className="h-4 w-4 text-teal-700" />
              Izberi potrjene ({confirmedOnPage.length})
            </button>
          )}
          <Link
            href="/racuni/novi"
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <UploadCloud className="h-4 w-4" />
            Naloži račun
          </Link>
        </div>
      </div>

      {/* Orodna vrstica za izvoz izbranih */}
      {selectedIds.length > 0 && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm font-medium text-teal-900">
            Izbranih potrjenih računov za izvoz:{" "}
            <strong>{selectedIds.length}</strong>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
            >
              Počisti izbor
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportSelected}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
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

      {/* Iskanje in filtri */}
      <form
        onSubmit={applySearchAndFilters}
        className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4"
      >
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Išči po dobavitelju, številki računa, davčni ali sklicu…"
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-semibold ${
                showFilters
                  ? "border-teal-600 bg-teal-50 text-teal-800"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Filter className="h-4 w-4" />
              Filtri
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Išči
            </button>
          </div>
        </div>

        {(filters.lowConfidence || filters.overdue) && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {filters.lowConfidence && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 font-medium text-amber-900">
                Nizka zanesljivost OCR
                <button
                  type="button"
                  onClick={() => pushParams({ lowConfidence: null, page: "1" })}
                  aria-label="Odstrani filter nizke zanesljivosti"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {filters.overdue && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 font-medium text-rose-900">
                Zapadli neizvoženi računi
                <button
                  type="button"
                  onClick={() => pushParams({ overdue: null, page: "1" })}
                  aria-label="Odstrani filter zapadlosti"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
          </div>
        )}

        {showFilters && (
          <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
              >
                <option value="">Vsi statusi</option>
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {INVOICE_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Dobavitelj
              </label>
              <select
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
              >
                <option value="">Vsi dobavitelji</option>
                {suppliers.map((sup) => (
                  <option key={sup} value={sup}>
                    {sup}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Datum od
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Datum do
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Znesek od (€)
              </label>
              <input
                type="number"
                step="0.01"
                value={minAmount}
                onChange={(e) => setMinAmount(e.target.value)}
                placeholder="0"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Znesek do (€)
              </label>
              <input
                type="number"
                step="0.01"
                value={maxAmount}
                onChange={(e) => setMaxAmount(e.target.value)}
                placeholder="10000"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-6 flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={resetAllFilters}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Ponastavi filtre
              </button>
              <button
                type="submit"
                className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Uporabi filtre
              </button>
            </div>
          </div>
        )}
      </form>

      {/* Prazno stanje */}
      {invoices.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <ReceiptText className="h-10 w-10 text-slate-400 mx-auto" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            Ni najdenih računov
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Poskusite spremeniti iskalne filtre ali naložite nov prejeti račun.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <button
              type="button"
              onClick={resetAllFilters}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Počisti filtre
            </button>
            <Link
              href="/racuni/novi"
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <UploadCloud className="h-4 w-4" />
              Naloži račun
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Namizna tabela */}
          <div className="hidden md:block rounded-2xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 pl-4 pr-2 w-10">
                    <span className="sr-only">Izbor za izvoz</span>
                  </th>
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("supplier_name")}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Dobavitelj
                      <ArrowUpDown className="h-3.5 w-3.5" />
                    </button>
                  </th>
                  <th className="py-3 px-3">Št. računa</th>
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("issue_date")}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Datum
                      <ArrowUpDown className="h-3.5 w-3.5" />
                    </button>
                  </th>
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("due_date")}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Zapadlost
                      <ArrowUpDown className="h-3.5 w-3.5" />
                    </button>
                  </th>
                  <th className="py-3 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("gross_amount")}
                      className="inline-flex items-center gap-1 hover:text-slate-900 ml-auto"
                    >
                      Bruto znesek
                      <ArrowUpDown className="h-3.5 w-3.5" />
                    </button>
                  </th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 pr-4 pl-2 text-right">Dejanje</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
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
                      className={`hover:bg-slate-50/80 transition-colors ${
                        checked ? "bg-teal-50/40" : ""
                      }`}
                    >
                      <td className="py-3 pl-4 pr-2">
                        {canExport ? (
                          <button
                            type="button"
                            onClick={() => toggleSelect(inv.id)}
                            aria-label={`Izberi račun ${inv.invoice_number || inv.id}`}
                            className="text-teal-700 hover:text-teal-900"
                          >
                            {checked ? (
                              <CheckSquare className="h-4 w-4" />
                            ) : (
                              <Square className="h-4 w-4 text-slate-400" />
                            )}
                          </button>
                        ) : (
                          <span
                            className="block h-4 w-4"
                            title="Izvoziti je mogoče samo potrjene račune"
                          />
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <Link
                          href={`/racuni/${inv.id}`}
                          className="font-semibold text-slate-900 hover:text-teal-700"
                        >
                          {inv.supplier_name || "Neznan dobavitelj"}
                        </Link>
                        {inv.has_low_confidence && inv.status === "for_review" && (
                          <span className="ml-2 inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            Nizek OCR
                          </span>
                        )}
                        {inv.supplier_vat_id && (
                          <p className="text-xs text-slate-500 font-mono">
                            {inv.supplier_vat_id}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-700">
                        {inv.invoice_number || "—"}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {formatDateSl(inv.issue_date)}
                      </td>
                      <td className="py-3 px-3 text-xs whitespace-nowrap">
                        <span
                          className={
                            isOverdue
                              ? "font-semibold text-rose-600"
                              : "text-slate-600"
                          }
                        >
                          {formatDateSl(inv.due_date)}
                        </span>
                        {isOverdue && (
                          <span className="block text-[10px] font-semibold text-rose-600">
                            Zapadlo
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {formatCurrencySl(inv.gross_amount, inv.currency)}
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge status={inv.status} size="xs" />
                      </td>
                      <td className="py-3 pr-4 pl-2 text-right">
                        <Link
                          href={`/racuni/${inv.id}`}
                          className="text-xs font-semibold text-teal-700 hover:text-teal-900"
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
          <div className="md:hidden space-y-3">
            {invoices.map((inv) => {
              const canExport = inv.status === "confirmed";
              const checked = selectedIds.includes(inv.id);
              const isOverdue =
                Boolean(inv.due_date) &&
                inv.due_date! < todayIso &&
                inv.status !== "exported" &&
                inv.status !== "rejected";

              return (
                <div
                  key={inv.id}
                  className={`rounded-xl border bg-white p-4 space-y-2.5 ${
                    checked ? "border-teal-500 bg-teal-50/30" : "border-slate-200"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {canExport && (
                        <button
                          type="button"
                          onClick={() => toggleSelect(inv.id)}
                          aria-label={`Izberi račun ${inv.invoice_number || inv.id}`}
                          className="mt-0.5 text-teal-700"
                        >
                          {checked ? (
                            <CheckSquare className="h-5 w-5" />
                          ) : (
                            <Square className="h-5 w-5 text-slate-400" />
                          )}
                        </button>
                      )}
                      <div className="min-w-0">
                        <Link
                          href={`/racuni/${inv.id}`}
                          className="font-semibold text-slate-900 block truncate"
                        >
                          {inv.supplier_name || "Neznan dobavitelj"}
                        </Link>
                        <p className="text-xs font-mono text-slate-500">
                          {inv.invoice_number || "Brez številke"}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={inv.status} size="xs" />
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                    <div className="text-slate-600">
                      <span>Datum: {formatDateSl(inv.issue_date)}</span>
                      <span className="mx-1.5">•</span>
                      <span className={isOverdue ? "font-semibold text-rose-600" : ""}>
                        Zapade: {formatDateSl(inv.due_date)}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-slate-900 text-sm">
                      {formatCurrencySl(inv.gross_amount, inv.currency)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    {inv.has_low_confidence && inv.status === "for_review" ? (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                        <AlertTriangle className="h-3 w-3" />
                        Nizka zanesljivost OCR
                      </span>
                    ) : (
                      <span />
                    )}
                    <Link
                      href={`/racuni/${inv.id}`}
                      className="text-xs font-semibold text-teal-700"
                    >
                      Preglej račun →
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Straniranje */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-slate-600">
                Stran <strong>{page}</strong> od <strong>{totalPages}</strong>
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => pushParams({ page: String(page - 1) })}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prejšnja
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => pushParams({ page: String(page + 1) })}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Naslednja
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
