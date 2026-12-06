import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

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
    .select("id, file_path, file_name, file_mime")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error || !invoice) {
    return NextResponse.json({ error: "Račun ni bil najden." }, { status: 404 });
  }

  if (!invoice.file_path) {
    return NextResponse.json({ url: null });
  }

  const { data: signed, error: signError } = await supabase.storage
    .from("invoices")
    .createSignedUrl(invoice.file_path, 300);

  if (signError || !signed) {
    return NextResponse.json(
      { error: "Podpisanega URL-ja ni bilo mogoče ustvariti." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    url: signed.signedUrl,
    fileName: invoice.file_name,
    fileMime: invoice.file_mime,
  });
}
