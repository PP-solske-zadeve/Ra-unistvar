"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, Loader2, LogIn, UserPlus, AlertCircle, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/ToastProvider";
import { DEMO_EMAIL, DEMO_PASSWORD } from "@/lib/seed/constants";

interface AuthFormProps {
  mode: "login" | "register";
  isConfigured: boolean;
  nextPath?: string;
}

export function AuthForm({ mode, isConfigured, nextPath = "/" }: AuthFormProps) {
  const router = useRouter();
  const { showToast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const isLogin = mode === "login";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    if (!isConfigured) {
      setErrorMessage(
        "Povezava s Supabase še ni nastavljena. Dodajte NEXT_PUBLIC_SUPABASE_URL in NEXT_PUBLIC_SUPABASE_ANON_KEY.",
      );
      return;
    }

    if (!email.trim() || !password) {
      setErrorMessage("Vnesite e-poštni naslov in geslo.");
      return;
    }

    if (!isLogin) {
      if (password.length < 6) {
        setErrorMessage("Geslo mora vsebovati vsaj 6 znakov.");
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage("Gesli se ne ujemata.");
        return;
      }
    }

    setLoading(true);
    try {
      const supabase = createClient();

      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setErrorMessage(
            error.message === "Invalid login credentials"
              ? "Napačen e-poštni naslov ali geslo."
              : `Prijava ni uspela: ${error.message}`,
          );
          return;
        }
        showToast({
          type: "success",
          title: "Prijava uspešna",
          description: "Dobrodošli nazaj v RačuniAvto.",
        });
        router.push(nextPath.startsWith("/") ? nextPath : "/");
        router.refresh();
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (error) {
          setErrorMessage(`Registracija ni uspela: ${error.message}`);
          return;
        }
        if (data.session) {
          showToast({
            type: "success",
            title: "Račun ustvarjen",
            description: "Prijava je bila samodejno izvedena.",
          });
          router.push("/");
          router.refresh();
        } else {
          setInfoMessage(
            "Registracija je uspela. Preverite svoj e-poštni predal za potrditev računa.",
          );
        }
      }
    } catch {
      setErrorMessage("Prišlo je do nepričakovane napake pri povezavi.");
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
          "Demo uporabnik še ni ustvarjen v Supabase Auth ali geslo ni nastavljeno. Navodila so v README.",
        );
        return;
      }

      showToast({
        type: "success",
        title: "Prijavljeni kot demo uporabnik",
        description: "Če je to prva prijava, se bodo pripravili vzorčni računi.",
      });
      router.push("/");
      router.refresh();
    } catch {
      setErrorMessage("Napaka pri prijavi v demo račun.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-center items-center px-4 py-10 bg-slate-50">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-center gap-2.5 mb-8">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight text-slate-900">
              RačuniAvto
            </span>
            <p className="text-xs text-slate-500">
              Avtomatizacija prejetih računov
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <h1 className="text-xl font-semibold text-slate-900">
            {isLogin ? "Prijava v račun" : "Ustvari nov račun"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {isLogin
              ? "Dostopajte do svojih računov, OCR pregleda in CSV izvozov."
              : "Registrirajte se z e-poštnim naslovom in geslom."}
          </p>

          {!isConfigured && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
              <span>
                Okoljski spremenljivki{" "}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> in{" "}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
                še nista nastavljeni.
              </span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {infoMessage && (
            <div
              role="status"
              className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
            >
              {infoMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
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
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Geslo
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete={isLogin ? "current-password" : "new-password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>

            {!isLogin && (
              <div>
                <label
                  htmlFor="confirmPassword"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  Potrditev gesla
                </label>
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isLogin ? (
                <LogIn className="h-4 w-4" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}
              {isLogin ? "Prijava" : "Registracija"}
            </button>
          </form>

          {isLogin && (
            <div className="mt-5 pt-5 border-t border-slate-200">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-teal-700" />
                      Demo dostop za preizkus
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5 font-mono">
                      {DEMO_EMAIL}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleDemoLogin}
                    className="shrink-0 rounded-lg border border-teal-700 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-60 transition-colors"
                  >
                    Demo prijava
                  </button>
                </div>
              </div>
            </div>
          )}

          <p className="mt-6 text-center text-sm text-slate-600">
            {isLogin ? (
              <>
                Še nimate računa?{" "}
                <Link
                  href="/registracija"
                  className="font-semibold text-teal-700 hover:text-teal-800"
                >
                  Registrirajte se
                </Link>
              </>
            ) : (
              <>
                Že imate račun?{" "}
                <Link
                  href="/prijava"
                  className="font-semibold text-teal-700 hover:text-teal-800"
                >
                  Prijavite se
                </Link>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
