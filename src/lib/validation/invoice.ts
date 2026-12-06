import type { OcrConfidenceMap, OcrFieldKey } from "@/types/invoice";
import { OCR_CONFIDENCE_THRESHOLD } from "@/types/invoice";

export interface InvoiceFormValues {
  supplier_name: string;
  supplier_vat_id: string;
  invoice_number: string;
  issue_date: string;
  due_date: string;
  net_amount: string;
  vat_rate: string;
  vat_amount: string;
  gross_amount: string;
  currency: string;
  iban: string;
  reference: string;
}

export interface InvoiceValidationResult {
  errors: Partial<Record<keyof InvoiceFormValues, string>>;
  warnings: string[];
  isValid: boolean;
}

export function parseDecimal(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
  }
  const cleaned = value.trim().replace(/\s+/g, "").replace(/€/g, "");
  if (!cleaned) return null;

  // Obravnavaj slovenski zapis (1.234,56) in angleški zapis (1,234.56 / 1234.56)
  let normalized = cleaned;
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) {
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (lastComma > -1) {
    normalized = cleaned.replace(",", ".");
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return null;
  return Math.round(num * 100) / 100;
}

export function formatCurrencySl(
  amount: number | null | undefined,
  currency = "EUR",
): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return "—";
  }
  try {
    return new Intl.NumberFormat("sl-SI", {
      style: "currency",
      currency: currency || "EUR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2).replace(".", ",")} ${currency || "EUR"}`;
  }
}

export function formatDateSl(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Preveri slovensko davčno številko (8 števk, opcijsko s predpono SI) po mod-11 algoritmu.
 */
export function validateSlovenianVatId(raw: string): {
  valid: boolean;
  normalized: string;
  message?: string;
} {
  const trimmed = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!trimmed) {
    return { valid: false, normalized: "", message: "Davčna številka je obvezna." };
  }

  // Če je tuja EU ID za DDV (npr. ATU..., DE...), dovoli z opozorilom ali osnovnim formatom,
  // za slovenske SI številke pa strogo preveri kontrolno števko.
  const digitsMatch = trimmed.match(/^(?:SI)?(\d{8})$/);
  if (!digitsMatch) {
    return {
      valid: false,
      normalized: trimmed,
      message: "Slovenska davčna številka mora biti v obliki SI12345678 (8 števk).",
    };
  }

  const digits = digitsMatch[1];
  const weights = [8, 7, 6, 5, 4, 3, 2];
  let sum = 0;
  for (let i = 0; i < 7; i += 1) {
    sum += Number(digits[i]) * weights[i];
  }
  const remainder = sum % 11;
  let checkDigit = 11 - remainder;
  if (checkDigit === 10) checkDigit = 0;
  if (checkDigit === 11 || Number(digits[7]) !== checkDigit) {
    return {
      valid: false,
      normalized: `SI${digits}`,
      message: "Kontrolna števka slovenske davčne številke ni veljavna.",
    };
  }

  return { valid: true, normalized: `SI${digits}` };
}

export function validateIban(raw: string): {
  valid: boolean;
  normalized: string;
  message?: string;
} {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!cleaned) return { valid: true, normalized: "" };

  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,28}$/.test(cleaned)) {
    return {
      valid: false,
      normalized: cleaned,
      message: "IBAN ni v veljavni obliki (npr. SI56020100012345678).",
    };
  }

  if (cleaned.startsWith("SI") && cleaned.length !== 19) {
    return {
      valid: false,
      normalized: cleaned,
      message: "Slovenski IBAN mora imeti natanko 19 znakov (SI56 + 15 števk).",
    };
  }

  // Mod-97 preverjanje IBAN
  const rearranged = cleaned.slice(4) + cleaned.slice(0, 4);
  let mod = 0;
  for (const ch of rearranged) {
    const code = ch.charCodeAt(0);
    const digits = code >= 65 && code <= 90 ? String(code - 55) : ch;
    for (const d of digits) {
      mod = (mod * 10 + Number(d)) % 97;
    }
  }

  if (mod !== 1) {
    return {
      valid: false,
      normalized: cleaned,
      message: "Kontrolni števki IBAN nista veljavni.",
    };
  }

  return { valid: true, normalized: cleaned };
}

export function validateInvoiceForm(
  values: InvoiceFormValues,
  options: { strictForConfirm?: boolean } = {},
): InvoiceValidationResult {
  const errors: Partial<Record<keyof InvoiceFormValues, string>> = {};
  const warnings: string[] = [];

  if (!values.supplier_name.trim()) {
    errors.supplier_name = "Ime dobavitelja je obvezno.";
  }

  if (!values.invoice_number.trim()) {
    errors.invoice_number = "Številka računa je obvezna.";
  }

  if (values.supplier_vat_id.trim()) {
    const vatRes = validateSlovenianVatId(values.supplier_vat_id);
    if (!vatRes.valid && vatRes.message) {
      errors.supplier_vat_id = vatRes.message;
    }
  } else if (options.strictForConfirm) {
    errors.supplier_vat_id = "Za potrditev je obvezna davčna številka dobavitelja.";
  }

  if (!values.issue_date.trim()) {
    errors.issue_date = "Datum računa je obvezen.";
  } else if (!isValidIsoDate(values.issue_date.trim())) {
    errors.issue_date = "Neveljaven datum računa.";
  }

  if (!values.due_date.trim()) {
    if (options.strictForConfirm) {
      errors.due_date = "Datum zapadlosti je obvezen.";
    }
  } else if (!isValidIsoDate(values.due_date.trim())) {
    errors.due_date = "Neveljaven datum zapadlosti.";
  } else if (
    isValidIsoDate(values.issue_date.trim()) &&
    values.due_date.trim() < values.issue_date.trim()
  ) {
    warnings.push("Datum zapadlosti je pred datumom izdaje računa.");
  }

  const net = parseDecimal(values.net_amount);
  const vatRate = parseDecimal(values.vat_rate);
  const vatAmount = parseDecimal(values.vat_amount);
  const gross = parseDecimal(values.gross_amount);

  if (net === null || net < 0) {
    errors.net_amount = "Vnesite veljaven neto znesek (>= 0).";
  }
  if (vatAmount === null || vatAmount < 0) {
    errors.vat_amount = "Vnesite veljaven znesek DDV (>= 0).";
  }
  if (gross === null || gross < 0) {
    errors.gross_amount = "Vnesite veljaven bruto znesek (>= 0).";
  }
  if (vatRate !== null && (vatRate < 0 || vatRate > 100)) {
    errors.vat_rate = "Stopnja DDV mora biti med 0 in 100 %.";
  }

  if (net !== null && vatAmount !== null && gross !== null) {
    const expectedGross = Math.round((net + vatAmount) * 100) / 100;
    const diff = Math.abs(expectedGross - gross);
    if (diff > 0.02) {
      warnings.push(
        `Vsota neto (${formatCurrencySl(net, values.currency)}) + DDV (${formatCurrencySl(vatAmount, values.currency)}) = ${formatCurrencySl(expectedGross, values.currency)}, kar se ne ujema z bruto zneskom (${formatCurrencySl(gross, values.currency)}).`,
      );
    }
  }

  if (!values.currency.trim() || !/^[A-Z]{3}$/.test(values.currency.trim().toUpperCase())) {
    errors.currency = "Vnesite 3-črkovno kodo valute (npr. EUR).";
  }

  if (values.iban.trim()) {
    const ibanRes = validateIban(values.iban);
    if (!ibanRes.valid && ibanRes.message) {
      errors.iban = ibanRes.message;
    }
  }

  return {
    errors,
    warnings,
    isValid: Object.keys(errors).length === 0,
  };
}

export function computeHasLowConfidence(confidence: OcrConfidenceMap): boolean {
  const trackedKeys: OcrFieldKey[] = [
    "supplier_name",
    "supplier_vat_id",
    "invoice_number",
    "issue_date",
    "due_date",
    "net_amount",
    "vat_amount",
    "gross_amount",
  ];
  return trackedKeys.some((key) => {
    const score = confidence[key];
    return typeof score === "number" && score < OCR_CONFIDENCE_THRESHOLD;
  });
}
