import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateInvoicesCsv } from "@/lib/csv/export";
import type { Invoice } from "@/types/invoice";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Neprijavljen uporabnik." }, { status: 401 });
  }

  const { data: exportRow, error } = await supabase
    .from("csv_exports")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error || !exportRow) {
    return NextResponse.json({ error: "Izvoz ni bil najden." }, { status: 404 });
  }

  if (exportRow.storage_path) {
    const { data: fileBlob, error: dlError } = await supabase.storage
      .from("invoices")
      .download(exportRow.storage_path);

    if (!dlError && fileBlob) {
      const text = await fileBlob.text();
      return new NextResponse(text, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${exportRow.file_name}"`,
        },
      });
    }
  }

  // Rezerva: ponovno sestavi CSV iz povezanih računov
  const { data: items } = await supabase
    .from("csv_export_items")
    .select("invoice_id")
    .eq("export_id", id);

  const ids = (items ?? []).map((item) => item.invoice_id);
  const { data: invoices } =
    ids.length > 0
      ? await supabase
          .from("invoices")
          .select("*")
          .eq("user_id", user.id)
          .in("id", ids)
      : { data: [] };

  const csvContent = generateInvoicesCsv((invoices ?? []) as Invoice[]);

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportRow.file_name}"`,
    },
  });
}
