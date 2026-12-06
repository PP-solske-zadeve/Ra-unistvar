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
    net_amount: inv.net_amount !== null && inv.net_amount !== undefined ? String(inv.net_amount) : "",
    vat_rate: inv.vat_rate !== null && inv.vat_rate !== undefined ? String(inv.vat_rate) : "22",
    vat_amount: inv.vat_amount !== null && inv.vat_amount !== undefined ? String(inv.vat_amount) : "",
    gross_amount: inv.gross_amount !== null && inv.gross_amount !== undefined ? String(inv.gross_amount) : "",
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

  const [form, setForm] = useState<InvoiceFormValues>(() => invoiceToForm(initialInvoice));
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof InvoiceFormValues, string>>>({});
  const [saving, setSaving] = useState(false);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrMessage, setOcrMessage] = useState<string | null>(null);
  const [imageZoom, setImageZoom] = useState(1);

  // Modali za zavrnitev in brisanje
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectionReason, setRejectionReason] = useState(initialInvoice.rejection_reason ?? "");
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [activeBottomTab, setActiveBottomTab] = useState<"audit" | "raw_ocr">("audit");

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

  // Osveži podpisani URL pred potekom (vsakih 4 min)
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
        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
          isLow
            ? "bg-amber-100 text-amber-900 border border-amber-300"
            : "bg-slate-100 text-slate-600"
        }`}
        title={
          isLow
            ? `Nizka zanesljivost OCR (${score} % < ${OCR_CONFIDENCE_THRESHOLD} %)`
            : `Zanesljivost OCR: ${score} %`
        }
      >
        {isLow && <AlertTriangle className="h-2.5 w-2.5" />}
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
      return "w-full rounded-lg border border-rose-400 bg-rose-50/40 px-3 py-2 text-sm text-slate-900 focus:border-rose-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-600";
    }
    if (isLow) {
      return "w-full rounded-lg border border-amber-400 bg-amber-50/70 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-600";
    }
    return "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-600";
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
            ? "Potrditev ni mogoča"
            : "Preverite vnosna polja",
        description: "Odpravite rdeče označene napake v obrazcu.",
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
        title: intent === "confirm" ? "Račun potrjen in zaklenjen" : "Spremembe shranjene",
        description:
          intent === "confirm"
            ? "Račun je pripravljen za izvoz v CSV."
            : "Podatki računa so bili posodobljeni.",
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
        description: "Polja so znova na voljo za urejanje.",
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
        description: "Vpišite razlog, zakaj ste račun zavrnili.",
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
        title: "Račun zavrnjen",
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
        title: "Račun izbrisan",
        description: "Zapis in priložena datoteka sta bila odstranjena.",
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
    setOcrMessage("Začenjam OCR obdelavo…");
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
        title: "OCR obdelava zaključena",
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
        title: "Napaka OCR",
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
      const file = new File(
        [blob],
        invoice.file_name || "dokument.pdf",
        { type: invoice.file_mime || blob.type },
      );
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
        title: "Datoteka je prevelika",
        description: "Največja dovoljena velikost je 10 MB.",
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
        title: "Dokument zamenjan",
        description: "Po želji lahko zdaj zaženete OCR na novem dokumentu.",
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
    <div className="space-y-6">
      {/* Glava */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/racuni"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Nazaj na seznam računov
          </Link>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              {invoice.supplier_name || "Neznan dobavitelj"}
              {invoice.invoice_number ? ` — ${invoice.invoice_number}` : ""}
            </h1>
            <StatusBadge status={invoice.status} />
          </div>
          <p className="text-xs text-slate-500">
            Ustvarjeno: {formatDateSl(invoice.created_at.slice(0, 10))}
            {invoice.confirmed_at && ` • Potrjeno: ${formatDateSl(invoice.confirmed_at.slice(0, 10))}`}
            {invoice.exported_at && ` • Izvoženo: ${formatDateSl(invoice.exported_at.slice(0, 10))}`}
          </p>
        </div>

        {/* Akcijski gumbi */}
        <div className="flex flex-wrap items-center gap-2">
          {invoice.status === "confirmed" && (
            <button
              type="button"
              disabled={saving}
              onClick={handleUnlock}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <Unlock className="h-4 w-4 text-amber-600" />
              Odkleni za popravek
            </button>
          )}

          {invoice.status === "rejected" && (
            <button
              type="button"
              disabled={saving}
              onClick={handleUnlock}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                Shrani
              </button>
              <button
                type="button"
                disabled={saving || ocrRunning}
                onClick={() => setShowRejectModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
              >
                <XCircle className="h-4 w-4" />
                Zavrni
              </button>
              <button
                type="button"
                disabled={saving || ocrRunning}
                onClick={() => handleSaveOrConfirm("confirm")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60"
          >
            <Trash2 className="h-4 w-4" />
            <span className="hidden sm:inline">Izbriši</span>
          </button>
        </div>
      </div>

      {/* Opozorilne pasice */}
      {isLocked && (
        <div className="rounded-xl border border-slate-200 bg-slate-100 p-3.5 text-sm text-slate-700 flex items-center gap-2.5">
          <Lock className="h-4 w-4 text-slate-500 shrink-0" />
          <span>
            {invoice.status === "confirmed" &&
              "Račun je potrjen in zaklenjen za urejanje. Za spremembe kliknite 'Odkleni za popravek'."}
            {invoice.status === "exported" &&
              "Račun je že izvožen v CSV in trajno zaklenjen."}
            {invoice.status === "rejected" &&
              `Račun je zavrnjen. Razlog: ${invoice.rejection_reason || "Ni naveden"}`}
          </span>
        </div>
      )}

      {invoice.ocr_error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Napaka pri obdelavi OCR</p>
            <p className="text-xs mt-0.5">{invoice.ocr_error}</p>
          </div>
        </div>
      )}

      {duplicates.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900 flex items-start gap-2.5">
          <CopyCheck className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Opozorilo: možen podvojen račun</p>
            <p className="text-xs mt-0.5">
              V bazi že obstaja račun z istim dobaviteljem in številko računa:{" "}
              {duplicates.map((d, idx) => (
                <React.Fragment key={d.id}>
                  {idx > 0 && ", "}
                  <Link
                    href={`/racuni/${d.id}`}
                    className="underline font-semibold hover:text-amber-950"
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
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
          <ul className="text-xs space-y-1">
            {liveValidation.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Dvostolpčni pogled: levo dokument, desno obrazec */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEVI STOLPEC: Predogled dokumenta */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="h-4 w-4 text-slate-500 shrink-0" />
              <span className="text-xs font-semibold text-slate-800 truncate">
                {invoice.file_name || "Brez priloženega dokumenta"}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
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
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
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
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${ocrRunning ? "animate-spin" : ""}`} />
                  Ponovi OCR
                </button>
              )}

              {signedUrl && (
                <a
                  href={signedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Odpri
                </a>
              )}
            </div>
          </div>

          {ocrRunning && (
            <div className="px-4 py-2.5 bg-sky-50 border-b border-sky-200 flex items-center gap-2 text-xs text-sky-800">
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
              <span>{ocrMessage || "Obdelava OCR v teku…"}</span>
            </div>
          )}

          <div className="bg-slate-100 min-h-[420px] lg:min-h-[680px] flex items-center justify-center relative overflow-auto">
            {signedUrl ? (
              isPdf ? (
                <iframe
                  title={`Predogled ${invoice.file_name || "računa"}`}
                  src={signedUrl}
                  className="w-full h-[540px] lg:h-[680px] border-0 bg-white"
                />
              ) : (
                <div className="p-4 w-full flex flex-col items-center">
                  <div className="mb-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setImageZoom((z) => Math.max(0.6, z - 0.2))}
                      aria-label="Pomanjšaj sliko"
                      className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-xs font-mono text-slate-600">
                      {Math.round(imageZoom * 100)} %
                    </span>
                    <button
                      type="button"
                      onClick={() => setImageZoom((z) => Math.min(2.4, z + 0.2))}
                      aria-label="Povečaj sliko"
                      className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={signedUrl}
                    alt={invoice.file_name || "Slika računa"}
                    style={{ transform: `scale(${imageZoom})`, transformOrigin: "top center" }}
                    className="max-w-full rounded-lg shadow-sm border border-slate-200 transition-transform"
                  />
                </div>
              )
            ) : (
              <div className="p-8 text-center max-w-xs">
                <FileText className="h-10 w-10 text-slate-400 mx-auto" />
                <p className="mt-3 text-sm font-medium text-slate-700">
                  Dokument ni priložen
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Ta račun je bil vnesen ročno ali vzorčno brez skenirane datoteke. Zgoraj lahko kadar koli priložite PDF ali sliko.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* DESNI STOLPEC: Obrazec za preverjanje */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Podatki računa
              </h2>
              <p className="text-xs text-slate-500">
                Polja z rumeno obrobo imajo zanesljivost OCR pod {OCR_CONFIDENCE_THRESHOLD} %.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="f_supplier" className="text-xs font-semibold text-slate-700">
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
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.supplier_name}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="f_vat_id" className="text-xs font-semibold text-slate-700">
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
                placeholder="SI12345678"
                className={`${fieldInputClass("supplier_vat_id")} font-mono`}
              />
              {fieldErrors.supplier_vat_id && (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.supplier_vat_id}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="f_inv_no" className="text-xs font-semibold text-slate-700">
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
                className={`${fieldInputClass("invoice_number")} font-mono`}
              />
              {fieldErrors.invoice_number && (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.invoice_number}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="f_issue_date" className="text-xs font-semibold text-slate-700">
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
                className={fieldInputClass("issue_date")}
              />
              {fieldErrors.issue_date && (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.issue_date}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="f_due_date" className="text-xs font-semibold text-slate-700">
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
                className={fieldInputClass("due_date")}
              />
              {fieldErrors.due_date && (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.due_date}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="f_net" className="text-xs font-semibold text-slate-700">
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
                className={`${fieldInputClass("net_amount")} font-mono`}
              />
              {fieldErrors.net_amount && (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.net_amount}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="f_vat_rate" className="text-xs font-semibold text-slate-700">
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
                className={`${fieldInputClass("vat_rate")} font-mono`}
              />
              {fieldErrors.vat_rate && (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.vat_rate}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="f_vat_amount" className="text-xs font-semibold text-slate-700">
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
                className={`${fieldInputClass("vat_amount")} font-mono`}
              />
              {fieldErrors.vat_amount && (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.vat_amount}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="f_gross" className="text-xs font-semibold text-slate-700">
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
                className={`${fieldInputClass("gross_amount")} font-mono font-semibold`}
              />
              {fieldErrors.gross_amount && (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.gross_amount}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="f_currency" className="text-xs font-semibold text-slate-700">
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
                onChange={(e) => updateField("currency", e.target.value.toUpperCase())}
                className={`${fieldInputClass("currency")} font-mono`}
              />
              {fieldErrors.currency && (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.currency}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="f_ref" className="text-xs font-semibold text-slate-700">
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
                className={`${fieldInputClass("reference")} font-mono`}
              />
            </div>

            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="f_iban" className="text-xs font-semibold text-slate-700">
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
                className={`${fieldInputClass("iban")} font-mono`}
              />
              {fieldErrors.iban && (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.iban}</p>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Dnevnik sprememb & surovo OCR besedilo */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex items-center gap-4">
          <button
            type="button"
            onClick={() => setActiveBottomTab("audit")}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold py-1 border-b-2 transition-colors ${
              activeBottomTab === "audit"
                ? "border-teal-700 text-teal-800"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Dnevnik sprememb ({auditLogs.length})
          </button>

          {invoice.ocr_raw_text && (
            <button
              type="button"
              onClick={() => setActiveBottomTab("raw_ocr")}
              className={`inline-flex items-center gap-1.5 text-xs font-semibold py-1 border-b-2 transition-colors ${
                activeBottomTab === "raw_ocr"
                  ? "border-teal-700 text-teal-800"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Izvlečeno besedilo OCR
            </button>
          )}
        </div>

        {activeBottomTab === "audit" ? (
          <div className="divide-y divide-slate-100">
            {auditLogs.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">
                Še ni zabeleženih sprememb za ta račun.
              </p>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="p-4 sm:px-5 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                    </span>
                    <span className="text-slate-500">
                      {userEmail} •{" "}
                      {new Date(log.created_at).toLocaleString("sl-SI")}
                    </span>
                  </div>
                  {log.note && <p className="text-slate-600">{log.note}</p>}
                  {log.changes && Object.keys(log.changes).length > 0 && (
                    <ul className="mt-1 space-y-0.5 text-slate-600">
                      {Object.entries(log.changes).map(([field, delta]) => (
                        <li key={field}>
                          <span className="font-medium text-slate-700">
                            {INVOICE_FIELD_LABELS[field] ?? field}:
                          </span>{" "}
                          <span className="line-through text-slate-400">
                            {delta.old !== null && delta.old !== "" ? String(delta.old) : "prazno"}
                          </span>{" "}
                          →{" "}
                          <span className="font-medium text-slate-900">
                            {delta.new !== null && delta.new !== "" ? String(delta.new) : "prazno"}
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
          <pre className="p-5 text-xs font-mono text-slate-700 whitespace-pre-wrap max-h-80 overflow-y-auto bg-slate-50">
            {invoice.ocr_raw_text}
          </pre>
        )}
      </section>

      {/* Modal: Zavrnitev z razlogom */}
      {showRejectModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <form
            onSubmit={handleRejectSubmit}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <h3 id="reject-title" className="text-lg font-semibold text-slate-900">
              Zavrni račun
            </h3>
            <p className="text-sm text-slate-600">
              Vpišite razlog zavrnitve (npr. podvojen račun, napačen prejemnik, storitev ni bila opravljena).
            </p>
            <textarea
              required
              rows={3}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Razlog zavrnitve…"
              className="w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Prekliči
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h3 id="delete-title" className="text-lg font-semibold text-slate-900">
              Izbriši račun?
            </h3>
            <p className="text-sm text-slate-600">
              Ste prepričani, da želite trajno izbrisati ta račun in priloženo datoteko iz shrambe? Tega dejanja ni mogoče razveljaviti.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setShowDeleteModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Prekliči
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteConfirmed}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                Da, izbriši
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
