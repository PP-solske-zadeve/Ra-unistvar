import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { InvoiceDetailClient } from "@/components/invoices/InvoiceDetailClient";
import type { Invoice, InvoiceAuditLog, InvoiceStatus } from "@/types/invoice";

export const dynamic = "force-dynamic";

export default async function RacunDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/prijava");
  }

  const { data: invoice, error } = await supabase
    .from("invoices")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single<Invoice>();

  if (error || !invoice) {
    notFound();
  }

  const { data: auditLogs } = await supabase
    .from("invoice_audit_logs")
    .select("*")
    .eq("invoice_id", id)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  let duplicates: Array<{
    id: string;
    invoice_number: string | null;
    supplier_name: string | null;
    status: InvoiceStatus;
  }> = [];

  if (invoice.supplier_name && invoice.invoice_number) {
    const { data: dupRows } = await supabase
      .from("invoices")
      .select("id, invoice_number, supplier_name, status")
      .eq("user_id", user.id)
      .neq("id", id)
      .ilike("supplier_name", invoice.supplier_name.trim())
      .ilike("invoice_number", invoice.invoice_number.trim());
    duplicates = (dupRows ?? []) as typeof duplicates;
  }

  let signedUrl: string | null = null;
  if (invoice.file_path) {
    const { data: signed } = await supabase.storage
      .from("invoices")
      .createSignedUrl(invoice.file_path, 300);
    signedUrl = signed?.signedUrl ?? null;
  }

  return (
    <InvoiceDetailClient
      initialInvoice={invoice}
      initialAuditLogs={(auditLogs ?? []) as InvoiceAuditLog[]}
      initialDuplicates={duplicates}
      initialSignedUrl={signedUrl}
      userId={user.id}
      userEmail={user.email ?? "Uporabnik"}
    />
  );
}
