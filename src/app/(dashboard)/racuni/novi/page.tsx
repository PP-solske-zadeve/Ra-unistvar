import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { UploadAndManualClient } from "@/components/invoices/UploadAndManualClient";

export const dynamic = "force-dynamic";

export default async function NoviRacunPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/prijava");
  }

  return <UploadAndManualClient userId={user.id} />;
}
