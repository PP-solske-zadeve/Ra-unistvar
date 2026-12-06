/**
 * Opcijska CLI skripta za ustvarjanje demo uporabnika (demo@racuniavto.si)
 * prek Supabase Admin API-ja.
 *
 * Opomba: Če uporabnika ustvarite ročno v Supabase Dashboardu (Authentication -> Users),
 * se 24 realističnih računov, 4 vzorčni PDF-ji in zgodovina izvozov ustvarijo
 * samodejno ob prvi prijavi v aplikacijo!
 */
import { createClient } from "@supabase/supabase-js";

const DEMO_EMAIL = "demo@racuniavto.si";
const DEMO_PASSWORD = "RacuniAvtoDemo2026!";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error(
    "Manjkata NEXT_PUBLIC_SUPABASE_URL in SUPABASE_SERVICE_ROLE_KEY v okoljskih spremenljivkah.",
  );
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  const { data: listData, error: listErr } = await admin.auth.admin.listUsers();
  if (listErr) throw listErr;

  const existing = listData.users.find(
    (u) => u.email?.toLowerCase() === DEMO_EMAIL,
  );

  if (existing) {
    console.log(`Demo uporabnik ${DEMO_EMAIL} že obstaja (ID: ${existing.id}).`);
    return;
  }

  const { data, error } = await admin.auth.admin.createUser({
    email: DEMO_EMAIL,
    password: DEMO_PASSWORD,
    email_confirm: true,
  });

  if (error) throw error;
  console.log(
    `Ustvarjen demo uporabnik ${DEMO_EMAIL} (ID: ${data.user.id}). Ob prvi prijavi se bodo samodejno naložili demo računi.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
