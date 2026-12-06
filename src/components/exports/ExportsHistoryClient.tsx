"use client";

import React from "react";
import Link from "next/link";
import { Download, FileSpreadsheet, ReceiptText } from "lucide-react";
import { formatCurrencySl } from "@/lib/validation/invoice";
import type { CsvExport } from "@/types/invoice";

export function ExportsHistoryClient({ exportsList }: { exportsList: CsvExport[] }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Zgodovina izvozov CSV
          </h1>
          <p className="text-sm text-slate-600">
            Vsi izvozi so shranjeni v obliki za Microsoft Excel (UTF-8 z BOM, podpičje, decimalna vejica, datum DD.MM.YYYY).
          </p>
        </div>

        <Link
          href="/racuni?status=confirmed"
          className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
        >
          <ReceiptText className="h-4 w-4" />
          Izberi potrjene za nov izvoz
        </Link>
      </div>

      {exportsList.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <FileSpreadsheet className="h-10 w-10 text-slate-400 mx-auto" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            Še ni opravljenih izvozov
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Na seznamu računov označite enega ali več potrjenih računov in kliknite »Izvozi CSV«.
          </p>
          <Link
            href="/racuni?status=confirmed"
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            Odpri potrjene račune
          </Link>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden">
          {exportsList.map((item) => (
            <div
              key={item.id}
              className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 shrink-0">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate font-mono">
                    {item.file_name}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {new Date(item.created_at).toLocaleString("sl-SI")} •{" "}
                    <strong>{item.invoice_count}</strong>{" "}
                    {item.invoice_count === 1
                      ? "račun"
                      : item.invoice_count === 2
                        ? "računa"
                        : item.invoice_count === 3 || item.invoice_count === 4
                          ? "računi"
                          : "računov"}{" "}
                    • Skupaj:{" "}
                    <strong>{formatCurrencySl(item.total_gross_amount)}</strong>
                  </p>
                </div>
              </div>

              <a
                href={`/api/exports/${item.id}/download`}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 shrink-0"
              >
                <Download className="h-4 w-4 text-teal-700" />
                Ponovno prenesi
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
