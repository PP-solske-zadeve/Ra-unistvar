import { AuthForm } from "@/components/auth/AuthForm";
import { getSupabaseEnv } from "@/lib/supabase/env";

export default async function PrijavaPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const isConfigured = Boolean(getSupabaseEnv());

  return (
    <AuthForm
      mode="login"
      isConfigured={isConfigured}
      nextPath={params.next ?? "/"}
    />
  );
}
