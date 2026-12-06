import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { insertAuditLog } from "@/lib/invoices/audit";
import { parseDecimal } from "@/lib/validation/invoice";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Za to dejanje se morate prijaviti." },
      { status: 401 },
    );
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json(
      { error: "Neveljavna zahteva." },
      { status: 400 },
    );
  }

  const mode = body.mode === "manual" ? "manual" : "upload";

  if (mode === "upload") {
    const id = typeof body.id === "string" ? body.id : undefined;
    const filePath = typeof body.file_path === "string" ? body.file_path : null;
    const fileName = typeof body.file_name === "string" ? body.file_name : null;
    const fileMime = typeof body.file_mime === "string" ? body.file_mime : null;
    const fileSize = typeof body.file_size === "number" ? body.file_size : null;

    if (!filePath || !fileName) {
      return NextResponse.json(
        { error: "Manjkajo podatki o naloženi datoteki." },
        { status: 400 },
      );
    }

    if (!filePath.startsWith(`${user.id}/`)) {
      return NextResponse.json(
        { error: "Neveljavna pot datoteke." },
        { status: 403 },
      );
    }

    const { data, error } = await supabase
      .from("invoices")
      .insert({
        ...(id ? { id } : {}),
        user_id: user.id,
        status: "uploaded",
        file_path: filePath,
        file_name: fileName,
        file_mime: fileMime,
        file_size: fileSize,
        currency: "EUR",
      })
      .select()
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message ?? "Napaka pri shranjevanju računa." },
        { status: 500 },
      );
    }

    await insertAuditLog(supabase, {
      invoiceId: data.id,
      userId: user.id,
      action: "created",
      note: `Naložena datoteka: ${fileName}`,
    });

    return NextResponse.json({ invoice: data }, { status: 201 });
  }

  // Ročni vnos računa brez dokumenta
  const { data, error } = await supabase
    .from("invoices")
    .insert({
      user_id: user.id,
      status: "for_review",
      supplier_name: body.supplier_name?.trim() || null,
      supplier_vat_id: body.supplier_vat_id?.trim()?.toUpperCase() || null,
      invoice_number: body.invoice_number?.trim() || null,
      issue_date: body.issue_date || null,
      due_date: body.due_date || null,
      net_amount: parseDecimal(body.net_amount),
      vat_rate: parseDecimal(body.vat_rate),
      vat_amount: parseDecimal(body.vat_amount),
      gross_amount: parseDecimal(body.gross_amount),
      currency: (body.currency || "EUR").toUpperCase(),
      iban: body.iban?.trim()?.toUpperCase() || null,
      reference: body.reference?.trim()?.toUpperCase() || null,
      ocr_confidence: {},
      has_low_confidence: false,
    })
    .select()
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Napaka pri ustvarjanju računa." },
      { status: 500 },
    );
  }

  await insertAuditLog(supabase, {
    invoiceId: data.id,
    userId: user.id,
    action: "manual_created",
    note: "Ročno vnesen račun brez priloženega dokumenta.",
  });

  return NextResponse.json({ invoice: data }, { status: 201 });
}
