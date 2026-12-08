"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  UploadCloud,
  Camera,
  FileText,
  CheckCircle2,
  Loader2,
  PenLine,
  ArrowRight,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { extractInvoiceWithOcr } from "@/lib/ocr/extract";
import {
  validateInvoiceForm,
  type InvoiceFormValues,
} from "@/lib/validation/invoice";
import { PageHeader } from "@/components/ui/PageHeader";
import { InlineAlert } from "@/components/ui/StateViews";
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

  const [manualForm, setManualForm] = useState<InvoiceFormValues>(INITIAL_MANUAL_FORM);
  const [manualErrors, setManualErrors] = useState<Partial<Record<keyof InvoiceFormValues, string>>>({});
  const [manualWarnings, setManualWarnings] = useState<string[]>([]);
  const [manualSaving, setManualSaving] = useState(false);

  const updateQueueItem = (localId: string, patch: Partial<UploadQueueItem>) => {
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
        message: "Začenjam obdelavo OCR…",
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
        title: `Dokument obdelan: ${file.name}`,
        description: "Račun je pripravljen za pregled in potrditev.",
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Pri obdelavi je prišlo do nepričakovane napake.";
      updateQueueItem(localId, {
        status: "ocr_error",
        progress: 100,
        error: msg,
        message: msg,
      });

      await fetch(`/api/invoices/${invoiceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent: "ocr_fail", ocr_error: msg }),
      }).catch(() => null);

      showToast({
        type: "error",
        title: `Napaka pri obdelavi ${file.name}`,
        description: msg,
      });
    }
  }

  function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;

    const validItems: UploadQueueItem[] = [];
    for (const file of Array.from(fileList)) {
      const isSupported =
        ALLOWED_TYPES.includes(file.type) || /\.(pdf|jpe?g|png)$/i.test(file.name);

      if (!isSupported) {
        showToast({
          type: "error",
          title: "Nepodprt format datoteke",
          description: `Datoteka "${file.name}" ni v formatu PDF, JPG ali PNG.`,
        });
        continue;
      }

      if (file.size > MAX_FILE_SIZE) {
        showToast({
          type: "error",
          title: "Datoteka presega omejitev",
          description: `Datoteka "${file.name}" presega dovoljeno velikost 10 MB.`,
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
        throw new Error("Vzorčnega PDF dokumenta ni bilo mogoče naložiti.");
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
    if (manualErrors[field]) {
      setManualErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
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
        description: "Popravite označene napake v obrazcu pred shranjevanjem.",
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
        throw new Error(data.error || "Shranjevanje računa ni uspelo.");
      }

      showToast({
        type: "success",
        title: "Račun je bil ustvarjen",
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

  const inputClass = (hasErr?: boolean) =>
    `w-full rounded-[4px] border bg-surface-container-lowest px-md py-sm text-body-md text-on-surface focus:outline-none ${
      hasErr
        ? "border-error focus:border-error focus:ring-1 focus:ring-error"
        : "border-outline-variant focus:border-primary focus:ring-1 focus:ring-primary"
    }`;

  return (
    <>
      <PageHeader
        title="Vnos prejetega računa"
        subtitle="Naložite PDF ali sliko za samodejni izvleček OCR ali vnesite račun ročno."
      />

      <main className="flex-1 p-lg md:p-2xl flex flex-col gap-xl max-w-6xl w-full">
        {/* Zavihki načina vnosa */}
        <div className="inline-flex self-start rounded-[4px] border border-outline-variant bg-surface-container-lowest p-xs gap-xs">
          <button
            type="button"
            onClick={() => setActiveTab("upload")}
            className={`inline-flex items-center gap-sm rounded-[4px] px-lg py-sm text-label-lg transition-colors duration-100 ${
              activeTab === "upload"
                ? "bg-primary text-on-primary"
                : "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
            }`}
          >
            <UploadCloud className="h-4 w-4" />
            Naloži dokumente (OCR)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("manual")}
            className={`inline-flex items-center gap-sm rounded-[4px] px-lg py-sm text-label-lg transition-colors duration-100 ${
              activeTab === "manual"
                ? "bg-primary text-on-primary"
                : "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
            }`}
          >
            <PenLine className="h-4 w-4" />
            Ročni vnos
          </button>
        </div>

        {activeTab === "upload" ? (
          <div className="flex flex-col gap-xl">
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
              className={`rounded-[4px] border-2 border-dashed p-xl md:p-2xl text-center transition-colors duration-100 ${
                dragOver
                  ? "border-primary bg-primary-container/50"
                  : "border-outline-variant bg-surface-container-lowest hover:border-outline"
              }`}
            >
              <div className="mx-auto w-12 h-12 rounded-[4px] bg-primary-container text-on-primary-container flex items-center justify-center">
                <UploadCloud className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="mt-lg text-headline-sm text-on-surface">
                Povlecite in spustite račune v to območje
              </h2>
              <p className="mt-xs text-body-sm text-on-surface-variant">
                Podprti formati: <strong>PDF, JPG, PNG</strong> • Največ{" "}
                <strong>10 MB</strong> na datoteko • Možnost izbire več datotek hkrati
              </p>

              <div className="mt-xl flex flex-col sm:flex-row items-center justify-center gap-md">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-sm rounded-[4px] bg-primary px-lg py-sm text-label-lg text-on-primary hover:opacity-95 transition-opacity duration-100"
                >
                  <FileText className="h-4 w-4" />
                  Izberi datoteke
                </button>

                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-sm rounded-[4px] border border-outline-variant bg-surface-container-lowest px-lg py-sm text-label-lg text-on-surface hover:bg-surface-container-low transition-colors duration-100"
                >
                  <Camera className="h-4 w-4 text-on-primary-container" />
                  Fotografiraj račun s kamero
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

              <p className="mt-lg text-body-sm text-on-surface-variant">
                Za PDF z besedilnim slojem se izvede hiter izvleček z orodjem pdf.js, za slike in skenirane dokumente pa Tesseract.js OCR (slovenščina in angleščina).
              </p>
            </div>

            {/* Vrsta obdelave */}
            {queue.length > 0 && (
              <div className="rounded-[4px] border border-outline-variant bg-surface-container-lowest divide-y divide-outline-variant overflow-hidden">
                <div className="px-lg py-md bg-surface-container-low flex items-center justify-between">
                  <h3 className="text-title-md text-on-surface">
                    Obdelava dokumentov ({queue.length})
                  </h3>
                  <Link
                    href="/racuni"
                    className="text-label-md text-on-primary-container underline hover:opacity-80"
                  >
                    Pojdi na seznam računov
                  </Link>
                </div>
                {queue.map((item) => (
                  <div
                    key={item.localId}
                    className="p-lg flex flex-col sm:flex-row sm:items-center justify-between gap-md"
                  >
                    <div className="min-w-0 flex-1 flex flex-col gap-xs">
                      <div className="flex items-center gap-sm flex-wrap">
                        <span className="text-title-md text-on-surface truncate">
                          {item.file.name}
                        </span>
                        <span className="text-body-sm text-on-surface-variant tabular-nums">
                          ({(item.file.size / 1024 / 1024).toFixed(2)} MB)
                        </span>
                        {item.status !== "uploading" && item.status !== "queued" ? (
                          <StatusBadge status={item.status} size="xs" />
                        ) : (
                          <span className="inline-flex items-center rounded-[4px] bg-surface-container px-sm py-xs text-label-md text-on-surface-variant">
                            {item.status === "uploading" ? "Nalaganje" : "V vrsti"}
                          </span>
                        )}
                      </div>

                      <p className="text-body-sm text-on-surface-variant flex items-center gap-xs">
                        {item.status === "ocr_processing" || item.status === "uploading" ? (
                          <Loader2 className="h-4 w-4 animate-spin text-on-primary-container shrink-0" />
                        ) : item.status === "for_review" ? (
                          <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                        ) : item.status === "ocr_error" ? (
                          <XCircle className="h-4 w-4 text-error shrink-0" />
                        ) : null}
                        <span>{item.message}</span>
                        {item.method && (
                          <span className="text-on-surface-variant/80">• {item.method}</span>
                        )}
                      </p>

                      {(item.status === "uploading" || item.status === "ocr_processing") && (
                        <div className="mt-xs h-2 w-full max-w-[28rem] rounded-[4px] bg-surface-container overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all duration-150"
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                      )}
                    </div>

                    {item.invoiceId &&
                      (item.status === "for_review" || item.status === "ocr_error") && (
                        <Link
                          href={`/racuni/${item.invoiceId}`}
                          className="inline-flex items-center justify-center gap-xs rounded-[4px] bg-primary px-lg py-sm text-label-md text-on-primary hover:opacity-95 shrink-0"
                        >
                          Odpri za pregled
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      )}
                  </div>
                ))}
              </div>
            )}

            {/* Vzorčni PDF računi za preizkus OCR */}
            <section className="rounded-[4px] border border-outline-variant bg-surface-container-lowest p-xl flex flex-col gap-md">
              <div className="flex flex-col gap-xs">
                <h3 className="text-headline-sm text-on-surface">
                  Vzorčni PDF računi za takojšen preizkus OCR
                </h3>
                <p className="text-body-sm text-on-surface-variant">
                  Prenesite vzorčni račun ali z enim klikom preizkusite samodejni zajem in razčlenjevanje podatkov.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                {SAMPLE_PDFS.map((sample) => (
                  <div
                    key={sample.fileName}
                    className="flex items-center justify-between gap-md rounded-[4px] border border-outline-variant bg-surface-container-low px-lg py-md"
                  >
                    <div className="min-w-0 flex flex-col gap-xs">
                      <p className="text-title-md text-on-surface truncate">
                        {sample.label}
                      </p>
                      <a
                        href={`/samples/${sample.fileName}`}
                        download
                        className="text-label-md text-on-primary-container underline hover:opacity-80 tabular-nums"
                      >
                        Prenesi {sample.fileName}
                      </a>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSampleOcrTest(sample.fileName)}
                      className="shrink-0 rounded-[4px] border border-outline-variant bg-surface-container-lowest px-md py-xs text-label-md text-on-surface hover:bg-surface-container transition-colors duration-100"
                    >
                      Preizkusi OCR
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : (
          <form
            onSubmit={handleManualSubmit}
            noValidate
            className="rounded-[4px] border border-outline-variant bg-surface-container-lowest p-lg md:p-xl flex flex-col gap-xl"
          >
            {manualWarnings.length > 0 && (
              <InlineAlert variant="warning" title="Opozorilo pri zneskih ali datumih">
                <ul className="space-y-xs">
                  {manualWarnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </InlineAlert>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-lg">
              <div className="flex flex-col gap-xs">
                <label htmlFor="m_supplier" className="text-label-md text-on-surface">
                  Dobavitelj *
                </label>
                <input
                  id="m_supplier"
                  type="text"
                  value={manualForm.supplier_name}
                  onChange={(e) => updateManualField("supplier_name", e.target.value)}
                  placeholder="npr. Telekom Slovenije d.d."
                  className={inputClass(Boolean(manualErrors.supplier_name))}
                />
                {manualErrors.supplier_name && (
                  <p className="text-body-sm text-error">{manualErrors.supplier_name}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <label htmlFor="m_vat_id" className="text-label-md text-on-surface">
                  Davčna številka (ID za DDV)
                </label>
                <input
                  id="m_vat_id"
                  type="text"
                  value={manualForm.supplier_vat_id}
                  onChange={(e) => updateManualField("supplier_vat_id", e.target.value)}
                  placeholder="SI67123457"
                  className={`${inputClass(Boolean(manualErrors.supplier_vat_id))} tabular-nums`}
                />
                {manualErrors.supplier_vat_id && (
                  <p className="text-body-sm text-error">{manualErrors.supplier_vat_id}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <label htmlFor="m_inv_no" className="text-label-md text-on-surface">
                  Številka računa *
                </label>
                <input
                  id="m_inv_no"
                  type="text"
                  value={manualForm.invoice_number}
                  onChange={(e) => updateManualField("invoice_number", e.target.value)}
                  placeholder="2026-00142"
                  className={`${inputClass(Boolean(manualErrors.invoice_number))} tabular-nums`}
                />
                {manualErrors.invoice_number && (
                  <p className="text-body-sm text-error">{manualErrors.invoice_number}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <label htmlFor="m_currency" className="text-label-md text-on-surface">
                  Valuta *
                </label>
                <input
                  id="m_currency"
                  type="text"
                  maxLength={3}
                  value={manualForm.currency}
                  onChange={(e) =>
                    updateManualField("currency", e.target.value.toUpperCase())
                  }
                  className={`${inputClass(Boolean(manualErrors.currency))} tabular-nums`}
                />
                {manualErrors.currency && (
                  <p className="text-body-sm text-error">{manualErrors.currency}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <label htmlFor="m_issue_date" className="text-label-md text-on-surface">
                  Datum računa *
                </label>
                <input
                  id="m_issue_date"
                  type="date"
                  value={manualForm.issue_date}
                  onChange={(e) => updateManualField("issue_date", e.target.value)}
                  className={`${inputClass(Boolean(manualErrors.issue_date))} tabular-nums`}
                />
                {manualErrors.issue_date && (
                  <p className="text-body-sm text-error">{manualErrors.issue_date}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <label htmlFor="m_due_date" className="text-label-md text-on-surface">
                  Datum zapadlosti
                </label>
                <input
                  id="m_due_date"
                  type="date"
                  value={manualForm.due_date}
                  onChange={(e) => updateManualField("due_date", e.target.value)}
                  className={`${inputClass(Boolean(manualErrors.due_date))} tabular-nums`}
                />
                {manualErrors.due_date && (
                  <p className="text-body-sm text-error">{manualErrors.due_date}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <label htmlFor="m_net" className="text-label-md text-on-surface">
                  Neto znesek *
                </label>
                <input
                  id="m_net"
                  type="text"
                  inputMode="decimal"
                  value={manualForm.net_amount}
                  onChange={(e) => updateManualField("net_amount", e.target.value)}
                  placeholder="100,00"
                  className={`${inputClass(Boolean(manualErrors.net_amount))} tabular-nums`}
                />
                {manualErrors.net_amount && (
                  <p className="text-body-sm text-error">{manualErrors.net_amount}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <label htmlFor="m_vat_rate" className="text-label-md text-on-surface">
                  Stopnja DDV (%)
                </label>
                <select
                  id="m_vat_rate"
                  value={manualForm.vat_rate}
                  onChange={(e) => updateManualField("vat_rate", e.target.value)}
                  className={inputClass(Boolean(manualErrors.vat_rate))}
                >
                  <option value="22">22 % (splošna stopnja)</option>
                  <option value="9.5">9,5 % (znižana stopnja)</option>
                  <option value="5">5 % (posebna znižana)</option>
                  <option value="0">0 % (oproščeno / obrnjena obveznost)</option>
                </select>
              </div>

              <div className="flex flex-col gap-xs">
                <label htmlFor="m_vat_amount" className="text-label-md text-on-surface">
                  Znesek DDV *
                </label>
                <input
                  id="m_vat_amount"
                  type="text"
                  inputMode="decimal"
                  value={manualForm.vat_amount}
                  onChange={(e) => updateManualField("vat_amount", e.target.value)}
                  placeholder="22,00"
                  className={`${inputClass(Boolean(manualErrors.vat_amount))} tabular-nums`}
                />
                {manualErrors.vat_amount && (
                  <p className="text-body-sm text-error">{manualErrors.vat_amount}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <label htmlFor="m_gross" className="text-label-md text-on-surface">
                  Bruto znesek *
                </label>
                <input
                  id="m_gross"
                  type="text"
                  inputMode="decimal"
                  value={manualForm.gross_amount}
                  onChange={(e) => updateManualField("gross_amount", e.target.value)}
                  placeholder="122,00"
                  className={`${inputClass(Boolean(manualErrors.gross_amount))} tabular-nums font-semibold`}
                />
                {manualErrors.gross_amount && (
                  <p className="text-body-sm text-error">{manualErrors.gross_amount}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <label htmlFor="m_iban" className="text-label-md text-on-surface">
                  IBAN
                </label>
                <input
                  id="m_iban"
                  type="text"
                  value={manualForm.iban}
                  onChange={(e) => updateManualField("iban", e.target.value)}
                  placeholder="SI56029220019481281"
                  className={`${inputClass(Boolean(manualErrors.iban))} tabular-nums`}
                />
                {manualErrors.iban && (
                  <p className="text-body-sm text-error">{manualErrors.iban}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <label htmlFor="m_ref" className="text-label-md text-on-surface">
                  Sklic
                </label>
                <input
                  id="m_ref"
                  type="text"
                  value={manualForm.reference}
                  onChange={(e) => updateManualField("reference", e.target.value)}
                  placeholder="SI00 2026-00142"
                  className={`${inputClass()} tabular-nums`}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-md pt-lg border-t border-outline-variant">
              <Link
                href="/racuni"
                className="rounded-[4px] border border-outline-variant bg-surface-container-lowest px-lg py-sm text-label-lg text-on-surface hover:bg-surface-container-low transition-colors duration-100"
              >
                Prekliči
              </Link>
              <button
                type="submit"
                disabled={manualSaving}
                className="inline-flex items-center gap-sm rounded-[4px] bg-primary px-xl py-sm text-label-lg text-on-primary hover:opacity-95 disabled:opacity-60 transition-opacity duration-100"
              >
                {manualSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                Shrani račun
              </button>
            </div>
          </form>
        )}
      </main>
    </>
  );
}
