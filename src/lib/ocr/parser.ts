import type { OcrConfidenceMap } from "@/types/invoice";
import {
  computeHasLowConfidence,
  parseDecimal,
  validateIban,
  validateSlovenianVatId,
} from "@/lib/validation/invoice";

export interface OcrWordToken {
  text: string;
  confidence: number;
}

export interface ParsedInvoiceResult {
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
  ocr_confidence: OcrConfidenceMap;
  has_low_confidence: boolean;
}

function toIsoDate(rawDate: string): string | null {
  const dmy = rawDate.match(/(\d{1,2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{4})/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 2000 && year <= 2099) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  const ymd = rawDate.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2]}-${ymd[3]}`;
  }
  return null;
}

function tokenConfidenceForSubstring(
  needle: string | null,
  words: OcrWordToken[],
  baseConfidence: number,
  fallbackBonus = 0,
): number {
  if (!needle) return 0;
  if (words.length === 0) {
    return Math.min(99, Math.max(40, Math.round(baseConfidence + fallbackBonus)));
  }

  const parts = needle
    .toLowerCase()
    .split(/[\s,./:-]+/)
    .filter((p) => p.length >= 2);
  if (parts.length === 0) {
    return Math.min(98, Math.max(45, Math.round(baseConfidence + fallbackBonus)));
  }

  const matchedScores: number[] = [];
  for (const part of parts) {
    const found = words.find((w) => w.text.toLowerCase().includes(part));
    if (found) matchedScores.push(found.confidence);
  }

  if (matchedScores.length === 0) {
    return Math.min(82, Math.max(45, Math.round(baseConfidence - 10)));
  }

  const avg = matchedScores.reduce((a, b) => a + b, 0) / matchedScores.length;
  return Math.min(99, Math.max(30, Math.round(avg + fallbackBonus)));
}

function extractAmountFromLine(line: string): number | null {
  const matches = line.match(/-?\d{1,3}(?:[.\s]\d{3})*(?:[.,]\d{2})|-?\d+(?:[.,]\d{2})/g);
  if (!matches || matches.length === 0) return null;
  // Običajno je znesek zadnja številka v vrstici
  for (let i = matches.length - 1; i >= 0; i -= 1) {
    const parsed = parseDecimal(matches[i]);
    if (parsed !== null) return parsed;
  }
  return null;
}

export function parseSlovenianInvoiceText(
  rawText: string,
  options: {
    source: "pdf_text" | "ocr";
    averageOcrConfidence?: number;
    words?: OcrWordToken[];
  },
): ParsedInvoiceResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const words = options.words ?? [];
  const baseConf =
    options.source === "pdf_text"
      ? 96
      : Math.max(40, Math.min(96, options.averageOcrConfidence ?? 75));

  const confidence: OcrConfidenceMap = {};

  // 1. Davčna številka (ID za DDV)
  let supplierVatId: string | null = null;
  let vatConf = 0;
  const vatMatches = [...rawText.matchAll(/\bSI\s*([0-9]{8})\b/gi)];
  for (const m of vatMatches) {
    const candidate = `SI${m[1]}`;
    const check = validateSlovenianVatId(candidate);
    if (check.valid) {
      supplierVatId = check.normalized;
      vatConf = tokenConfidenceForSubstring(m[1], words, baseConf, 4);
      break;
    }
  }
  if (!supplierVatId) {
    const labeledVat = rawText.match(/(?:ID\s*za\s*DDV|Dav[cč]na\s*(?:[sš]t\.?|številka)|DDV\s*ID)\s*[:\-]?\s*(SI\s*\d{8}|\d{8})/i);
    if (labeledVat) {
      const digits = labeledVat[1].replace(/\s+/g, "");
      const candidate = digits.startsWith("SI") ? digits : `SI${digits}`;
      const check = validateSlovenianVatId(candidate);
      supplierVatId = check.normalized;
      vatConf = check.valid
        ? tokenConfidenceForSubstring(digits, words, baseConf, 2)
        : Math.min(68, tokenConfidenceForSubstring(digits, words, baseConf, -15));
    }
  }
  confidence.supplier_vat_id = supplierVatId ? vatConf : 0;

  // 2. IBAN (išči po posameznih vrsticah, prednostno ob oznaki IBAN)
  let iban: string | null = null;
  let ibanValid = false;
  const ibanCandidateLines = [
    ...lines.filter((l) => /\biban\b/i.test(l)),
    ...lines.filter((l) => !/\biban\b/i.test(l)),
  ];
  for (const line of ibanCandidateLines) {
    const matches = line.matchAll(/\b(SI56[ \t0-9]{15,24}|[A-Z]{2}\d{2}[ \tA-Z0-9]{11,30})\b/gi);
    for (const m of matches) {
      const check = validateIban(m[1]);
      if (check.valid) {
        iban = check.normalized;
        ibanValid = true;
        break;
      }
      if (!iban && /\biban\b/i.test(line)) {
        iban = check.normalized;
      }
    }
    if (ibanValid) break;
  }
  confidence.iban = iban
    ? ibanValid
      ? tokenConfidenceForSubstring(iban, words, baseConf, 4)
      : Math.min(65, tokenConfidenceForSubstring(iban, words, baseConf, -15))
    : 0;

  // 3. Sklic / Referenca
  let reference: string | null = null;
  const refLine = lines.find((l) => /(?:sklic|referenca|model)/i.test(l));
  if (refLine) {
    const refMatch = refLine.match(/\b((?:SI\d{2}|RF\d{2})[\s-]?[A-Z0-9-]{4,24})\b/i);
    if (refMatch) {
      reference = refMatch[1].replace(/\s+/g, " ").trim().toUpperCase();
    }
  }
  if (!reference) {
    const globalRef = rawText.match(/\b(SI\d{2}[\s-]?[0-9-]{4,22})\b/i);
    if (globalRef) {
      reference = globalRef[1].replace(/\s+/g, " ").trim().toUpperCase();
    }
  }
  confidence.reference = reference
    ? tokenConfidenceForSubstring(reference, words, baseConf, 0)
    : 0;

  // 4. Številka računa
  let invoiceNumber: string | null = null;
  for (const line of lines) {
    const invMatch = line.match(
      /(?:račun\s*(?:št\.?|številka)|številka\s*računa|faktura\s*št\.?|invoice\s*(?:no\.?|number|#))\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-/]{2,28})/i,
    );
    if (invMatch) {
      invoiceNumber = invMatch[1].trim();
      break;
    }
  }
  if (!invoiceNumber) {
    const altMatch = rawText.match(/\b((?:RAC|RA|INV|FA|R)[-\s/]?[0-9]{2,4}[-\s/][0-9]{2,6}|202[0-9]-\d{3,6})\b/i);
    if (altMatch) {
      invoiceNumber = altMatch[1].replace(/\s+/g, "");
    }
  }
  confidence.invoice_number = invoiceNumber
    ? tokenConfidenceForSubstring(
        invoiceNumber,
        words,
        baseConf,
        options.source === "pdf_text" ? 0 : -2,
      )
    : 0;

  // 5. Datum računa in datum zapadlosti
  let issueDate: string | null = null;
  let dueDate: string | null = null;
  let issueConf = 0;
  let dueConf = 0;

  for (const line of lines) {
    const dateToken = line.match(/(\d{1,2}\s*\.\s*\d{1,2}\s*\.\s*\d{4}|\d{4}-\d{2}-\d{2})/);
    if (!dateToken) continue;
    const iso = toIsoDate(dateToken[1]);
    if (!iso) continue;

    if (!issueDate && /(?:datum\s*računa|datum\s*izdaje|izdano|datum\s*dokumenta)/i.test(line)) {
      issueDate = iso;
      issueConf = tokenConfidenceForSubstring(dateToken[1], words, baseConf, 2);
      continue;
    }
    if (!dueDate && /(?:zapadlost|rok\s*plačila|datum\s*zapadlosti|plačilo\s*do|valuta\s*:)/i.test(line)) {
      dueDate = iso;
      dueConf = tokenConfidenceForSubstring(dateToken[1], words, baseConf, 2);
    }
  }

  if (!issueDate || !dueDate) {
    const allDates = [...rawText.matchAll(/(\d{1,2}\s*\.\s*\d{1,2}\s*\.\s*\d{4})/g)]
      .map((m) => ({ raw: m[1], iso: toIsoDate(m[1]) }))
      .filter((d): d is { raw: string; iso: string } => Boolean(d.iso));

    if (!issueDate && allDates.length > 0) {
      issueDate = allDates[0].iso;
      issueConf = Math.min(76, tokenConfidenceForSubstring(allDates[0].raw, words, baseConf, -12));
    }
    if (!dueDate && allDates.length > 1) {
      const later = allDates.find((d) => d.iso >= (issueDate ?? "")) ?? allDates[1];
      dueDate = later.iso;
      dueConf = Math.min(76, tokenConfidenceForSubstring(later.raw, words, baseConf, -12));
    }
  }
  confidence.issue_date = issueDate ? issueConf : 0;
  confidence.due_date = dueDate ? dueConf : 0;

  // 6. Valuta
  let currency = "EUR";
  if (/\bUSD\b|\$/i.test(rawText)) currency = "USD";
  else if (/\bCHF\b/i.test(rawText)) currency = "CHF";
  else if (/\bGBP\b|£/i.test(rawText)) currency = "GBP";
  else if (/\bEUR\b|€/i.test(rawText)) currency = "EUR";
  confidence.currency = /\b(?:EUR|USD|CHF|GBP)\b|€/i.test(rawText)
    ? Math.min(99, baseConf + 2)
    : 75;

  // 7. Zneski (neto, DDV stopnja, DDV znesek, bruto)
  let netAmount: number | null = null;
  let vatRate: number | null = null;
  let vatAmount: number | null = null;
  let grossAmount: number | null = null;

  for (const line of lines) {
    if (
      netAmount === null &&
      /(?:osnova\s*za\s*ddv|neto\s*znesek|skupaj\s*brez\s*ddv|znesek\s*brez\s*ddv|vrednost\s*brez\s*ddv|osnova)/i.test(line)
    ) {
      netAmount = extractAmountFromLine(line);
    }

    if (
      vatAmount === null &&
      /(?:znesek\s*ddv|ddv\s*(?:\(\s*)?(?:22|9[,.]5|5)(?:[,.]00?)?\s*%?|skupaj\s*ddv)/i.test(line) &&
      !/brez\s*ddv|z\s*ddv|vključno\s*z\s*ddv/i.test(line)
    ) {
      const rateMatch = line.match(/(22(?:[,.]00?)?|9[,.]50?|5(?:[,.]00?)?)\s*%/);
      if (rateMatch && vatRate === null) {
        vatRate = parseDecimal(rateMatch[1]);
      }
      vatAmount = extractAmountFromLine(line);
    }

    if (
      /(?:skupaj\s*za\s*plačilo|za\s*plačilo|bruto\s*znesek|skupaj\s*z\s*ddv|znesek\s*računa|skupaj\s*eur)/i.test(line)
    ) {
      const candidate = extractAmountFromLine(line);
      if (candidate !== null && (grossAmount === null || candidate >= grossAmount)) {
        grossAmount = candidate;
      }
    }
  }

  // Če je DDV stopnja omenjena kje drugje (npr. 22 % ali 9,5 %)
  if (vatRate === null) {
    const rateAny = rawText.match(/\b(22(?:[,.]00?)?|9[,.]50?|5(?:[,.]00?)?)\s*%/);
    if (rateAny) vatRate = parseDecimal(rateAny[1]);
  }

  // Izpelji manjkajoče zneske, če sta znana dva od treh
  let derivedNet = false;
  let derivedVat = false;
  let derivedGross = false;

  if (grossAmount !== null && netAmount !== null && vatAmount === null) {
    vatAmount = Math.round((grossAmount - netAmount) * 100) / 100;
    derivedVat = true;
  } else if (grossAmount !== null && vatAmount !== null && netAmount === null) {
    netAmount = Math.round((grossAmount - vatAmount) * 100) / 100;
    derivedNet = true;
  } else if (netAmount !== null && vatAmount !== null && grossAmount === null) {
    grossAmount = Math.round((netAmount + vatAmount) * 100) / 100;
    derivedGross = true;
  }

  if (vatRate === null && netAmount && vatAmount !== null && netAmount > 0) {
    const approx = Math.round((vatAmount / netAmount) * 1000) / 10;
    if (Math.abs(approx - 22) <= 0.4) vatRate = 22;
    else if (Math.abs(approx - 9.5) <= 0.4) vatRate = 9.5;
    else if (Math.abs(approx - 5) <= 0.4) vatRate = 5;
    else if (approx === 0) vatRate = 0;
  }

  const mathMatches =
    netAmount !== null &&
    vatAmount !== null &&
    grossAmount !== null &&
    Math.abs(netAmount + vatAmount - grossAmount) <= 0.03;

  const amountBonus = mathMatches ? 3 : -15;
  confidence.net_amount =
    netAmount !== null
      ? Math.min(
          derivedNet ? 76 : 99,
          Math.max(40, Math.round(baseConf + amountBonus)),
        )
      : 0;
  confidence.vat_amount =
    vatAmount !== null
      ? Math.min(
          derivedVat ? 76 : 99,
          Math.max(40, Math.round(baseConf + amountBonus)),
        )
      : 0;
  confidence.gross_amount =
    grossAmount !== null
      ? Math.min(
          derivedGross ? 76 : 99,
          Math.max(40, Math.round(baseConf + amountBonus)),
        )
      : 0;
  confidence.vat_rate =
    vatRate !== null ? Math.min(98, Math.max(55, Math.round(baseConf))) : 0;

  // 8. Dobavitelj
  let supplierName: string | null = null;
  let supplierConf = 0;

  const labeledSupplier = lines.find((l) =>
    /^(?:dobavitelj|izdajatelj|prodajalec)\s*[:\-]/i.test(l),
  );
  if (labeledSupplier) {
    const val = labeledSupplier.replace(/^(?:dobavitelj|izdajatelj|prodajalec)\s*[:\-]\s*/i, "").trim();
    if (val.length >= 2) {
      supplierName = val;
      supplierConf = tokenConfidenceForSubstring(val, words, baseConf, 2);
    }
  }

  if (!supplierName) {
    const companyLine = lines
      .slice(0, 12)
      .find((l) =>
        /(?:d\.o\.o\.|d\.d\.|s\.p\.|j\.p\.|\bzavod\b|\bgmbh\b|\bag\b)/i.test(l) &&
        !/(?:kupec|prejemnik|naročnik)/i.test(l),
      );
    if (companyLine) {
      supplierName = companyLine
        .replace(/^(?:dobavitelj|izdajatelj)\s*[:\-]\s*/i, "")
        .replace(/\s+(?:račun|faktura|invoice)\b.*$/i, "")
        .trim();
      supplierConf = tokenConfidenceForSubstring(supplierName, words, baseConf, 0);
    } else if (lines.length > 0) {
      const firstMeaningful = lines
        .slice(0, 5)
        .find(
          (l) =>
            l.length >= 3 &&
            !/^(?:račun|original|kopija|stran\s+\d|davčna|iban)/i.test(l),
        );
      if (firstMeaningful) {
        supplierName = firstMeaningful;
        supplierConf = Math.min(75, tokenConfidenceForSubstring(firstMeaningful, words, baseConf, -12));
      }
    }
  }
  confidence.supplier_name = supplierName ? supplierConf : 0;

  return {
    supplier_name: supplierName,
    supplier_vat_id: supplierVatId,
    invoice_number: invoiceNumber,
    issue_date: issueDate,
    due_date: dueDate,
    net_amount: netAmount,
    vat_rate: vatRate,
    vat_amount: vatAmount,
    gross_amount: grossAmount,
    currency,
    iban,
    reference,
    ocr_confidence: confidence,
    has_low_confidence: computeHasLowConfidence(confidence),
  };
}
