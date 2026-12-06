import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ensureDemoSeeded } from "@/lib/seed/demoSeed";
import { InvoicesListClient } from "@/components/invoices/InvoicesListClient";
import type { Invoice } from "@/types/invoice";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 12;

export default async function RacuniPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/prijava");
  }

  await ensureDemoSeeded(supabase, user);

  const getStr = (key: string) => {
    const val = sp[key];
    return typeof val === "string" ? val : "";
  };

  const q = getStr("q").trim();
  const status = getStr("status").trim();
  const supplier = getStr("supplier").trim();
  const dateFrom = getStr("dateFrom").trim();
  const dateTo = getStr("dateTo").trim();
  const minAmount = getStr("minAmount").trim();
  const maxAmount = getStr("maxAmount").trim();
  const lowConfidence = getStr("lowConfidence") === "1";
  const overdue = getStr("overdue") === "1";

  const allowedSort = new Set([
    "created_at",
    "issue_date",
    "due_date",
    "gross_amount",
    "supplier_name",
  ]);
  const sortByRaw = getStr("sortBy");
  const sortBy = allowedSort.has(sortByRaw) ? sortByRaw : "created_at";
  const sortDir = getStr("sortDir") === "asc" ? "asc" : "desc";

  const page = Math.max(1, Number(getStr("page")) || 1);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let query = supabase
    .from("invoices")
    .select("*", { count: "exact" })
    .eq("user_id", user.id);

  if (q) {
    const safeQ = q.replace(/[,%()]/g, " ").trim();
    if (safeQ) {
      query = query.or(
        `supplier_name.ilike.%${safeQ}%,invoice_number.ilike.%${safeQ}%,supplier_vat_id.ilike.%${safeQ}%,reference.ilike.%${safeQ}%`,
      );
    }
  }
  if (status) {
    query = query.eq("status", status);
  }
  if (supplier) {
    query = query.eq("supplier_name", supplier);
  }
  if (dateFrom) {
    query = query.gte("issue_date", dateFrom);
  }
  if (dateTo) {
    query = query.lte("issue_date", dateTo);
  }
  if (minAmount !== "" && Number.isFinite(Number(minAmount))) {
    query = query.gte("gross_amount", Number(minAmount));
  }
  if (maxAmount !== "" && Number.isFinite(Number(maxAmount))) {
    query = query.lte("gross_amount", Number(maxAmount));
  }
  if (lowConfidence) {
    query = query.eq("has_low_confidence", true);
  }
  if (overdue) {
    const today = new Date().toISOString().slice(0, 10);
    query = query
      .lt("due_date", today)
      .not("status", "in", '("exported","rejected")');
  }

  query = query
    .order(sortBy, { ascending: sortDir === "asc", nullsFirst: false })
    .range(from, to);

  const [{ data: rows, count }, { data: supplierRows }] = await Promise.all([
    query,
    supabase
      .from("invoices")
      .select("supplier_name")
      .eq("user_id", user.id)
      .not("supplier_name", "is", null),
  ]);

  const uniqueSuppliers = Array.from(
    new Set(
      (supplierRows ?? [])
        .map((r) => r.supplier_name as string)
        .filter(Boolean),
    ),
  ).sort((a, b) => a.localeCompare(b, "sl"));

  return (
    <InvoicesListClient
      invoices={(rows ?? []) as Invoice[]}
      totalCount={count ?? 0}
      page={page}
      pageSize={PAGE_SIZE}
      suppliers={uniqueSuppliers}
      filters={{
        q,
        status,
        supplier,
        dateFrom,
        dateTo,
        minAmount,
        maxAmount,
        sortBy,
        sortDir,
        lowConfidence,
        overdue,
      }}
    />
  );
}
