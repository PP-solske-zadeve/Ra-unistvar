import React from "react";
import {
  INVOICE_STATUS_LABELS,
  type InvoiceStatus,
} from "@/types/invoice";

const STATUS_CLASSES: Record<InvoiceStatus, string> = {
  uploaded: "bg-surface-container text-on-surface-variant border border-outline-variant",
  ocr_processing: "bg-primary-container text-on-primary-container border border-primary/50",
  for_review: "bg-warning-container text-on-warning-container",
  confirmed: "bg-primary-container text-on-primary-container border border-primary",
  exported: "bg-success-container text-on-success-container",
  ocr_error: "bg-error-container text-on-error-container",
  rejected: "bg-surface-container-high text-on-surface-variant",
};

export function StatusBadge({
  status,
  size = "sm",
}: {
  status: InvoiceStatus;
  size?: "xs" | "sm";
}) {
  const cls = STATUS_CLASSES[status] ?? STATUS_CLASSES.uploaded;
  const label = INVOICE_STATUS_LABELS[status] ?? status;

  return (
    <span
      className={`inline-flex items-center rounded-[4px] whitespace-nowrap ${cls} ${
        size === "xs"
          ? "px-sm py-xs text-label-md"
          : "px-sm py-xs text-label-md"
      }`}
    >
      {label}
    </span>
  );
}
