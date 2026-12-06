import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateInvoicesCsv } from "@/lib/csv/export";
import { insertAuditLog } from "@/lib/invoices/audit";
import type { Invoice } from "@/types/invoice";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Neprijavljen uporabnik." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const invoiceIds = Array.isArray(body?.invoiceIds)
    ? body.invoiceIds.filter((id: unknown): id is string => typeof id === "string")
    : [];

  if (invoiceIds.length === 0) {
    return NextResponse.json(
      { error: "Izberite vsaj en potrjen račun za izvoz." },
      { status: 400 },
    );
  }

  const { data: invoices, error } = await supabase
    .from("invoices")
    .select("*")
    .eq("user_id", user.id)
    .in("id", invoiceIds)
    .order("issue_date", { ascending: true });

  if (error || !invoices || invoices.length === 0) {
    return NextResponse.json(
      { error: "Izbranih računov ni bilo mogoče najti." },
      { status: 404 },
    );
  }

  const typedInvoices = invoices as Invoice[];
  const nonConfirmed = typedInvoices.filter((inv) => inv.status !== "confirmed");
  if (nonConfirmed.length > 0) {
    return NextResponse.json(
      {
        error:
          "V CSV je mogoče izvoziti samo račune v statusu 'Potrjeno'.",
      },
      { status: 400 },
    );
  }

  const exportId = crypto.randomUUID();
  const now = new Date();
  const datePart = now.toISOString().slice(0, 10);
  const timePart = now.toTimeString().slice(0, 5).replace(":", "");
  const fileName = `racuniavto-izvoz-${datePart}-${timePart}.csv`;
  const storagePath = `${user.id}/exports/${exportId}_${fileName}`;

  const exportedInvoicesPreview: Invoice[] = typedInvoices.map((inv) => ({
    ...inv,
    status: "exported",
  }));
  const csvContent = generateInvoicesCsv(exportedInvoicesPreview);
  const csvBytes = new TextEncoder().encode(csvContent);

  const { error: uploadError } = await supabase.storage
    .from("invoices")
    .upload(storagePath, csvBytes, {
      contentType: "text/csv; charset=utf-8",
      upsert: false,
    });

  if (uploadError) {
    return NextResponse.json(
      { error: `Shranjevanje CSV datoteke ni uspelo: ${uploadError.message}` },
      { status: 500 },
    );
  }

  const totalGross = typedInvoices.reduce(
    (sum, inv) => sum + Number(inv.gross_amount ?? 0),
    0,
  );

  const { data: exportRow, error: exportInsertError } = await supabase
    .from("csv_exports")
    .insert({
      id: exportId,
      user_id: user.id,
      file_name: fileName,
      invoice_count: typedInvoices.length,
      total_gross_amount: Math.round(totalGross * 100) / 100,
      storage_path: storagePath,
    })
    .select()
    .single();

  if (exportInsertError || !exportRow) {
    return NextResponse.json(
      { error: exportInsertError?.message ?? "Napaka pri zapisu zgodovine izvoza." },
      { status: 500 },
    );
  }

  await supabase.from("csv_export_items").insert(
    typedInvoices.map((inv) => ({
      export_id: exportId,
      invoice_id: inv.id,
    })),
  );

  const exportedAt = now.toISOString();
  await supabase
    .from("invoices")
    .update({ status: "exported", exported_at: exportedAt })
    .eq("user_id", user.id)
    .in(
      "id",
      typedInvoices.map((i) => i.id),
    );

  await Promise.all(
    typedInvoices.map((inv) =>
      insertAuditLog(supabase, {
        invoiceId: inv.id,
        userId: user.id,
        action: "exported",
        changes: { status: { old: "confirmed", new: "exported" } },
        note: `Izvoz CSV: ${fileName}`,
      }),
    ),
  );

  return NextResponse.json({
    export: exportRow,
    downloadUrl: `/api/exports/${exportId}/download`,
  });
}
