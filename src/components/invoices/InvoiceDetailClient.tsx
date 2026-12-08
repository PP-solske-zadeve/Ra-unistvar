"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Lock,
  Unlock,
  XCircle,
  Trash2,
  AlertTriangle,
  Save,
  RefreshCw,
  FileUp,
  ExternalLink,
  History,
  FileText,
  ZoomIn,
  ZoomOut,
  Loader2,
  CopyCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { extractInvoiceWithOcr } from "@/lib/ocr/extract";
import {
  formatDateSl,
  validateInvoiceForm,
  type InvoiceFormValues,
} from "@/lib/validation/invoice";
import { PageHeader } from "@/components/ui/PageHeader";
import { InlineAlert } from "@/components/ui/StateViews";
import { StatusBadge } from "@/components/invoices/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import {
  AUDIT_ACTION_LABELS,
  INVOICE_FIELD_LABELS,
  OCR_CONFIDENCE_THRESHOLD,
  type Invoice,
  type InvoiceAuditLog,
  type InvoiceStatus,
  type OcrFieldKey,
} from "@/types/invoice";

interface DuplicateMatch {
  id: string;
  invoice_number: string | null;
  supplier_name: string | null;
  status: InvoiceStatus;
}

interface InvoiceDetailClientProps {
  initialInvoice: Invoice;
  initialAuditLogs: InvoiceAuditLog[];
  initialDuplicates: DuplicateMatch[];
  initialSignedUrl: string | null;
  userId: string;
  userEmail: string;
}

function invoiceToForm(inv: Invoice): InvoiceFormValues {
  return {
    supplier_name: inv.supplier_name ?? "",
    supplier_vat_id: inv.supplier_vat_id ?? "",
    invoice_number: inv.invoice_number ?? "",
    issue_date: inv.issue_date ?? "",
    due_date: inv.due_date ?? "",
    net_amount:
      inv.net_amount !== null && inv.net_amount !== undefined
        ? String(inv.net_amount)
        : "",
    vat_rate:
      inv.vat_rate !== null && inv.vat_rate !== undefined
        ? String(inv.vat_rate)
        : "22",
    vat_amount:
      inv.vat_amount !== null && inv.vat_amount !== undefined
        ? String(inv.vat_amount)
        : "",
    gross_amount:
      inv.gross_amount !== null && inv.gross_amount !== undefined
        ? String(inv.gross_amount)
        : "",
    currency: inv.currency || "EUR",
    iban: inv.iban ?? "",
    reference: inv.reference ?? "",
  };
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export function InvoiceDetailClient({
  initialInvoice,
  initialAuditLogs,
  initialDuplicates,
  initialSignedUrl,
  userId,
  userEmail,
}: InvoiceDetailClientProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const replaceFileRef = useRef<HTMLInputElement | null>(null);

  const [invoice, setInvoice] = useState<Invoice>(initialInvoice);
  const [auditLogs, setAuditLogs] = useState<InvoiceAuditLog[]>(initialAuditLogs);
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>(initialDuplicates);
  const [signedUrl, setSignedUrl] = useState<string | null>(initialSignedUrl);

  const [form, setForm] = useState<InvoiceFormValues>(() =>
    invoiceToForm(initialInvoice),
  );
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof InvoiceFormValues, string>>
  >({});
  const [saving, setSaving] = useState(false);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrMessage, setOcrMessage] = useState<string | null>(null);
  const [imageZoom, setImageZoom] = useState(1);

  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectionReason, setRejectionReason] = useState(
    initialInvoice.rejection_reason ?? "",
  );
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [activeBottomTab, setActiveBottomTab] = useState<"audit" | "raw_ocr">(
    "audit",
  );

  const isLocked =
    invoice.status === "confirmed" ||
    invoice.status === "exported" ||
    invoice.status === "rejected";

  const liveValidation = useMemo(
    () => validateInvoiceForm(form, { strictForConfirm: false }),
    [form],
  );

  const refreshInvoiceDetails = useCallback(async () => {
    const [detailRes, urlRes] = await Promise.all([
      fetch(`/api/invoices/${invoice.id}`),
      fetch(`/api/invoices/${invoice.id}/file-url`),
    ]);

    if (detailRes.ok) {
      const detail = await detailRes.json();
      setInvoice(detail.invoice);
      setAuditLogs(detail.auditLogs ?? []);
      setDuplicates(detail.duplicates ?? []);
      setForm(invoiceToForm(detail.invoice));
    }

    if (urlRes.ok) {
      const urlData = await urlRes.json();
      setSignedUrl(urlData.url ?? null);
    }
  }, [invoice.id]);

  useEffect(() => {
    if (!invoice.file_path) return;
    const timer = setInterval(async () => {
      const res = await fetch(`/api/invoices/${invoice.id}/file-url`);
      if (res.ok) {
        const data = await res.json();
        setSignedUrl(data.url ?? null);
      }
    }, 240_000);
    return () => clearInterval(timer);
  }, [invoice.id, invoice.file_path]);

  function updateField(field: keyof InvoiceFormValues, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  }

  function renderConfidenceBadge(field: OcrFieldKey) {
    const score = invoice.ocr_confidence?.[field];
    if (typeof score !== "number" || score === 0) return null;
    const isLow = score < OCR_CONFIDENCE_THRESHOLD;
    return (
      <span
        className={`inline-flex items-center gap-xs rounded-[4px] px-xs py-0.5 text-label-sm tabular-nums ${
          isLow
            ? "bg-warning-container text-on-warning-container border border-warning/40"
            : "bg-surface-container text-on-surface-variant"
        }`}
        title={
          isLow
            ? `Nizka zanesljivost OCR (${score} % < ${OCR_CONFIDENCE_THRESHOLD} %)`
            : `Zanesljivost OCR: ${score} %`
        }
      >
        {isLow && <AlertTriangle className="h-3 w-3" />}
        {score} %
      </span>
    );
  }

  function fieldInputClass(field: OcrFieldKey) {
    const score = invoice.ocr_confidence?.[field];
    const hasError = Boolean(fieldErrors[field]);
    const isLow =
      typeof score === "number" &&
      score > 0 &&
      score < OCR_CONFIDENCE_THRESHOLD &&
      !isLocked;

    if (hasError) {
      return "w-full rounded-[4px] border border-error bg-error-container/20 px-md py-sm text-body-md text-on-surface focus:border-error focus:outline-none disabled:bg-surface-container-low disabled:text-on-surface-variant";
    }
    if (isLow) {
      return "w-full rounded-[4px] border border-warning bg-warning-container/60 px-md py-sm text-body-md text-on-surface focus:border-primary focus:outline-none disabled:bg-surface-container-low disabled:text-on-surface-variant";
    }
    return "w-full rounded-[4px] border border-outline-variant bg-surface-container-lowest px-md py-sm text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none disabled:bg-surface-container-low disabled:text-on-surface-variant";
  }

  async function handleSaveOrConfirm(intent: "update" | "confirm") {
    const validation = validateInvoiceForm(form, {
      strictForConfirm: intent === "confirm",
    });

    setFieldErrors(validation.errors);
    if (!validation.isValid) {
      showToast({
        type: "warning",
        title:
          intent === "confirm"
            ? "Potrditev računa ni mogoča"
            : "Preverite vnosna polja",
        description: "Odpravite označene napake v obrazcu.",
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/invoices/${invoice.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intent,
          ...form,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        throw new Error(data.error || "Shranjevanje ni uspelo.");
      }

      await refreshInvoiceDetails();
      showToast({
        type: "success",
        title:
          intent === "confirm"
            ? "Račun potrjen in zaklenjen"
            : "Spremembe so shranjene",
        description:
          intent === "confirm"
            ? "Račun je pripravljen za izvoz v Excel CSV."
            : "Podatki računa so bili uspešno posodobljeni.",
      });
    } catch (err) {
      showToast({
        type: "error",
        title: "Napaka",
        description: err instanceof Error ? err.message : "Poskusite znova.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleUnlock() {
    setSaving(true);
    try {
      const res = await fetch(`/api/invoices/${invoice.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent: "unlock" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Odklepanje ni uspelo.");
      await refreshInvoiceDetails();
      showToast({
        type: "info",
        title: "Račun odklenjen",
        description: "Polja so znova odprta za urejanje.",
      });
    } catch (err) {
      showToast({
        type: "error",
        title: "Napaka pri odklepanju",
        description: err instanceof Error ? err.message : "Poskusite znova.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleRejectSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rejectionReason.trim()) {
      showToast({
        type: "warning",
        title: "Manjka razlog zavrnitve",
        description: "Vpišite jasen razlog zavrnitve računa.",
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/invoices/${invoice.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intent: "reject",
          rejection_reason: rejectionReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Zavrnitev ni uspela.");
      setShowRejectModal(false);
      await refreshInvoiceDetails();
      showToast({
        type: "info",
        title: "Račun je bil zavrnjen",
      });
    } catch (err) {
      showToast({
        type: "error",
        title: "Napaka",
        description: err instanceof Error ? err.message : "Poskusite znova.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteConfirmed() {
    setDeleting(true);
    try {
      const res = await fetch(`/api/invoices/${invoice.id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Brisanje ni uspelo.");

      showToast({
        type: "success",
        title: "Račun je bil izbrisan",
        description: "Zapis in priložena datoteka sta bila trajno odstranjena.",
      });
      router.push("/racuni");
      router.refresh();
    } catch (err) {
      showToast({
        type: "error",
        title: "Napaka pri brisanju",
        description: err instanceof Error ? err.message : "Poskusite znova.",
      });
      setDeleting(false);
    }
  }

  async function runOcrForFile(file: File) {
    setOcrRunning(true);
    setOcrMessage("Začenjam obdelavo OCR…");
    try {
      await fetch(`/api/invoices/${invoice.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent: "ocr_start" }),
      });

      const ocrResult = await extractInvoiceWithOcr(file, (p) => {
        setOcrMessage(p.message);
      });

      const completeRes = await fetch(`/api/invoices/${invoice.id}`, {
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
        throw new Error("Shranjevanje rezultatov OCR ni uspelo.");
      }

      await refreshInvoiceDetails();
      showToast({
        type: "success",
        title: "Obdelava OCR je zaključena",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Napaka pri OCR.";
      await fetch(`/api/invoices/${invoice.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent: "ocr_fail", ocr_error: msg }),
      });
      await refreshInvoiceDetails();
      showToast({
        type: "error",
        title: "Napaka pri OCR",
        description: msg,
      });
    } finally {
      setOcrRunning(false);
      setOcrMessage(null);
    }
  }

  async function handleReRunOcrFromSignedUrl() {
    if (!signedUrl) return;
    setOcrRunning(true);
    setOcrMessage("Prenašanje dokumenta za ponovni OCR…");
    try {
      const resp = await fetch(signedUrl);
      if (!resp.ok) throw new Error("Dokumenta ni bilo mogoče prenesti.");
      const blob = await resp.blob();
      const file = new File([blob], invoice.file_name || "dokument.pdf", {
        type: invoice.file_mime || blob.type,
      });
      await runOcrForFile(file);
    } catch (err) {
      setOcrRunning(false);
      setOcrMessage(null);
      showToast({
        type: "error",
        title: "Napaka",
        description: err instanceof Error ? err.message : "Ponovni OCR ni uspel.",
      });
    }
  }

  async function handleReplaceFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast({
        type: "error",
        title: "Datoteka presega omejitev",
        description: "Največja dovoljena velikost datoteke je 10 MB.",
      });
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const newPath = `${userId}/${invoice.id}/${Date.now()}_${sanitizeFileName(file.name)}`;
      const { error: uploadErr } = await supabase.storage
        .from("invoices")
        .upload(newPath, file, {
          contentType: file.type || "application/octet-stream",
        });

      if (uploadErr) throw new Error(uploadErr.message);

      const res = await fetch(`/api/invoices/${invoice.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intent: "replace_file",
          file_path: newPath,
          file_name: file.name,
          file_mime: file.type || "application/octet-stream",
          file_size: file.size,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Zamenjava datoteke ni uspela.");
      }

      await refreshInvoiceDetails();
      showToast({
        type: "success",
        title: "Dokument je bil zamenjan",
        description: "Po želji lahko zaženete ponovni OCR na novem dokumentu.",
      });
    } catch (err) {
      showToast({
        type: "error",
        title: "Napaka",
        description: err instanceof Error ? err.message : "Zamenjava ni uspela.",
      });
    } finally {
      setSaving(false);
    }
  }

  const isPdf =
    invoice.file_mime === "application/pdf" ||
    Boolean(invoice.file_name?.toLowerCase().endsWith(".pdf"));

  return (
    <>
      <PageHeader
        backLink={
          <Link
            href="/racuni"
            className="inline-flex items-center gap-xs text-label-md text-on-surface-variant hover:text-on-surface"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Nazaj na seznam računov
          </Link>
        }
        title={`${invoice.supplier_name || "Neznan dobavitelj"}${
          invoice.invoice_number ? ` — ${invoice.invoice_number}` : ""
        }`}
        subtitle={`Ustvarjeno: ${formatDateSl(invoice.created_at.slice(0, 10))}${
          invoice.confirmed_at
            ? ` • Potrjeno: ${formatDateSl(invoice.confirmed_at.slice(0, 10))}`
            : ""
        }${
          invoice.exported_at
            ? ` • Izvoženo: ${formatDateSl(invoice.exported_at.slice(0, 10))}`
            : ""
        }`}
        actions={
          <div className="flex flex-wrap items-center gap-sm">
            <StatusBadge status={invoice.status} />

            {invoice.status === "confirmed" && (
              <button
                type="button"
                disabled={saving}
                onClick={handleUnlock}
                className="inline-flex items-center gap-xs rounded-[4px] border border-outline-variant bg-surface-container-lowest px-md py-sm text-label-md text-on-surface hover:bg-surface-container-low disabled:opacity-60 transition-colors duration-100"
              >
                <Unlock className="h-4 w-4 text-warning" />
                Odkleni za popravek
              </button>
            )}

            {invoice.status === "rejected" && (
              <button
                type="button"
                disabled={saving}
                onClick={handleUnlock}
                className="inline-flex items-center gap-xs rounded-[4px] border border-outline-variant bg-surface-container-lowest px-md py-sm text-label-md text-on-surface hover:bg-surface-container-low disabled:opacity-60 transition-colors duration-100"
              >
                <Unlock className="h-4 w-4" />
                Vrni v pregled
              </button>
            )}

            {!isLocked && (
              <>
                <button
                  type="button"
                  disabled={saving || ocrRunning}
                  onClick={() => handleSaveOrConfirm("update")}
                  className="inline-flex items-center gap-xs rounded-[4px] border border-outline-variant bg-surface-container-lowest px-md py-sm text-label-md text-on-surface hover:bg-surface-container-low disabled:opacity-60 transition-colors duration-100"
                >
                  <Save className="h-4 w-4" />
                  Shrani
                </button>
                <button
                  type="button"
                  disabled={saving || ocrRunning}
                  onClick={() => setShowRejectModal(true)}
                  className="inline-flex items-center gap-xs rounded-[4px] border border-error bg-error-container px-md py-sm text-label-md text-on-error-container hover:opacity-95 disabled:opacity-60 transition-opacity duration-100"
                >
                  <XCircle className="h-4 w-4" />
                  Zavrni
                </button>
                <button
                  type="button"
                  disabled={saving || ocrRunning}
                  onClick={() => handleSaveOrConfirm("confirm")}
                  className="inline-flex items-center gap-xs rounded-[4px] bg-primary px-lg py-sm text-label-lg text-on-primary hover:opacity-95 disabled:opacity-60 transition-opacity duration-100"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Potrdi
                </button>
              </>
            )}

            <button
              type="button"
              disabled={saving || deleting}
              onClick={() => setShowDeleteModal(true)}
              aria-label="Izbriši račun"
              className="inline-flex items-center gap-xs rounded-[4px] border border-outline-variant bg-surface-container-lowest px-md py-sm text-label-md text-error hover:bg-error-container/40 disabled:opacity-60 transition-colors duration-100"
            >
              <Trash2 className="h-4 w-4" />
              <span className="hidden sm:inline">Izbriši</span>
            </button>
          </div>
        }
      />

      <main className="flex-1 p-lg md:p-2xl flex flex-col gap-xl max-w-6xl w-full">
        {/* Opozorilne pasice */}
        {isLocked && (
          <div className="rounded-[4px] border border-outline-variant bg-surface-container-low p-lg text-body-md text-on-surface flex items-center gap-md">
            <Lock className="h-4 w-4 text-on-surface-variant shrink-0" />
            <span>
              {invoice.status === "confirmed" &&
                "Račun je potrjen in zaklenjen za urejanje. Za naknadne spremembe izberite »Odkleni za popravek«."}
              {invoice.status === "exported" &&
                "Račun je že izvožen v CSV in trajno zaklenjen."}
              {invoice.status === "rejected" &&
                `Račun je zavrnjen. Razlog: ${invoice.rejection_reason || "Ni naveden."}`}
            </span>
          </div>
        )}

        {invoice.ocr_error && (
          <InlineAlert variant="error" title="Napaka pri obdelavi OCR">
            {invoice.ocr_error}
          </InlineAlert>
        )}

        {duplicates.length > 0 && (
          <div className="rounded-[4px] border border-warning bg-warning-container p-lg text-body-sm text-on-warning-container flex items-start gap-md">
            <CopyCheck className="h-5 w-5 text-warning shrink-0 mt-0.5" />
            <div className="flex flex-col gap-xs">
              <p className="text-title-md">Opozorilo: zaznan možen podvojen račun</p>
              <p>
                V evidenci že obstaja račun z istim dobaviteljem in številko računa:{" "}
                {duplicates.map((d, idx) => (
                  <React.Fragment key={d.id}>
                    {idx > 0 && ", "}
                    <Link
                      href={`/racuni/${d.id}`}
                      className="underline font-semibold"
                    >
                      {d.invoice_number || d.id}
                    </Link>
                  </React.Fragment>
                ))}
                .
              </p>
            </div>
          </div>
        )}

        {liveValidation.warnings.length > 0 && (
          <InlineAlert variant="warning" title="Preverite matematično ujemanje ali datume">
            <ul className="space-y-xs">
              {liveValidation.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </InlineAlert>
        )}

        {/* Dvostolpčni pogled: levo predogled dokumenta, desno obrazec */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-xl items-start">
          {/* LEVI STOLPEC */}
          <section className="lg:col-span-6 rounded-[4px] border border-outline-variant bg-surface-container-lowest overflow-hidden">
            <div className="px-lg py-md border-b border-outline-variant bg-surface-container-low flex flex-wrap items-center justify-between gap-sm">
              <div className="flex items-center gap-sm min-w-0">
                <FileText className="h-4 w-4 text-on-surface-variant shrink-0" />
                <span className="text-title-md text-on-surface truncate">
                  {invoice.file_name || "Brez priloženega dokumenta"}
                </span>
              </div>

              <div className="flex items-center gap-xs">
                {!isLocked && (
                  <>
                    <input
                      ref={replaceFileRef}
                      type="file"
                      accept="application/pdf,image/jpeg,image/png"
                      className="hidden"
                      onChange={(e) => {
                        handleReplaceFile(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => replaceFileRef.current?.click()}
                      disabled={saving || ocrRunning}
                      className="inline-flex items-center gap-xs rounded-[4px] border border-outline-variant bg-surface-container-lowest px-sm py-xs text-label-md text-on-surface hover:bg-surface-container transition-colors duration-100"
                    >
                      <FileUp className="h-3.5 w-3.5" />
                      {invoice.file_path ? "Zamenjaj" : "Priloži"}
                    </button>
                  </>
                )}

                {signedUrl && !isLocked && (
                  <button
                    type="button"
                    onClick={handleReRunOcrFromSignedUrl}
                    disabled={ocrRunning}
                    className="inline-flex items-center gap-xs rounded-[4px] border border-outline-variant bg-surface-container-lowest px-sm py-xs text-label-md text-on-surface hover:bg-surface-container disabled:opacity-60 transition-colors duration-100"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${ocrRunning ? "animate-spin" : ""}`}
                    />
                    Ponovi OCR
                  </button>
                )}

                {signedUrl && (
                  <a
                    href={signedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-xs rounded-[4px] border border-outline-variant bg-surface-container-lowest px-sm py-xs text-label-md text-on-surface hover:bg-surface-container transition-colors duration-100"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Odpri
                  </a>
                )}
              </div>
            </div>

            {ocrRunning && (
              <div className="px-lg py-sm bg-primary-container border-b border-primary/40 flex items-center gap-sm text-body-sm text-on-primary-container">
                <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                <span>{ocrMessage || "Obdelava OCR je v teku…"}</span>
              </div>
            )}

            <div className="bg-surface-container min-h-[420px] lg:min-h-[680px] flex items-center justify-center relative overflow-auto">
              {signedUrl ? (
                isPdf ? (
                  <iframe
                    title={`Predogled ${invoice.file_name || "računa"}`}
                    src={signedUrl}
                    className="w-full h-[540px] lg:h-[680px] border-0 bg-surface-container-lowest"
                  />
                ) : (
                  <div className="p-lg w-full flex flex-col items-center">
                    <div className="mb-sm flex items-center gap-sm">
                      <button
                        type="button"
                        onClick={() => setImageZoom((z) => Math.max(0.6, z - 0.2))}
                        aria-label="Pomanjšaj sliko"
                        className="rounded-[4px] border border-outline-variant bg-surface-container-lowest p-xs text-on-surface hover:bg-surface-container-low"
                      >
                        <ZoomOut className="h-4 w-4" />
                      </button>
                      <span className="text-label-md text-on-surface-variant tabular-nums">
                        {Math.round(imageZoom * 100)} %
                      </span>
                      <button
                        type="button"
                        onClick={() => setImageZoom((z) => Math.min(2.4, z + 0.2))}
                        aria-label="Povečaj sliko"
                        className="rounded-[4px] border border-outline-variant bg-surface-container-lowest p-xs text-on-surface hover:bg-surface-container-low"
                      >
                        <ZoomIn className="h-4 w-4" />
                      </button>
                    </div>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={signedUrl}
                      alt={invoice.file_name || "Slika računa"}
                      style={{
                        transform: `scale(${imageZoom})`,
                        transformOrigin: "top center",
                      }}
                      className="max-w-full rounded-[4px] border border-outline-variant transition-transform"
                    />
                  </div>
                )
              ) : (
                <div className="p-2xl text-center max-w-[20rem] flex flex-col items-center gap-sm">
                  <FileText className="h-10 w-10 text-outline" />
                  <p className="text-title-md text-on-surface">
                    Dokument ni priložen
                  </p>
                  <p className="text-body-sm text-on-surface-variant">
                    Ta račun je bil vnesen ročno ali vzorčno brez skenirane datoteke. Zgoraj lahko kadar koli priložite PDF ali sliko.
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* DESNI STOLPEC: Obrazec */}
          <section className="lg:col-span-6 rounded-[4px] border border-outline-variant bg-surface-container-lowest p-lg md:p-xl flex flex-col gap-lg">
            <div className="border-b border-outline-variant pb-md flex flex-col gap-xs">
              <h2 className="text-headline-sm text-on-surface">Podatki računa</h2>
              <p className="text-body-sm text-on-surface-variant">
                Rumeno označena polja imajo zanesljivost OCR pod{" "}
                {OCR_CONFIDENCE_THRESHOLD} % in zahtevajo ročno preverjanje.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-lg">
              <div className="sm:col-span-2 flex flex-col gap-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="f_supplier" className="text-label-md text-on-surface">
                    Dobavitelj *
                  </label>
                  {renderConfidenceBadge("supplier_name")}
                </div>
                <input
                  id="f_supplier"
                  type="text"
                  disabled={isLocked}
                  value={form.supplier_name}
                  onChange={(e) => updateField("supplier_name", e.target.value)}
                  className={fieldInputClass("supplier_name")}
                />
                {fieldErrors.supplier_name && (
                  <p className="text-body-sm text-error">{fieldErrors.supplier_name}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="f_vat_id" className="text-label-md text-on-surface">
                    Davčna številka (ID za DDV)
                  </label>
                  {renderConfidenceBadge("supplier_vat_id")}
                </div>
                <input
                  id="f_vat_id"
                  type="text"
                  disabled={isLocked}
                  value={form.supplier_vat_id}
                  onChange={(e) => updateField("supplier_vat_id", e.target.value)}
                  placeholder="SI67123457"
                  className={`${fieldInputClass("supplier_vat_id")} tabular-nums`}
                />
                {fieldErrors.supplier_vat_id && (
                  <p className="text-body-sm text-error">{fieldErrors.supplier_vat_id}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="f_inv_no" className="text-label-md text-on-surface">
                    Številka računa *
                  </label>
                  {renderConfidenceBadge("invoice_number")}
                </div>
                <input
                  id="f_inv_no"
                  type="text"
                  disabled={isLocked}
                  value={form.invoice_number}
                  onChange={(e) => updateField("invoice_number", e.target.value)}
                  className={`${fieldInputClass("invoice_number")} tabular-nums`}
                />
                {fieldErrors.invoice_number && (
                  <p className="text-body-sm text-error">{fieldErrors.invoice_number}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="f_issue_date" className="text-label-md text-on-surface">
                    Datum računa *
                  </label>
                  {renderConfidenceBadge("issue_date")}
                </div>
                <input
                  id="f_issue_date"
                  type="date"
                  disabled={isLocked}
                  value={form.issue_date}
                  onChange={(e) => updateField("issue_date", e.target.value)}
                  className={`${fieldInputClass("issue_date")} tabular-nums`}
                />
                {fieldErrors.issue_date && (
                  <p className="text-body-sm text-error">{fieldErrors.issue_date}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="f_due_date" className="text-label-md text-on-surface">
                    Datum zapadlosti
                  </label>
                  {renderConfidenceBadge("due_date")}
                </div>
                <input
                  id="f_due_date"
                  type="date"
                  disabled={isLocked}
                  value={form.due_date}
                  onChange={(e) => updateField("due_date", e.target.value)}
                  className={`${fieldInputClass("due_date")} tabular-nums`}
                />
                {fieldErrors.due_date && (
                  <p className="text-body-sm text-error">{fieldErrors.due_date}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="f_net" className="text-label-md text-on-surface">
                    Neto znesek *
                  </label>
                  {renderConfidenceBadge("net_amount")}
                </div>
                <input
                  id="f_net"
                  type="text"
                  inputMode="decimal"
                  disabled={isLocked}
                  value={form.net_amount}
                  onChange={(e) => updateField("net_amount", e.target.value)}
                  className={`${fieldInputClass("net_amount")} tabular-nums`}
                />
                {fieldErrors.net_amount && (
                  <p className="text-body-sm text-error">{fieldErrors.net_amount}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="f_vat_rate" className="text-label-md text-on-surface">
                    Stopnja DDV (%)
                  </label>
                  {renderConfidenceBadge("vat_rate")}
                </div>
                <input
                  id="f_vat_rate"
                  type="text"
                  inputMode="decimal"
                  disabled={isLocked}
                  value={form.vat_rate}
                  onChange={(e) => updateField("vat_rate", e.target.value)}
                  className={`${fieldInputClass("vat_rate")} tabular-nums`}
                />
                {fieldErrors.vat_rate && (
                  <p className="text-body-sm text-error">{fieldErrors.vat_rate}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="f_vat_amount" className="text-label-md text-on-surface">
                    Znesek DDV *
                  </label>
                  {renderConfidenceBadge("vat_amount")}
                </div>
                <input
                  id="f_vat_amount"
                  type="text"
                  inputMode="decimal"
                  disabled={isLocked}
                  value={form.vat_amount}
                  onChange={(e) => updateField("vat_amount", e.target.value)}
                  className={`${fieldInputClass("vat_amount")} tabular-nums`}
                />
                {fieldErrors.vat_amount && (
                  <p className="text-body-sm text-error">{fieldErrors.vat_amount}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="f_gross" className="text-label-md text-on-surface">
                    Bruto znesek *
                  </label>
                  {renderConfidenceBadge("gross_amount")}
                </div>
                <input
                  id="f_gross"
                  type="text"
                  inputMode="decimal"
                  disabled={isLocked}
                  value={form.gross_amount}
                  onChange={(e) => updateField("gross_amount", e.target.value)}
                  className={`${fieldInputClass("gross_amount")} tabular-nums font-semibold`}
                />
                {fieldErrors.gross_amount && (
                  <p className="text-body-sm text-error">{fieldErrors.gross_amount}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="f_currency" className="text-label-md text-on-surface">
                    Valuta *
                  </label>
                  {renderConfidenceBadge("currency")}
                </div>
                <input
                  id="f_currency"
                  type="text"
                  maxLength={3}
                  disabled={isLocked}
                  value={form.currency}
                  onChange={(e) =>
                    updateField("currency", e.target.value.toUpperCase())
                  }
                  className={`${fieldInputClass("currency")} tabular-nums`}
                />
                {fieldErrors.currency && (
                  <p className="text-body-sm text-error">{fieldErrors.currency}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="f_ref" className="text-label-md text-on-surface">
                    Sklic
                  </label>
                  {renderConfidenceBadge("reference")}
                </div>
                <input
                  id="f_ref"
                  type="text"
                  disabled={isLocked}
                  value={form.reference}
                  onChange={(e) => updateField("reference", e.target.value)}
                  className={`${fieldInputClass("reference")} tabular-nums`}
                />
              </div>

              <div className="sm:col-span-2 flex flex-col gap-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="f_iban" className="text-label-md text-on-surface">
                    IBAN
                  </label>
                  {renderConfidenceBadge("iban")}
                </div>
                <input
                  id="f_iban"
                  type="text"
                  disabled={isLocked}
                  value={form.iban}
                  onChange={(e) => updateField("iban", e.target.value)}
                  className={`${fieldInputClass("iban")} tabular-nums`}
                />
                {fieldErrors.iban && (
                  <p className="text-body-sm text-error">{fieldErrors.iban}</p>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Dnevnik sprememb & surovo OCR besedilo */}
        <section className="rounded-[4px] border border-outline-variant bg-surface-container-lowest overflow-hidden">
          <div className="px-lg py-md border-b border-outline-variant bg-surface-container-low flex items-center gap-lg">
            <button
              type="button"
              onClick={() => setActiveBottomTab("audit")}
              className={`inline-flex items-center gap-xs text-label-md py-xs border-b-2 transition-colors duration-100 ${
                activeBottomTab === "audit"
                  ? "border-primary text-on-surface"
                  : "border-transparent text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <History className="h-4 w-4" />
              Dnevnik sprememb ({auditLogs.length})
            </button>

            {invoice.ocr_raw_text && (
              <button
                type="button"
                onClick={() => setActiveBottomTab("raw_ocr")}
                className={`inline-flex items-center gap-xs text-label-md py-xs border-b-2 transition-colors duration-100 ${
                  activeBottomTab === "raw_ocr"
                    ? "border-primary text-on-surface"
                    : "border-transparent text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <FileText className="h-4 w-4" />
                Izvlečeno besedilo OCR
              </button>
            )}
          </div>

          {activeBottomTab === "audit" ? (
            <div className="divide-y divide-outline-variant">
              {auditLogs.length === 0 ? (
                <p className="p-xl text-body-sm text-on-surface-variant">
                  Za ta račun še ni zabeleženih sprememb.
                </p>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="p-lg text-body-sm flex flex-col gap-xs">
                    <div className="flex flex-wrap items-center justify-between gap-sm">
                      <span className="text-title-md text-on-surface">
                        {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                      </span>
                      <span className="text-on-surface-variant tabular-nums">
                        {userEmail} •{" "}
                        {new Date(log.created_at).toLocaleString("sl-SI")}
                      </span>
                    </div>
                    {log.note && (
                      <p className="text-on-surface-variant">{log.note}</p>
                    )}
                    {log.changes && Object.keys(log.changes).length > 0 && (
                      <ul className="mt-xs space-y-xs text-on-surface-variant">
                        {Object.entries(log.changes).map(([field, delta]) => (
                          <li key={field}>
                            <span className="font-medium text-on-surface">
                              {INVOICE_FIELD_LABELS[field] ?? field}:
                            </span>{" "}
                            <span className="line-through opacity-70">
                              {delta.old !== null && delta.old !== ""
                                ? String(delta.old)
                                : "prazno"}
                            </span>{" "}
                            →{" "}
                            <span className="font-medium text-on-surface">
                              {delta.new !== null && delta.new !== ""
                                ? String(delta.new)
                                : "prazno"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            <pre className="p-xl text-body-sm text-on-surface whitespace-pre-wrap max-h-80 overflow-y-auto bg-surface-container-low">
              {invoice.ocr_raw_text}
            </pre>
          )}
        </section>
      </main>

      {/* Modal: Zavrnitev z razlogom */}
      {showRejectModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/50 p-lg"
        >
          <form
            onSubmit={handleRejectSubmit}
            className="w-full max-w-[28rem] rounded-[4px] border border-outline-variant bg-surface-container-lowest p-xl flex flex-col gap-lg"
          >
            <h3 id="reject-title" className="text-headline-md text-on-surface">
              Zavrni prejeti račun
            </h3>
            <p className="text-body-sm text-on-surface-variant">
              Vpišite razlog zavrnitve (npr. podvojen račun, napačen prejemnik ali stornirano naročilo).
            </p>
            <textarea
              required
              rows={3}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Razlog zavrnitve…"
              className="w-full rounded-[4px] border border-outline-variant bg-surface-container-lowest p-md text-body-md text-on-surface focus:border-primary focus:outline-none"
            />
            <div className="flex justify-end gap-sm">
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                className="rounded-[4px] border border-outline-variant bg-surface-container-lowest px-lg py-sm text-label-md text-on-surface hover:bg-surface-container-low"
              >
                Prekliči
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-[4px] bg-error px-lg py-sm text-label-md text-on-error hover:opacity-95 disabled:opacity-60"
              >
                Zavrni račun
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Potrditev brisanja */}
      {showDeleteModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/50 p-lg"
        >
          <div className="w-full max-w-[28rem] rounded-[4px] border border-outline-variant bg-surface-container-lowest p-xl flex flex-col gap-lg">
            <h3 id="delete-title" className="text-headline-md text-on-surface">
              Trajni izbris računa
            </h3>
            <p className="text-body-sm text-on-surface-variant">
              Ste prepričani, da želite trajno izbrisati ta račun in priloženo datoteko iz shrambe? Tega dejanja ni mogoče razveljaviti.
            </p>
            <div className="flex justify-end gap-sm">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setShowDeleteModal(false)}
                className="rounded-[4px] border border-outline-variant bg-surface-container-lowest px-lg py-sm text-label-md text-on-surface hover:bg-surface-container-low"
              >
                Prekliči
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteConfirmed}
                className="inline-flex items-center gap-xs rounded-[4px] bg-error px-lg py-sm text-label-md text-on-error hover:opacity-95 disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                Da, izbriši
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
