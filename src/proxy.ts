import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Ujemi vse poti razen statičnih datotek, slik, delavca pdf.js in vzorčnih PDF-jev.
     */
    "/((?!_next/static|_next/image|favicon.ico|pdf\\.worker\\.min\\.mjs|samples/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
