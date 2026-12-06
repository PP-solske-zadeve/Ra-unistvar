import { readFile } from "node:fs/promises";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEMO_EMAIL } from "@/lib/seed/constants";
import { buildSeedInvoiceRow, DEMO_INVOICES } from "@/lib/seed/demoData";
import { generateInvoicesCsv } from "@/lib/csv/export";
import type { Invoice } from "@/types/invoice";

/**
 * Ob prvi prijavi demo uporabnika (demo@racuniavto.si) samodejno ustvari
 * 24 realističnih računov v vseh statusih, vzorčne PDF-je in 1 zgodovinski CSV izvoz.
 */
export async function ensureDemoSeeded(
  supabase: SupabaseClient,
  user: { id: string; email?: string | null },
): Promise<boolean> {
  if (!user.email || user.email.toLowerCase() !== DEMO_EMAIL) {
    return false;
  }

  const { count } = await supabase
    .from("invoices")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);

  if ((count ?? 0) > 0) {
    return false;
  }

  const now = new Date();
  const rowsToInsert = await Promise.all(
    DEMO_INVOICES.map(async (tpl) => {
      const row = buildSeedInvoiceRow(tpl, user.id, now);
      let filePath: string | null = null;
      let fileName: string | null = null;
      let fileMime: string | null = null;
      let fileSize: number | null = null;

      if (tpl.samplePdfName) {
        try {
          const pdfDiskPath = path.join(
            process.cwd(),
            "public",
            "samples",
            tpl.samplePdfName,
          );
          const buffer = await readFile(pdfDiskPath);
          const storagePath = `${user.id}/${row.id}/${tpl.samplePdfName}`;
          const { error: uploadErr } = await supabase.storage
            .from("invoices")
            .upload(storagePath, buffer, {
              contentType: "application/pdf",
              upsert: true,
            });
          if (!uploadErr) {
            filePath = storagePath;
            fileName = tpl.samplePdfName;
            fileMime = "application/pdf";
            fileSize = buffer.byteLength;
          }
        } catch {
          // Če vzorčnega PDF-ja ni na disku, ustvari zapis brez priložene datoteke
        }
      }

      return {
        ...row,
        file_path: filePath,
        file_name: fileName,
        file_mime: fileMime,
        file_size: fileSize,
      };
    }),
  );

  const { data: insertedInvoices, error: insertErr } = await supabase
    .from("invoices")
    .insert(rowsToInsert)
    .select();

  if (insertErr || !insertedInvoices) {
    return false;
  }

  // Zabeleži začetne dnevnike sprememb
  await supabase.from("invoice_audit_logs").insert(
    insertedInvoices.map((inv) => ({
      invoice_id: inv.id,
      user_id: user.id,
      action: inv.status === "exported" ? "exported" : inv.status === "confirmed" ? "confirmed" : "created",
      note: "Samodejno ustvarjen demo zapis ob prvi prijavi.",
    })),
  );

  // Ustvari en zgodovinski CSV izvoz za že izvožene račune
  const exportedRows = (insertedInvoices as Invoice[]).filter(
    (inv) => inv.status === "exported",
  );
  if (exportedRows.length > 0) {
    const exportId = crypto.randomUUID();
    const fileName = `racuniavto-demo-izvoz-${now.toISOString().slice(0, 10)}.csv`;
    const storagePath = `${user.id}/exports/${exportId}_${fileName}`;
    const csvContent = generateInvoicesCsv(exportedRows);
    const csvBytes = new TextEncoder().encode(csvContent);

    await supabase.storage.from("invoices").upload(storagePath, csvBytes, {
      contentType: "text/csv; charset=utf-8",
      upsert: true,
    });

    const totalGross = exportedRows.reduce(
      (sum, inv) => sum + Number(inv.gross_amount ?? 0),
      0,
    );

    const { data: exportRow } = await supabase
      .from("csv_exports")
      .insert({
        id: exportId,
        user_id: user.id,
        file_name: fileName,
        invoice_count: exportedRows.length,
        total_gross_amount: Math.round(totalGross * 100) / 100,
        storage_path: storagePath,
      })
      .select()
      .single();

    if (exportRow) {
      await supabase.from("csv_export_items").insert(
        exportedRows.map((inv) => ({
          export_id: exportId,
          invoice_id: inv.id,
        })),
      );
    }
  }

  return true;
}
