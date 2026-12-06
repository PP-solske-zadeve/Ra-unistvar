import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { diffInvoiceFields, insertAuditLog } from "@/lib/invoices/audit";
import {
  computeHasLowConfidence,
  parseDecimal,
  validateInvoiceForm,
} from "@/lib/validation/invoice";
import type { Invoice, InvoiceStatus, OcrConfidenceMap } from "@/types/invoice";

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

  const { data: invoice, error } = await supabase
    .from("invoices")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error || !invoice) {
    return NextResponse.json({ error: "Račun ni bil najden." }, { status: 404 });
  }

  const { data: auditLogs } = await supabase
    .from("invoice_audit_logs")
    .select("*")
    .eq("invoice_id", id)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  // Preveri podvojene račune (isti dobavitelj + številka računa)
  let duplicates: Array<{ id: string; invoice_number: string | null; supplier_name: string | null; status: InvoiceStatus }> = [];
  if (invoice.supplier_name && invoice.invoice_number) {
    const { data: dupRows } = await supabase
      .from("invoices")
      .select("id, invoice_number, supplier_name, status")
      .eq("user_id", user.id)
      .neq("id", id)
      .ilike("supplier_name", invoice.supplier_name.trim())
      .ilike("invoice_number", invoice.invoice_number.trim());

    duplicates = dupRows ?? [];
  }

  return NextResponse.json({
    invoice,
    auditLogs: auditLogs ?? [],
    duplicates,
  });
}

export async function PATCH(
  request: Request,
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

  const { data: existing, error: fetchError } = await supabase
    .from("invoices")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single<Invoice>();

  if (fetchError || !existing) {
    return NextResponse.json({ error: "Račun ni bil najden." }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Neveljavna zahteva." }, { status: 400 });
  }

  const intent = typeof body.intent === "string" ? body.intent : "update";

  // 1. Začetek OCR obdelave
  if (intent === "ocr_start") {
    const { data, error } = await supabase
      .from("invoices")
      .update({ status: "ocr_processing", ocr_error: null })
      .eq("id", id)
      .eq("user_id", user.id)
      .select()
      .single();

    if (error || !data) {
      return NextResponse.json({ error: error?.message ?? "Napaka pri posodobitvi." }, { status: 500 });
    }

    await insertAuditLog(supabase, {
      invoiceId: id,
      userId: user.id,
      action: "ocr_started",
      changes: { status: { old: existing.status, new: "ocr_processing" } },
    });

    return NextResponse.json({ invoice: data });
  }

  // 2. Zaključek OCR obdelave
  if (intent === "ocr_complete") {
    const confidence = (body.ocr_confidence ?? {}) as OcrConfidenceMap;
    const updates: Partial<Invoice> = {
      status: "for_review",
      supplier_name: body.supplier_name ?? null,
      supplier_vat_id: body.supplier_vat_id ?? null,
      invoice_number: body.invoice_number ?? null,
      issue_date: body.issue_date ?? null,
      due_date: body.due_date ?? null,
      net_amount: parseDecimal(body.net_amount),
      vat_rate: parseDecimal(body.vat_rate),
      vat_amount: parseDecimal(body.vat_amount),
      gross_amount: parseDecimal(body.gross_amount),
      currency: (body.currency || "EUR").toUpperCase(),
      iban: body.iban ?? null,
      reference: body.reference ?? null,
      ocr_raw_text: body.ocr_raw_text ?? null,
      ocr_confidence: confidence,
      has_low_confidence: computeHasLowConfidence(confidence),
      ocr_error: null,
    };

    const { data, error } = await supabase
      .from("invoices")
      .update(updates)
      .eq("id", id)
      .eq("user_id", user.id)
      .select()
      .single();

    if (error || !data) {
      return NextResponse.json({ error: error?.message ?? "Napaka pri shranjevanju OCR." }, { status: 500 });
    }

    await insertAuditLog(supabase, {
      invoiceId: id,
      userId: user.id,
      action: "ocr_completed",
      changes: diffInvoiceFields(existing, updates),
      note: typeof body.method === "string" ? `Metoda izvlečka: ${body.method}` : null,
    });

    return NextResponse.json({ invoice: data });
  }

  // 3. Napaka OCR
  if (intent === "ocr_fail") {
    const errorText = typeof body.ocr_error === "string" ? body.ocr_error : "Neznana napaka OCR.";
    const { data, error } = await supabase
      .from("invoices")
      .update({ status: "ocr_error", ocr_error: errorText })
      .eq("id", id)
      .eq("user_id", user.id)
      .select()
      .single();

    if (error || !data) {
      return NextResponse.json({ error: error?.message ?? "Napaka pri beleženju napake." }, { status: 500 });
    }

    await insertAuditLog(supabase, {
      invoiceId: id,
      userId: user.id,
      action: "ocr_failed",
      changes: { status: { old: existing.status, new: "ocr_error" } },
      note: errorText,
    });

    return NextResponse.json({ invoice: data });
  }

  // 4. Odklepanje za popravek
  if (intent === "unlock") {
    if (existing.status !== "confirmed" && existing.status !== "rejected") {
      return NextResponse.json(
        { error: "Odklepanje je mogoče samo za potrjene ali zavrnjene račune." },
        { status: 400 },
      );
    }

    const { data, error } = await supabase
      .from("invoices")
      .update({
        status: "for_review",
        confirmed_at: null,
        rejection_reason: null,
      })
      .eq("id", id)
      .eq("user_id", user.id)
      .select()
      .single();

    if (error || !data) {
      return NextResponse.json({ error: error?.message ?? "Napaka pri odklepanju." }, { status: 500 });
    }

    await insertAuditLog(supabase, {
      invoiceId: id,
      userId: user.id,
      action: "unlocked",
      changes: { status: { old: existing.status, new: "for_review" } },
      note: "Račun odklenjen za naknadni popravek.",
    });

    return NextResponse.json({ invoice: data });
  }

  // Vsa preostala urejanja zahtevajo, da račun ni zaklenjen
  if (existing.status === "confirmed" || existing.status === "exported") {
    return NextResponse.json(
      {
        error:
          "Račun je zaklenjen (status Potrjeno/Izvoženo). Za urejanje ga najprej odklenite.",
      },
      { status: 409 },
    );
  }

  // 5. Zamenjava priložene datoteke
  if (intent === "replace_file") {
    const newPath = typeof body.file_path === "string" ? body.file_path : null;
    const newName = typeof body.file_name === "string" ? body.file_name : null;
    const newMime = typeof body.file_mime === "string" ? body.file_mime : null;
    const newSize = typeof body.file_size === "number" ? body.file_size : null;

    if (!newPath || !newName || !newPath.startsWith(`${user.id}/`)) {
      return NextResponse.json({ error: "Neveljavni podatki datoteke." }, { status: 400 });
    }

    if (existing.file_path && existing.file_path !== newPath) {
      await supabase.storage.from("invoices").remove([existing.file_path]);
    }

    const { data, error } = await supabase
      .from("invoices")
      .update({
        file_path: newPath,
        file_name: newName,
        file_mime: newMime,
        file_size: newSize,
      })
      .eq("id", id)
      .eq("user_id", user.id)
      .select()
      .single();

    if (error || !data) {
      return NextResponse.json({ error: error?.message ?? "Napaka pri zamenjavi datoteke." }, { status: 500 });
    }

    await insertAuditLog(supabase, {
      invoiceId: id,
      userId: user.id,
      action: "file_replaced",
      changes: {
        file_name: { old: existing.file_name, new: newName },
      },
    });

    return NextResponse.json({ invoice: data });
  }

  // 6. Zavrnitev računa z razlogom
  if (intent === "reject") {
    const reason = typeof body.rejection_reason === "string" ? body.rejection_reason.trim() : "";
    if (!reason) {
      return NextResponse.json(
        { error: "Ob zavrnitvi morate vpisati razlog." },
        { status: 400 },
      );
    }

    const { data, error } = await supabase
      .from("invoices")
      .update({
        status: "rejected",
        rejection_reason: reason,
        confirmed_at: null,
      })
      .eq("id", id)
      .eq("user_id", user.id)
      .select()
      .single();

    if (error || !data) {
      return NextResponse.json({ error: error?.message ?? "Napaka pri zavrnitvi." }, { status: 500 });
    }

    await insertAuditLog(supabase, {
      invoiceId: id,
      userId: user.id,
      action: "rejected",
      changes: {
        status: { old: existing.status, new: "rejected" },
        rejection_reason: { old: existing.rejection_reason, new: reason },
      },
      note: reason,
    });

    return NextResponse.json({ invoice: data });
  }

  // 7. Shranjevanje ali potrditev obrazca
  const formValues = {
    supplier_name: String(body.supplier_name ?? ""),
    supplier_vat_id: String(body.supplier_vat_id ?? ""),
    invoice_number: String(body.invoice_number ?? ""),
    issue_date: String(body.issue_date ?? ""),
    due_date: String(body.due_date ?? ""),
    net_amount: String(body.net_amount ?? ""),
    vat_rate: String(body.vat_rate ?? ""),
    vat_amount: String(body.vat_amount ?? ""),
    gross_amount: String(body.gross_amount ?? ""),
    currency: String(body.currency ?? "EUR"),
    iban: String(body.iban ?? ""),
    reference: String(body.reference ?? ""),
  };

  const isConfirm = intent === "confirm";
  const validation = validateInvoiceForm(formValues, {
    strictForConfirm: isConfirm,
  });

  if (!validation.isValid) {
    return NextResponse.json(
      {
        error: "Popravite napake v obrazcu pred shranjevanjem.",
        fieldErrors: validation.errors,
      },
      { status: 422 },
    );
  }

  const updates: Partial<Invoice> = {
    supplier_name: formValues.supplier_name.trim() || null,
    supplier_vat_id: formValues.supplier_vat_id.trim().toUpperCase() || null,
    invoice_number: formValues.invoice_number.trim() || null,
    issue_date: formValues.issue_date.trim() || null,
    due_date: formValues.due_date.trim() || null,
    net_amount: parseDecimal(formValues.net_amount),
    vat_rate: parseDecimal(formValues.vat_rate),
    vat_amount: parseDecimal(formValues.vat_amount),
    gross_amount: parseDecimal(formValues.gross_amount),
    currency: formValues.currency.trim().toUpperCase() || "EUR",
    iban: formValues.iban.trim().toUpperCase() || null,
    reference: formValues.reference.trim().toUpperCase() || null,
    status: isConfirm
      ? "confirmed"
      : existing.status === "ocr_error" || existing.status === "uploaded"
        ? "for_review"
        : existing.status,
    confirmed_at: isConfirm ? new Date().toISOString() : existing.confirmed_at,
    rejection_reason: isConfirm ? null : existing.rejection_reason,
  };

  const { data, error } = await supabase
    .from("invoices")
    .update(updates)
    .eq("id", id)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Napaka pri shranjevanju računa." },
      { status: 500 },
    );
  }

  await insertAuditLog(supabase, {
    invoiceId: id,
    userId: user.id,
    action: isConfirm ? "confirmed" : "updated",
    changes: diffInvoiceFields(existing, updates),
  });

  return NextResponse.json({
    invoice: data,
    warnings: validation.warnings,
  });
}

export async function DELETE(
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

  const { data: existing, error: fetchError } = await supabase
    .from("invoices")
    .select("id, file_path")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (fetchError || !existing) {
    return NextResponse.json({ error: "Račun ni bil najden." }, { status: 404 });
  }

  if (existing.file_path) {
    await supabase.storage.from("invoices").remove([existing.file_path]);
  }

  const { error: deleteError } = await supabase
    .from("invoices")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (deleteError) {
    return NextResponse.json(
      { error: deleteError.message },
      { status: 500 },
    );
  }

  return NextResponse.json({ deleted: true });
}
