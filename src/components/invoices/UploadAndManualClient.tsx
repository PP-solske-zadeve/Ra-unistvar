"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  UploadCloud,
  Camera,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  PenLine,
  ArrowRight,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { extractInvoiceWithOcr } from "@/lib/ocr/extract";
import { validateInvoiceForm, type InvoiceFormValues } from "@/lib/validation/invoice";
import { useToast } from "@/components/ui/ToastProvider";
import { StatusBadge } from "@/components/invoices/StatusBadge";
import type { InvoiceStatus } from "@/types/invoice";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const ALLOWED_TYPES = ["application/pdf", "image/jpeg", "image/png"];

const SAMPLE_PDFS = [
  { fileName: "telekom-racun.pdf", label: "Telekom Slovenije d.d. (22 % DDV)" },
  { fileName: "petrol-racun.pdf", label: "Petrol d.d. (22 % DDV)" },
  { fileName: "komunala-celje-racun.pdf", label: "Komunala Celje d.o.o. (9,5 % DDV)" },
  { fileName: "novak-racunovodstvo-racun.pdf", label: "Računovodski servis Novak s.p. (22 % DDV)" },
];

interface UploadQueueItem {
  localId: string;
  file: File;
  invoiceId?: string;
  status: InvoiceStatus | "uploading" | "queued";
  progress: number;
  message: string;
  method?: string;
  error?: string;
}

const INITIAL_MANUAL_FORM: InvoiceFormValues = {
  supplier_name: "",
  supplier_vat_id: "",
  invoice_number: "",
  issue_date: new Date().toISOString().slice(0, 10),
  due_date: "",
  net_amount: "",
  vat_rate: "22",
  vat_amount: "",
  gross_amount: "",
  currency: "EUR",
  iban: "",
  reference: "",
};

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export function UploadAndManualClient({ userId }: { userId: string }) {
  const router = useRouter();
  const { showToast } = useToast();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<"upload" | "manual">("upload");
  const [dragOver, setDragOver] = useState(false);
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);

  // Stanje ročnega vnosa
  const [manualForm, setManualForm] = useState<InvoiceFormValues>(INITIAL_MANUAL_FORM);
  const [manualErrors, setManualErrors] = useState<Partial<Record<keyof InvoiceFormValues, string>>>({});
  const [manualWarnings, setManualWarnings] = useState<string[]>([]);
  const [manualSaving, setManualSaving] = useState(false);

  const updateQueueItem = (
    localId: string,
    patch: Partial<UploadQueueItem>,
  ) => {
    setQueue((prev) =>
      prev.map((item) => (item.localId === localId ? { ...item, ...patch } : item)),
    );
  };

  async function processSingleFile(item: UploadQueueItem) {
    const { localId, file } = item;
    const supabase = createClient();
    const invoiceId = crypto.randomUUID();
    const storagePath = `${userId}/${invoiceId}/${sanitizeFileName(file.name)}`;

    try {
      updateQueueItem(localId, {
        invoiceId,
        status: "uploading",
        progress: 10,
        message: "Nalaganje datoteke v zasebno shrambo…",
      });

      const { error: uploadError } = await supabase.storage
        .from("invoices")
        .upload(storagePath, file, {
          contentType: file.type || "application/octet-stream",
          upsert: false,
        });

      if (uploadError) {
        throw new Error(`Nalaganje ni uspelo: ${uploadError.message}`);
      }

      const createRes = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "upload",
          id: invoiceId,
          file_path: storagePath,
          file_name: file.name,
          file_mime: file.type || "application/octet-stream",
          file_size: file.size,
        }),
      });

      if (!createRes.ok) {
        const errBody = await createRes.json().catch(() => ({}));
        throw new Error(errBody.error || "Napaka pri ustvarjanju zapisa računa.");
      }

      updateQueueItem(localId, {
        status: "ocr_processing",
        progress: 20,
        message: "Začenjam OCR obdelavo…",
      });

      await fetch(`/api/invoices/${invoiceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent: "ocr_start" }),
      });

      const ocrResult = await extractInvoiceWithOcr(file, (prog) => {
        updateQueueItem(localId, {
          status: "ocr_processing",
          progress: Math.max(20, Math.min(95, prog.progress)),
          message: prog.message,
        });
      });

      const completeRes = await fetch(`/api/invoices/${invoiceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intent: "ocr_complete",
          method: ocrResult.method,
          ocr_raw_text: ocrResult.rawText,
          ocr_confidence: ocrResult.parsed.ocr_confidence,
          supplier_name: ocrResult.parsed.supplier_name,
          supplier_vat_id: ocrResult.parsed.supplier_vat_id,
          invoice_number: ocrResult.parsed.invoice_number,
          issue_date: ocrResult.parsed.issue_date,
          due_date: ocrResult.parsed.due_date,
          net_amount: ocrResult.parsed.net_amount,
          vat_rate: ocrResult.parsed.vat_rate,
          vat_amount: ocrResult.parsed.vat_amount,
          gross_amount: ocrResult.parsed.gross_amount,
          currency: ocrResult.parsed.currency,
          iban: ocrResult.parsed.iban,
          reference: ocrResult.parsed.reference,
        }),
      });

      if (!completeRes.ok) {
        const errBody = await completeRes.json().catch(() => ({}));
        throw new Error(errBody.error || "Napaka pri shranjevanju izvlečenih podatkov.");
      }

      updateQueueItem(localId, {
        status: "for_review",
        progress: 100,
        method:
          ocrResult.method === "pdf_text"
            ? "PDF besedilni sloj (pdf.js)"
            : "Tesseract.js OCR",
        message: ocrResult.parsed.has_low_confidence
          ? "Pripravljeno za pregled (nekatera polja imajo nižjo zanesljivost)."
          : "Uspešno razčlenjeno in pripravljeno za pregled.",
      });

      showToast({
        type: "success",
        title: `Obdelano: ${file.name}`,
        description: "Račun je pripravljen za pregled.",
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Nepričakovana napaka med obdelavo.";
      updateQueueItem(localId, {
        status: "ocr_error",
        progress: 100,
        error: msg,
        message: msg,
      });

      // Če je bil zapis že ustvarjen v bazi, zabeleži napako OCR
      await fetch(`/api/invoices/${invoiceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent: "ocr_fail", ocr_error: msg }),
      }).catch(() => null);

      showToast({
        type: "error",
        title: `Napaka pri ${file.name}`,
        description: msg,
      });
    }
  }

  function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;

    const validItems: UploadQueueItem[] = [];
    for (const file of Array.from(fileList)) {
      const isSupported =
        ALLOWED_TYPES.includes(file.type) ||
        /\.(pdf|jpe?g|png)$/i.test(file.name);

      if (!isSupported) {
        showToast({
          type: "error",
          title: "Nepodprt format datoteke",
          description: `Datoteka "${file.name}" ni PDF, JPG ali PNG.`,
        });
        continue;
      }

      if (file.size > MAX_FILE_SIZE) {
        showToast({
          type: "error",
          title: "Datoteka je prevelika",
          description: `Datoteka "${file.name}" presega omejitev 10 MB.`,
        });
        continue;
      }

      validItems.push({
        localId: crypto.randomUUID(),
        file,
        status: "queued",
        progress: 0,
        message: "V čakalni vrsti…",
      });
    }

    if (validItems.length === 0) return;
    setQueue((prev) => [...validItems, ...prev]);

    // Zaženi obdelavo za vsako datoteko zaporedno, da brskalnik ostane odziven
    void (async () => {
      for (const item of validItems) {
        await processSingleFile(item);
      }
    })();
  }

  async function handleSampleOcrTest(fileName: string) {
    try {
      const resp = await fetch(`/samples/${fileName}`);
      if (!resp.ok) {
        throw new Error("Vzorčnega PDF-ja ni bilo mogoče naložiti.");
      }
      const blob = await resp.blob();
      const file = new File([blob], fileName, { type: "application/pdf" });
      const item: UploadQueueItem = {
        localId: crypto.randomUUID(),
        file,
        status: "queued",
        progress: 0,
        message: "Pripravljam vzorčni račun…",
      };
      setQueue((prev) => [item, ...prev]);
      await processSingleFile(item);
    } catch (err) {
      showToast({
        type: "error",
        title: "Napaka pri nalaganju vzorca",
        description: err instanceof Error ? err.message : "Poskusite znova.",
      });
    }
  }

  function updateManualField(field: keyof InvoiceFormValues, value: string) {
    setManualForm((prev) => {
      const next = { ...prev, [field]: value };
      // Samodejni izračun DDV in bruto ob spremembi neto ali stopnje, če uporabnik še ni ročno popravil
      if (field === "net_amount" || field === "vat_rate") {
        const net = Number(next.net_amount.replace(",", "."));
        const rate = Number(next.vat_rate.replace(",", "."));
        if (Number.isFinite(net) && Number.isFinite(rate) && next.net_amount.trim() !== "") {
          const vat = Math.round(net * (rate / 100) * 100) / 100;
          const gross = Math.round((net + vat) * 100) / 100;
          next.vat_amount = vat.toFixed(2);
          next.gross_amount = gross.toFixed(2);
        }
      }
      return next;
    });
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validation = validateInvoiceForm(manualForm, { strictForConfirm: false });
    setManualErrors(validation.errors);
    setManualWarnings(validation.warnings);

    if (!validation.isValid) {
      showToast({
        type: "warning",
        title: "Preverite vnosna polja",
        description: "Nekatera obvezna polja niso pravilno izpolnjena.",
      });
      return;
    }

    setManualSaving(true);
    try {
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "manual",
          ...manualForm,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Shranjevanje ni uspelo.");
      }

      showToast({
        type: "success",
        title: "Račun ustvarjen",
        description: "Preusmerjam na podrobnosti računa.",
      });
      router.push(`/racuni/${data.invoice.id}`);
    } catch (err) {
      showToast({
        type: "error",
        title: "Napaka pri shranjevanju",
        description: err instanceof Error ? err.message : "Poskusite znova.",
      });
    } finally {
      setManualSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Nov prejeti račun
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Naložite PDF ali sliko za samodejni OCR izvleček ali vnesite račun ročno.
        </p>
      </div>

      {/* Zavihki */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
        <button
          type="button"
          onClick={() => setActiveTab("upload")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === "upload"
              ? "bg-teal-700 text-white"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <UploadCloud className="h-4 w-4" />
          Naloži dokumente (OCR)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("manual")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === "manual"
              ? "bg-teal-700 text-white"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <PenLine className="h-4 w-4" />
          Ročni vnos
        </button>
      </div>

      {activeTab === "upload" ? (
        <div className="space-y-6">
          {/* Povleci in spusti */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFilesSelected(e.dataTransfer.files);
            }}
            className={`rounded-2xl border-2 border-dashed p-8 sm:p-10 text-center transition-colors ${
              dragOver
                ? "border-teal-600 bg-teal-50/70"
                : "border-slate-300 bg-white hover:border-slate-400"
            }`}
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <UploadCloud className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              Povlecite in spustite račune sem
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Podprti formati: <strong>PDF, JPG, PNG</strong> • Največ{" "}
              <strong>10 MB</strong> na datoteko • Več datotek hkrati
            </p>

            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors"
              >
                <FileText className="h-4 w-4" />
                Izberi datoteke
              </button>

              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
              >
                <Camera className="h-4 w-4 text-teal-700" />
                Fotografiraj s kamero
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="application/pdf,image/jpeg,image/png"
              className="hidden"
              onChange={(e) => {
                handleFilesSelected(e.target.files);
                e.target.value = "";
              }}
            />

            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                handleFilesSelected(e.target.files);
                e.target.value = "";
              }}
            />

            <p className="mt-4 text-xs text-slate-500">
              Za PDF z besedilnim slojem uporabimo hiter izvleček prek pdf.js, za slike in skenirane PDF-je pa Tesseract.js OCR (slovenščina + angleščina).
            </p>
          </div>

          {/* Vrsta obdelave */}
          {queue.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-200 overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-50 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Obdelava dokumentov ({queue.length})
                </h3>
                <Link
                  href="/racuni"
                  className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  Pojdi na seznam računov →
                </Link>
              </div>
              {queue.map((item) => (
                <div
                  key={item.localId}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {item.file.name}
                      </span>
                      <span className="text-xs text-slate-500">
                        ({(item.file.size / 1024 / 1024).toFixed(2)} MB)
                      </span>
                      {item.status !== "uploading" && item.status !== "queued" ? (
                        <StatusBadge status={item.status} size="xs" />
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {item.status === "uploading" ? "Nalaganje" : "V vrsti"}
                        </span>
                      )}
                    </div>

                    <p className="mt-1 text-xs text-slate-600 flex items-center gap-1.5">
                      {item.status === "ocr_processing" || item.status === "uploading" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-700 shrink-0" />
                      ) : item.status === "for_review" ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      ) : item.status === "ocr_error" ? (
                        <XCircle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                      ) : null}
                      <span>{item.message}</span>
                      {item.method && (
                        <span className="text-slate-400">• {item.method}</span>
                      )}
                    </p>

                    {(item.status === "uploading" || item.status === "ocr_processing") && (
                      <div className="mt-2 h-1.5 w-full max-w-md rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-teal-600 transition-all duration-300"
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>
                    )}
                  </div>

                  {item.invoiceId && (item.status === "for_review" || item.status === "ocr_error") && (
                    <Link
                      href={`/racuni/${item.invoiceId}`}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 shrink-0"
                    >
                      Odpri za pregled
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Vzorčni PDF računi za hiter preizkus OCR */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900">
              Vzorčni PDF računi za takojšen preizkus OCR
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Če nimate svojega računa pri roki, lahko prenesete vzorec ali z enim klikom preizkusite celoten postopek nalaganja in izvlečka podatkov.
            </p>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SAMPLE_PDFS.map((sample) => (
                <div
                  key={sample.fileName}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800 truncate">
                      {sample.label}
                    </p>
                    <a
                      href={`/samples/${sample.fileName}`}
                      download
                      className="text-[11px] text-teal-700 hover:underline font-mono"
                    >
                      Prenesi {sample.fileName}
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSampleOcrTest(sample.fileName)}
                    className="shrink-0 rounded-lg border border-teal-700 bg-white px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
                  >
                    Preizkusi OCR
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleManualSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5"
        >
          {manualWarnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900 flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
              <ul className="space-y-1 text-xs">
                {manualWarnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="m_supplier" className="block text-sm font-medium text-slate-700 mb-1">
                Dobavitelj *
              </label>
              <input
                id="m_supplier"
                type="text"
                value={manualForm.supplier_name}
                onChange={(e) => updateManualField("supplier_name", e.target.value)}
                placeholder="npr. Telekom Slovenije d.d."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {manualErrors.supplier_name && (
                <p className="mt-1 text-xs text-rose-600">{manualErrors.supplier_name}</p>
              )}
            </div>

            <div>
              <label htmlFor="m_vat_id" className="block text-sm font-medium text-slate-700 mb-1">
                Davčna številka (ID za DDV)
              </label>
              <input
                id="m_vat_id"
                type="text"
                value={manualForm.supplier_vat_id}
                onChange={(e) => updateManualField("supplier_vat_id", e.target.value)}
                placeholder="SI97954794"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              {manualErrors.supplier_vat_id && (
                <p className="mt-1 text-xs text-rose-600">{manualErrors.supplier_vat_id}</p>
              )}
            </div>

            <div>
              <label htmlFor="m_inv_no" className="block text-sm font-medium text-slate-700 mb-1">
                Številka računa *
              </label>
              <input
                id="m_inv_no"
                type="text"
                value={manualForm.invoice_number}
                onChange={(e) => updateManualField("invoice_number", e.target.value)}
                placeholder="2026-00142"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              {manualErrors.invoice_number && (
                <p className="mt-1 text-xs text-rose-600">{manualErrors.invoice_number}</p>
              )}
            </div>

            <div>
              <label htmlFor="m_currency" className="block text-sm font-medium text-slate-700 mb-1">
                Valuta *
              </label>
              <input
                id="m_currency"
                type="text"
                maxLength={3}
                value={manualForm.currency}
                onChange={(e) => updateManualField("currency", e.target.value.toUpperCase())}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              {manualErrors.currency && (
                <p className="mt-1 text-xs text-rose-600">{manualErrors.currency}</p>
              )}
            </div>

            <div>
              <label htmlFor="m_issue_date" className="block text-sm font-medium text-slate-700 mb-1">
                Datum računa *
              </label>
              <input
                id="m_issue_date"
                type="date"
                value={manualForm.issue_date}
                onChange={(e) => updateManualField("issue_date", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {manualErrors.issue_date && (
                <p className="mt-1 text-xs text-rose-600">{manualErrors.issue_date}</p>
              )}
            </div>

            <div>
              <label htmlFor="m_due_date" className="block text-sm font-medium text-slate-700 mb-1">
                Datum zapadlosti
              </label>
              <input
                id="m_due_date"
                type="date"
                value={manualForm.due_date}
                onChange={(e) => updateManualField("due_date", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {manualErrors.due_date && (
                <p className="mt-1 text-xs text-rose-600">{manualErrors.due_date}</p>
              )}
            </div>

            <div>
              <label htmlFor="m_net" className="block text-sm font-medium text-slate-700 mb-1">
                Neto znesek *
              </label>
              <input
                id="m_net"
                type="text"
                inputMode="decimal"
                value={manualForm.net_amount}
                onChange={(e) => updateManualField("net_amount", e.target.value)}
                placeholder="100.00"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              {manualErrors.net_amount && (
                <p className="mt-1 text-xs text-rose-600">{manualErrors.net_amount}</p>
              )}
            </div>

            <div>
              <label htmlFor="m_vat_rate" className="block text-sm font-medium text-slate-700 mb-1">
                Stopnja DDV (%)
              </label>
              <select
                id="m_vat_rate"
                value={manualForm.vat_rate}
                onChange={(e) => updateManualField("vat_rate", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="22">22 % (splošna stopnja)</option>
                <option value="9.5">9,5 % (znižana stopnja)</option>
                <option value="5">5 % (posebna znižana)</option>
                <option value="0">0 % (oproščeno / obrnjena davčna obveznost)</option>
              </select>
            </div>

            <div>
              <label htmlFor="m_vat_amount" className="block text-sm font-medium text-slate-700 mb-1">
                Znesek DDV *
              </label>
              <input
                id="m_vat_amount"
                type="text"
                inputMode="decimal"
                value={manualForm.vat_amount}
                onChange={(e) => updateManualField("vat_amount", e.target.value)}
                placeholder="22.00"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              {manualErrors.vat_amount && (
                <p className="mt-1 text-xs text-rose-600">{manualErrors.vat_amount}</p>
              )}
            </div>

            <div>
              <label htmlFor="m_gross" className="block text-sm font-medium text-slate-700 mb-1">
                Bruto znesek *
              </label>
              <input
                id="m_gross"
                type="text"
                inputMode="decimal"
                value={manualForm.gross_amount}
                onChange={(e) => updateManualField("gross_amount", e.target.value)}
                placeholder="122.00"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              {manualErrors.gross_amount && (
                <p className="mt-1 text-xs text-rose-600">{manualErrors.gross_amount}</p>
              )}
            </div>

            <div>
              <label htmlFor="m_iban" className="block text-sm font-medium text-slate-700 mb-1">
                IBAN
              </label>
              <input
                id="m_iban"
                type="text"
                value={manualForm.iban}
                onChange={(e) => updateManualField("iban", e.target.value)}
                placeholder="SI56020100012345678"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              {manualErrors.iban && (
                <p className="mt-1 text-xs text-rose-600">{manualErrors.iban}</p>
              )}
            </div>

            <div>
              <label htmlFor="m_ref" className="block text-sm font-medium text-slate-700 mb-1">
                Sklic
              </label>
              <input
                id="m_ref"
                type="text"
                value={manualForm.reference}
                onChange={(e) => updateManualField("reference", e.target.value)}
                placeholder="SI00 2026-00142"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
            <Link
              href="/racuni"
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Prekliči
            </Link>
            <button
              type="submit"
              disabled={manualSaving}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {manualSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              Shrani račun
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
