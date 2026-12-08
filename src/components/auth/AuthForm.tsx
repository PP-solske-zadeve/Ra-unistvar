"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Receipt, Loader2, LogIn, AlertCircle, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/ToastProvider";
import { InlineAlert } from "@/components/ui/StateViews";
import { DEMO_EMAIL, DEMO_PASSWORD } from "@/lib/seed/constants";

interface AuthFormProps {
  isConfigured: boolean;
  nextPath?: string;
}

export function AuthForm({ isConfigured, nextPath = "/" }: AuthFormProps) {
  const router = useRouter();
  const { showToast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    if (!isConfigured) {
      setErrorMessage(
        "Povezava s storitvijo Supabase še ni nastavljena. Dodajte okoljski spremenljivki NEXT_PUBLIC_SUPABASE_URL in NEXT_PUBLIC_SUPABASE_ANON_KEY.",
      );
      return;
    }

    if (!email.trim() || !password) {
      setErrorMessage("Vnesite e-poštni naslov in geslo.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setErrorMessage(
          error.message === "Invalid login credentials"
            ? "Napačen e-poštni naslov ali geslo."
            : `Prijava ni bila uspešna: ${error.message}`,
        );
        return;
      }

      showToast({
        type: "success",
        title: "Prijava uspešna",
        description: "Dobrodošli v sistemu Avtomatski Računi.",
      });
      router.push(nextPath.startsWith("/") ? nextPath : "/");
      router.refresh();
    } catch {
      setErrorMessage("Pri povezavi s strežnikom je prišlo do nepričakovane napake.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin() {
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
    setErrorMessage(null);

    if (!isConfigured) {
      setErrorMessage(
        "Povezava s Supabase še ni nastavljena v okoljskih spremenljivkah.",
      );
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: DEMO_EMAIL,
        password: DEMO_PASSWORD,
      });

      if (error) {
        setErrorMessage(
          "Demo uporabnik še ni ustvarjen v Supabase Auth ali geslo ni nastavljeno. Navodila najdete v datoteki README.",
        );
        return;
      }

      showToast({
        type: "success",
        title: "Prijavljeni ste kot demo uporabnik",
        description: "Ob prvi prijavi se samodejno pripravijo vzorčni računi.",
      });
      router.push("/");
      router.refresh();
    } catch {
      setErrorMessage("Prijava v demo račun ni bila uspešna.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh w-full flex flex-col justify-center items-center px-4 sm:px-6 py-8 sm:py-12 bg-surface text-on-surface">
      <div className="w-full max-w-[448px] mx-auto flex flex-col gap-6">
        <div className="flex items-center justify-center gap-md">
          <div className="w-10 h-10 rounded-[4px] bg-primary text-on-primary flex items-center justify-center shrink-0">
            <Receipt className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="flex flex-col">
            <span className="text-headline-md text-on-surface">Avtomatski Računi</span>
            <span className="text-label-md text-on-surface-variant">
              Evidenca in avtomatizacija prejetih računov
            </span>
          </div>
        </div>

        <div className="w-full rounded-[4px] border border-outline-variant bg-surface-container-lowest p-6 sm:p-8 flex flex-col gap-5">
          <div className="flex flex-col gap-xs">
            <h1 className="text-headline-md text-on-surface">Prijava v sistem</h1>
            <p className="text-body-sm text-on-surface-variant">
              Vnesite svoje podatke za dostop do prejetih računov, pregleda OCR in izvozov CSV.
            </p>
          </div>

          {!isConfigured && (
            <InlineAlert variant="warning" title="Manjka nastavitev baze">
              Okoljski spremenljivki <code>NEXT_PUBLIC_SUPABASE_URL</code> in{" "}
              <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> še nista nastavljeni.
            </InlineAlert>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-md rounded-[4px] border border-error bg-error-container p-md text-body-sm text-on-error-container"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-error" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-lg" noValidate>
            <div className="flex flex-col gap-xs">
              <label htmlFor="email" className="text-label-md text-on-surface">
                E-poštni naslov
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ime.priimek@podjetje.si"
                className="w-full rounded-[4px] border border-outline-variant bg-surface-container-lowest px-md py-sm text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-xs">
              <label htmlFor="password" className="text-label-md text-on-surface">
                Geslo
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Vnesite geslo"
                className="w-full rounded-[4px] border border-outline-variant bg-surface-container-lowest px-md py-sm text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-sm rounded-[4px] bg-primary px-lg py-sm text-label-lg text-on-primary hover:opacity-95 disabled:opacity-60 transition-opacity duration-100"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              Prijava
            </button>
          </form>

          <div className="pt-4 border-t border-outline-variant">
            <div className="rounded-[4px] bg-surface-container-low border border-outline-variant p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col gap-1 min-w-0">
                <p className="text-label-md text-on-surface flex items-center gap-xs">
                  <Sparkles className="h-3.5 w-3.5 text-on-primary-container shrink-0" />
                  Demo dostop za preizkus
                </p>
                <p className="text-body-sm text-on-surface-variant tabular-nums truncate">
                  {DEMO_EMAIL}
                </p>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={handleDemoLogin}
                className="w-full sm:w-auto shrink-0 rounded-[4px] border border-outline-variant bg-surface-container-lowest px-4 py-2 text-label-md text-on-surface hover:bg-surface-container transition-colors duration-100 disabled:opacity-60"
              >
                Demo prijava
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
