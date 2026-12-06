import { AuthForm } from "@/components/auth/AuthForm";
import { getSupabaseEnv } from "@/lib/supabase/env";

export default function RegistracijaPage() {
  const isConfigured = Boolean(getSupabaseEnv());

  return <AuthForm mode="register" isConfigured={isConfigured} />;
}
