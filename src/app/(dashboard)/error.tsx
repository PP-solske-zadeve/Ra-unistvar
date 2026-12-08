"use client";

import React from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { InlineAlert } from "@/components/ui/StateViews";

export default function DashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <>
      <PageHeader
        title="Napaka pri nalaganju"
        subtitle="Prišlo je do težave pri pridobivanju podatkov iz zalednega sistema."
      />
      <main className="flex-1 p-lg md:p-2xl flex flex-col gap-xl max-w-6xl w-full">
        <InlineAlert
          variant="error"
          title="Podatkov ni bilo mogoče naložiti"
          action={
            <button
              type="button"
              onClick={reset}
              className="px-lg py-sm rounded-[4px] bg-error text-on-error text-label-lg hover:opacity-95 transition-opacity duration-100"
            >
              Poskusi znova
            </button>
          }
        >
          Prišlo je do začasne prekinitve povezave z zalednim sistemom. Vaši shranjeni podatki so varni.
        </InlineAlert>
      </main>
    </>
  );
}
