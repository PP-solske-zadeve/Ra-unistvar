import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ensureDemoSeeded } from "@/lib/seed/demoSeed";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import type { Invoice, InvoiceStatus } from "@/types/invoice";

export const dynamic = "force-dynamic";

const SL_MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "maj",
  "jun",
  "jul",
  "avg",
  "sep",
  "okt",
  "nov",
  "dec",
];

export default async function DashboardHomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/prijava");
  }

  await ensureDemoSeeded(supabase, user);

  const { data: rows } = await supabase
    .from("invoices")
    .select("*")
    .eq("user_id", user.id)
    .order("issue_date", { ascending: false });

  const invoices = (rows ?? []) as Invoice[];

  const statusCounts: Record<InvoiceStatus, number> = {
    uploaded: 0,
    ocr_processing: 0,
    for_review: 0,
    confirmed: 0,
    exported: 0,
    ocr_error: 0,
    rejected: 0,
  };

  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const in7DaysDate = new Date(today.getTime() + 7 * 86_400_000);
  const in7DaysIso = in7DaysDate.toISOString().slice(0, 10);
  const currentMonthPrefix = todayIso.slice(0, 7);

  let payableThisMonth = 0;
  let dueIn7DaysCount = 0;
  let lowConfidenceCount = 0;

  const monthlyTotals = new Map<string, number>();
  const supplierTotals = new Map<string, number>();

  const attentionInvoices: Array<
    Invoice & { attentionReason: "overdue" | "ocr_error" | "for_review" }
  > = [];

  for (const inv of invoices) {
    statusCounts[inv.status] = (statusCounts[inv.status] ?? 0) + 1;

    const gross = Number(inv.gross_amount ?? 0);
    const isRejected = inv.status === "rejected";
    const isClosed = inv.status === "exported" || isRejected;

    if (!isRejected && inv.due_date?.startsWith(currentMonthPrefix)) {
      payableThisMonth += gross;
    }

    if (
      !isClosed &&
      inv.due_date &&
      inv.due_date >= todayIso &&
      inv.due_date <= in7DaysIso
    ) {
      dueIn7DaysCount += 1;
    }

    if (
      inv.has_low_confidence &&
      (inv.status === "for_review" || inv.status === "ocr_error")
    ) {
      lowConfidenceCount += 1;
    }

    if (!isRejected && inv.issue_date) {
      const ym = inv.issue_date.slice(0, 7);
      monthlyTotals.set(ym, (monthlyTotals.get(ym) ?? 0) + gross);
    }

    if (!isRejected && inv.supplier_name) {
      const sup = inv.supplier_name.trim();
      supplierTotals.set(sup, (supplierTotals.get(sup) ?? 0) + gross);
    }

    if (!isClosed && inv.due_date && inv.due_date < todayIso) {
      attentionInvoices.push({ ...inv, attentionReason: "overdue" });
    } else if (inv.status === "ocr_error") {
      attentionInvoices.push({ ...inv, attentionReason: "ocr_error" });
    } else if (inv.status === "for_review") {
      attentionInvoices.push({ ...inv, attentionReason: "for_review" });
    }
  }

  // Pripravi zadnjih 6 mesecev za graf
  const monthlyData: Array<{ monthLabel: string; amount: number }> = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    monthlyData.push({
      monthLabel: `${SL_MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
      amount: Math.round((monthlyTotals.get(ym) ?? 0) * 100) / 100,
    });
  }

  const topSuppliers = Array.from(supplierTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([supplier, amount]) => ({
      supplier: supplier.length > 20 ? `${supplier.slice(0, 18)}…` : supplier,
      amount: Math.round(amount * 100) / 100,
    }));

  // Razvrsti "Zahteva pozornost": najprej napake OCR in zapadli, nato za pregled
  const priority = { ocr_error: 0, overdue: 1, for_review: 2 };
  attentionInvoices.sort(
    (a, b) => priority[a.attentionReason] - priority[b.attentionReason],
  );

  return (
    <DashboardClient
      totalInvoices={invoices.length}
      statusCounts={statusCounts}
      payableThisMonth={Math.round(payableThisMonth * 100) / 100}
      dueIn7DaysCount={dueIn7DaysCount}
      lowConfidenceCount={lowConfidenceCount}
      monthlyData={monthlyData}
      topSuppliers={topSuppliers}
      attentionInvoices={attentionInvoices}
    />
  );
}
