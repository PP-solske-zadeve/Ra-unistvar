import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ExportsHistoryClient } from "@/components/exports/ExportsHistoryClient";
import type { CsvExport } from "@/types/invoice";

export const dynamic = "force-dynamic";

export default async function IzvoziPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/prijava");
  }

  const { data: exportsList } = await supabase
    .from("csv_exports")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  return <ExportsHistoryClient exportsList={(exportsList ?? []) as CsvExport[]} />;
}
