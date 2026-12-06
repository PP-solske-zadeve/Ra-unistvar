export type InvoiceStatus =
  | "uploaded"
  | "ocr_processing"
  | "for_review"
  | "confirmed"
  | "exported"
  | "ocr_error"
  | "rejected";

export type OcrFieldKey =
  | "supplier_name"
  | "supplier_vat_id"
  | "invoice_number"
  | "issue_date"
  | "due_date"
  | "net_amount"
  | "vat_rate"
  | "vat_amount"
  | "gross_amount"
  | "currency"
  | "iban"
  | "reference";

export type OcrConfidenceMap = Partial<Record<OcrFieldKey, number>>;

export interface Invoice {
  id: string;
  user_id: string;
  status: InvoiceStatus;
  rejection_reason: string | null;
  file_path: string | null;
  file_name: string | null;
  file_mime: string | null;
  file_size: number | null;
  supplier_name: string | null;
  supplier_vat_id: string | null;
  invoice_number: string | null;
  issue_date: string | null;
  due_date: string | null;
  net_amount: number | null;
  vat_rate: number | null;
  vat_amount: number | null;
  gross_amount: number | null;
  currency: string;
  iban: string | null;
  reference: string | null;
  ocr_raw_text: string | null;
  ocr_confidence: OcrConfidenceMap;
  has_low_confidence: boolean;
  ocr_error: string | null;
  confirmed_at: string | null;
  exported_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface InvoiceAuditLog {
  id: string;
  invoice_id: string;
  user_id: string;
  action: string;
  changes: Record<string, { old: unknown; new: unknown }> | null;
  note: string | null;
  created_at: string;
}

export interface CsvExport {
  id: string;
  user_id: string;
  file_name: string;
  invoice_count: number;
  total_gross_amount: number;
  storage_path: string | null;
  created_at: string;
}

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  uploaded: "Naloženo",
  ocr_processing: "OCR v obdelavi",
  for_review: "Za pregled",
  confirmed: "Potrjeno",
  exported: "Izvoženo",
  ocr_error: "Napaka OCR",
  rejected: "Zavrnjeno",
};

export const INVOICE_STATUS_STYLES: Record<
  InvoiceStatus,
  { badge: string; dot: string }
> = {
  uploaded: {
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    dot: "bg-slate-500",
  },
  ocr_processing: {
    badge: "bg-sky-50 text-sky-700 border-sky-200",
    dot: "bg-sky-500",
  },
  for_review: {
    badge: "bg-amber-50 text-amber-800 border-amber-200",
    dot: "bg-amber-500",
  },
  confirmed: {
    badge: "bg-emerald-50 text-emerald-800 border-emerald-200",
    dot: "bg-emerald-500",
  },
  exported: {
    badge: "bg-teal-50 text-teal-800 border-teal-200",
    dot: "bg-teal-600",
  },
  ocr_error: {
    badge: "bg-rose-50 text-rose-800 border-rose-200",
    dot: "bg-rose-500",
  },
  rejected: {
    badge: "bg-zinc-100 text-zinc-700 border-zinc-300",
    dot: "bg-zinc-500",
  },
};

export const OCR_CONFIDENCE_THRESHOLD = 80;

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  created: "Ustvarjen račun",
  manual_created: "Ročni vnos računa",
  ocr_started: "Začeta obdelava OCR",
  ocr_completed: "OCR zaključen",
  ocr_failed: "Napaka pri OCR",
  updated: "Posodobljeni podatki",
  file_replaced: "Zamenjan dokument",
  confirmed: "Račun potrjen",
  unlocked: "Odklenjeno za popravek",
  rejected: "Račun zavrnjen",
  exported: "Izvoženo v CSV",
};

export const INVOICE_FIELD_LABELS: Record<string, string> = {
  supplier_name: "Dobavitelj",
  supplier_vat_id: "Davčna številka (ID za DDV)",
  invoice_number: "Številka računa",
  issue_date: "Datum računa",
  due_date: "Datum zapadlosti",
  net_amount: "Neto znesek",
  vat_rate: "Stopnja DDV (%)",
  vat_amount: "Znesek DDV",
  gross_amount: "Bruto znesek",
  currency: "Valuta",
  iban: "IBAN",
  reference: "Sklic",
  status: "Status",
  rejection_reason: "Razlog zavrnitve",
  file_name: "Datoteka",
};
