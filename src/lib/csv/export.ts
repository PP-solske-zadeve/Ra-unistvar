import { formatDateSl } from "@/lib/validation/invoice";
import { INVOICE_STATUS_LABELS, type Invoice } from "@/types/invoice";

function escapeCsvCell(value: string): string {
  if (/[;"\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatDecimalComma(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "";
  }
  return value.toFixed(2).replace(".", ",");
}

/**
 * Ustvari CSV vsebino prilagojeno za slovenski Microsoft Excel:
 * - UTF-8 z BOM (\uFEFF)
 * - ločilo podpičje (;)
 * - decimalna vejica (,)
 * - datum DD.MM.YYYY
 */
export function generateInvoicesCsv(invoices: Invoice[]): string {
  const headers = [
    "Številka računa",
    "Dobavitelj",
    "Davčna številka",
    "Datum računa",
    "Datum zapadlosti",
    "Neto znesek",
    "Stopnja DDV (%)",
    "Znesek DDV",
    "Bruto znesek",
    "Valuta",
    "IBAN",
    "Sklic",
    "Status",
  ];

  const rows = invoices.map((inv) => [
    inv.invoice_number ?? "",
    inv.supplier_name ?? "",
    inv.supplier_vat_id ?? "",
    inv.issue_date ? formatDateSl(inv.issue_date) : "",
    inv.due_date ? formatDateSl(inv.due_date) : "",
    formatDecimalComma(inv.net_amount),
    formatDecimalComma(inv.vat_rate),
    formatDecimalComma(inv.vat_amount),
    formatDecimalComma(inv.gross_amount),
    inv.currency || "EUR",
    inv.iban ?? "",
    inv.reference ?? "",
    INVOICE_STATUS_LABELS[inv.status] ?? inv.status,
  ]);

  const lines = [headers, ...rows].map((row) =>
    row.map((cell) => escapeCsvCell(String(cell))).join(";"),
  );

  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
