import type { SupabaseClient } from "@supabase/supabase-js";
import type { Invoice } from "@/types/invoice";

const TRACKED_FIELDS: (keyof Invoice)[] = [
  "status",
  "rejection_reason",
  "file_name",
  "supplier_name",
  "supplier_vat_id",
  "invoice_number",
  "issue_date",
  "due_date",
  "net_amount",
  "vat_rate",
  "vat_amount",
  "gross_amount",
  "currency",
  "iban",
  "reference",
];

export function diffInvoiceFields(
  before: Partial<Invoice>,
  after: Partial<Invoice>,
): Record<string, { old: unknown; new: unknown }> | null {
  const diff: Record<string, { old: unknown; new: unknown }> = {};

  for (const field of TRACKED_FIELDS) {
    if (!(field in after)) continue;
    const oldVal = before[field] ?? null;
    const newVal = after[field] ?? null;
    if (String(oldVal ?? "") !== String(newVal ?? "")) {
      diff[field] = { old: oldVal, new: newVal };
    }
  }

  return Object.keys(diff).length > 0 ? diff : null;
}

export async function insertAuditLog(
  supabase: SupabaseClient,
  params: {
    invoiceId: string;
    userId: string;
    action: string;
    changes?: Record<string, { old: unknown; new: unknown }> | null;
    note?: string | null;
  },
) {
  await supabase.from("invoice_audit_logs").insert({
    invoice_id: params.invoiceId,
    user_id: params.userId,
    action: params.action,
    changes: params.changes ?? null,
    note: params.note ?? null,
  });
}
