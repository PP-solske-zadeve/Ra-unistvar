"use client";

import React from "react";
import Link from "next/link";
import { Download, FileSpreadsheet, ReceiptText } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/StateViews";
import { formatCurrencySl } from "@/lib/validation/invoice";
import type { CsvExport } from "@/types/invoice";

export function ExportsHistoryClient({ exportsList }: { exportsList: CsvExport[] }) {
  return (
    <>
      <PageHeader
        title="Zgodovina izvozov CSV"
        subtitle="Vsi izvozi so shranjeni v obliki za Microsoft Excel (UTF-8 z BOM, ločilo podpičje, decimalna vejica, datum DD.MM.YYYY)."
        actions={
          <Link
            href="/racuni?status=confirmed"
            className="inline-flex items-center justify-center gap-sm px-lg py-sm rounded-[4px] bg-primary text-on-primary text-label-lg hover:opacity-95 transition-opacity duration-100"
          >
            <ReceiptText className="h-4 w-4" aria-hidden="true" />
            Izberi potrjene za izvoz
          </Link>
        }
      />

      <main className="flex-1 p-lg md:p-2xl flex flex-col gap-xl max-w-6xl w-full">
        {exportsList.length === 0 ? (
          <EmptyState
            icon={<FileSpreadsheet className="h-6 w-6" aria-hidden="true" />}
            title="Ni še opravljenih izvozov CSV"
            description="Na seznamu prejetih računov označite enega ali več potrjenih računov in izvedite prvi izvoz v Excel CSV."
            actions={
              <Link
                href="/racuni?status=confirmed"
                className="inline-flex items-center gap-sm px-lg py-sm rounded-[4px] bg-primary text-on-primary text-label-lg hover:opacity-95 transition-opacity duration-100"
              >
                Odpri potrjene račune
              </Link>
            }
          />
        ) : (
          <div className="bg-surface-container-lowest border border-outline-variant rounded-[4px] divide-y divide-outline-variant overflow-hidden">
            {exportsList.map((item) => (
              <div
                key={item.id}
                className="p-lg md:px-xl flex flex-col sm:flex-row sm:items-center justify-between gap-md hover:bg-surface-container-low transition-colors duration-100"
              >
                <div className="flex items-start gap-md min-w-0">
                  <div className="w-10 h-10 rounded-[4px] bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="flex flex-col gap-xs min-w-0">
                    <p className="text-title-md text-on-surface truncate tabular-nums">
                      {item.file_name}
                    </p>
                    <p className="text-body-sm text-on-surface-variant tabular-nums">
                      {new Date(item.created_at).toLocaleString("sl-SI")} •{" "}
                      <strong className="text-on-surface">
                        {item.invoice_count}
                      </strong>{" "}
                      {item.invoice_count === 1
                        ? "račun"
                        : item.invoice_count === 2
                          ? "računa"
                          : item.invoice_count === 3 || item.invoice_count === 4
                            ? "računi"
                            : "računov"}{" "}
                      • Skupaj:{" "}
                      <strong className="text-on-surface">
                        {formatCurrencySl(item.total_gross_amount)}
                      </strong>
                    </p>
                  </div>
                </div>

                <a
                  href={`/api/exports/${item.id}/download`}
                  className="inline-flex items-center justify-center gap-sm rounded-[4px] border border-outline-variant bg-surface-container-lowest px-lg py-sm text-label-md text-on-surface hover:bg-surface-container-low transition-colors duration-100 shrink-0"
                >
                  <Download
                    className="h-4 w-4 text-on-primary-container"
                    aria-hidden="true"
                  />
                  Ponovno prenesi CSV
                </a>
              </div>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
