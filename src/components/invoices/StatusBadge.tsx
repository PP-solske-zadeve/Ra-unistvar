import React from "react";
import {
  INVOICE_STATUS_LABELS,
  INVOICE_STATUS_STYLES,
  type InvoiceStatus,
} from "@/types/invoice";

export function StatusBadge({
  status,
  size = "sm",
}: {
  status: InvoiceStatus;
  size?: "xs" | "sm";
}) {
  const style = INVOICE_STATUS_STYLES[status] ?? INVOICE_STATUS_STYLES.uploaded;
  const label = INVOICE_STATUS_LABELS[status] ?? status;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap ${
        style.badge
      } ${size === "xs" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs"}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {label}
    </span>
  );
}
