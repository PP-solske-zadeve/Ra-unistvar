import type { InvoiceStatus, OcrConfidenceMap } from "@/types/invoice";
import { computeHasLowConfidence } from "@/lib/validation/invoice";

export interface DemoInvoiceTemplate {
  supplier_name: string;
  supplier_vat_id: string;
  invoice_number: string;
  issueOffsetDays: number; // relativno na danes (negativno = v preteklosti)
  dueOffsetDays: number;   // relativno na danes
  net_amount: number;
  vat_rate: number;
  currency: string;
  iban: string;
  reference: string;
  status: InvoiceStatus;
  rejection_reason?: string;
  ocr_error?: string;
  ocr_confidence: OcrConfidenceMap;
  samplePdfName?: string;
}

function makeSi56Iban(prefix13: string): string {
  const base13 = prefix13.replace(/\D/g, "").padStart(13, "0").slice(0, 13);
  // Preizkusi zadnji dve števki 00..99, da SI56 + base13 + xx ustreza mod-97 == 1
  for (let suffix = 0; suffix < 100; suffix += 1) {
    const candidate = `SI56${base13}${String(suffix).padStart(2, "0")}`;
    const rearranged = candidate.slice(4) + candidate.slice(0, 4);
    let mod = 0;
    for (const ch of rearranged) {
      const code = ch.charCodeAt(0);
      const digits = code >= 65 && code <= 90 ? String(code - 55) : ch;
      for (const d of digits) {
        mod = (mod * 10 + Number(d)) % 97;
      }
    }
    if (mod === 1) return candidate;
  }
  return `SI56${base13}01`;
}

const SUPPLIERS = {
  telekom: {
    name: "Telekom Slovenije d.d.",
    vat: "SI67123457",
    iban: makeSi56Iban("0292200194812"),
  },
  elektro: {
    name: "Elektro Celje d.d.",
    vat: "SI34567895",
    iban: makeSi56Iban("0510080102345"),
  },
  petrol: {
    name: "Petrol d.d.",
    vat: "SI80267432",
    iban: makeSi56Iban("0292200158321"),
  },
  mercator: {
    name: "Mercator d.o.o.",
    vat: "SI45884595",
    iban: makeSi56Iban("0292400182931"),
  },
  komunala: {
    name: "Komunala Celje d.o.o.",
    vat: "SI51298341",
    iban: makeSi56Iban("0121160309218"),
  },
  hofer: {
    name: "Hofer trgovina d.o.o.",
    vat: "SI91042810",
    iban: makeSi56Iban("3300000048192"),
  },
  adria: {
    name: "Adria Mobil d.o.o.",
    vat: "SI72154900",
    iban: makeSi56Iban("0297000112948"),
  },
  novak: {
    name: "Računovodski servis Novak s.p.",
    vat: "SI28419367",
    iban: makeSi56Iban("0400100481726"),
  },
  lesnina: {
    name: "Lesnina d.o.o.",
    vat: "SI63920140",
    iban: makeSi56Iban("1910000104827"),
  },
  posta: {
    name: "Pošta Slovenije d.o.o.",
    vat: "SI19843259",
    iban: makeSi56Iban("0451500001928"),
  },
  cinkarna: {
    name: "Cinkarna Celje d.d.",
    vat: "SI55412084",
    iban: makeSi56Iban("0510080119283"),
  },
};

const HIGH_CONF: OcrConfidenceMap = {
  supplier_name: 97,
  supplier_vat_id: 98,
  invoice_number: 95,
  issue_date: 96,
  due_date: 94,
  net_amount: 96,
  vat_rate: 98,
  vat_amount: 96,
  gross_amount: 97,
  currency: 99,
  iban: 98,
  reference: 93,
};

const LOW_CONF_AMOUNTS: OcrConfidenceMap = {
  supplier_name: 91,
  supplier_vat_id: 89,
  invoice_number: 72,
  issue_date: 85,
  due_date: 74,
  net_amount: 68,
  vat_rate: 88,
  vat_amount: 65,
  gross_amount: 71,
  currency: 95,
  iban: 77,
  reference: 63,
};

const LOW_CONF_SUPPLIER: OcrConfidenceMap = {
  supplier_name: 69,
  supplier_vat_id: 76,
  invoice_number: 84,
  issue_date: 88,
  due_date: 86,
  net_amount: 92,
  vat_rate: 95,
  vat_amount: 92,
  gross_amount: 93,
  currency: 98,
  iban: 88,
  reference: 78,
};

export const DEMO_INVOICES: DemoInvoiceTemplate[] = [
  // 1-4: Vzorčni računi s priloženimi PDF-ji (za pregled in potrjeno)
  {
    supplier_name: SUPPLIERS.telekom.name,
    supplier_vat_id: SUPPLIERS.telekom.vat,
    invoice_number: "2026-00412",
    issueOffsetDays: -6,
    dueOffsetDays: 5,
    net_amount: 145.0,
    vat_rate: 22,
    currency: "EUR",
    iban: SUPPLIERS.telekom.iban,
    reference: "SI00 2026-00412",
    status: "for_review",
    ocr_confidence: HIGH_CONF,
    samplePdfName: "telekom-racun.pdf",
  },
  {
    supplier_name: SUPPLIERS.petrol.name,
    supplier_vat_id: SUPPLIERS.petrol.vat,
    invoice_number: "PET-2026-01942",
    issueOffsetDays: -10,
    dueOffsetDays: 4,
    net_amount: 312.5,
    vat_rate: 22,
    currency: "EUR",
    iban: SUPPLIERS.petrol.iban,
    reference: "SI12 0194200001",
    status: "for_review",
    ocr_confidence: HIGH_CONF,
    samplePdfName: "petrol-racun.pdf",
  },
  {
    supplier_name: SUPPLIERS.komunala.name,
    supplier_vat_id: SUPPLIERS.komunala.vat,
    invoice_number: "RAC-15/2026",
    issueOffsetDays: -14,
    dueOffsetDays: 2,
    net_amount: 84.0,
    vat_rate: 9.5,
    currency: "EUR",
    iban: SUPPLIERS.komunala.iban,
    reference: "SI00 152026",
    status: "confirmed",
    ocr_confidence: HIGH_CONF,
    samplePdfName: "komunala-celje-racun.pdf",
  },
  {
    supplier_name: SUPPLIERS.novak.name,
    supplier_vat_id: SUPPLIERS.novak.vat,
    invoice_number: "RN-2026-088",
    issueOffsetDays: -8,
    dueOffsetDays: 7,
    net_amount: 420.0,
    vat_rate: 22,
    currency: "EUR",
    iban: SUPPLIERS.novak.iban,
    reference: "SI00 2026088",
    status: "confirmed",
    ocr_confidence: HIGH_CONF,
    samplePdfName: "novak-racunovodstvo-racun.pdf",
  },

  // 5: Podvojen račun (enak dobavitelj + številka računa kot #2 Petrol)
  {
    supplier_name: SUPPLIERS.petrol.name,
    supplier_vat_id: SUPPLIERS.petrol.vat,
    invoice_number: "PET-2026-01942",
    issueOffsetDays: -9,
    dueOffsetDays: 5,
    net_amount: 312.5,
    vat_rate: 22,
    currency: "EUR",
    iban: SUPPLIERS.petrol.iban,
    reference: "SI12 0194200001",
    status: "for_review",
    ocr_confidence: LOW_CONF_AMOUNTS,
  },

  // 6: Zapadel račun (rok plačila že potekel)
  {
    supplier_name: SUPPLIERS.elektro.name,
    supplier_vat_id: SUPPLIERS.elektro.vat,
    invoice_number: "EL-2026-55210",
    issueOffsetDays: -34,
    dueOffsetDays: -4,
    net_amount: 685.4,
    vat_rate: 22,
    currency: "EUR",
    iban: SUPPLIERS.elektro.iban,
    reference: "SI00 552102026",
    status: "for_review",
    ocr_confidence: HIGH_CONF,
  },

  // 7-9: Nizka zanesljivost OCR (< 80 %)
  {
    supplier_name: SUPPLIERS.mercator.name,
    supplier_vat_id: SUPPLIERS.mercator.vat,
    invoice_number: "MER-8812/26",
    issueOffsetDays: -5,
    dueOffsetDays: 10,
    net_amount: 196.3,
    vat_rate: 9.5,
    currency: "EUR",
    iban: SUPPLIERS.mercator.iban,
    reference: "SI00 881226",
    status: "for_review",
    ocr_confidence: LOW_CONF_AMOUNTS,
  },
  {
    supplier_name: SUPPLIERS.hofer.name,
    supplier_vat_id: SUPPLIERS.hofer.vat,
    invoice_number: "HOF-2026-309",
    issueOffsetDays: -3,
    dueOffsetDays: 12,
    net_amount: 64.2,
    vat_rate: 9.5,
    currency: "EUR",
    iban: SUPPLIERS.hofer.iban,
    reference: "SI00 2026309",
    status: "for_review",
    ocr_confidence: LOW_CONF_SUPPLIER,
  },
  {
    supplier_name: SUPPLIERS.lesnina.name,
    supplier_vat_id: SUPPLIERS.lesnina.vat,
    invoice_number: "LES-2026-1120",
    issueOffsetDays: -12,
    dueOffsetDays: 6,
    net_amount: 890.0,
    vat_rate: 22,
    currency: "EUR",
    iban: SUPPLIERS.lesnina.iban,
    reference: "SI00 11202026",
    status: "for_review",
    ocr_confidence: LOW_CONF_AMOUNTS,
  },

  // 10-12: Potrjeni računi pripravljeni za CSV izvoz
  {
    supplier_name: SUPPLIERS.adria.name,
    supplier_vat_id: SUPPLIERS.adria.vat,
    invoice_number: "AM-2026-0094",
    issueOffsetDays: -15,
    dueOffsetDays: 15,
    net_amount: 1240.0,
    vat_rate: 22,
    currency: "EUR",
    iban: SUPPLIERS.adria.iban,
    reference: "SI00 20260094",
    status: "confirmed",
    ocr_confidence: HIGH_CONF,
  },
  {
    supplier_name: SUPPLIERS.posta.name,
    supplier_vat_id: SUPPLIERS.posta.vat,
    invoice_number: "PS-2026-4419",
    issueOffsetDays: -11,
    dueOffsetDays: 9,
    net_amount: 58.6,
    vat_rate: 22,
    currency: "EUR",
    iban: SUPPLIERS.posta.iban,
    reference: "SI00 44192026",
    status: "confirmed",
    ocr_confidence: HIGH_CONF,
  },
  {
    supplier_name: SUPPLIERS.cinkarna.name,
    supplier_vat_id: SUPPLIERS.cinkarna.vat,
    invoice_number: "CC-2026-7731",
    issueOffsetDays: -18,
    dueOffsetDays: 3,
    net_amount: 540.0,
    vat_rate: 22,
    currency: "EUR",
    iban: SUPPLIERS.cinkarna.iban,
    reference: "SI00 77312026",
    status: "confirmed",
    ocr_confidence: HIGH_CONF,
  },

  // 13-19: Že izvoženi računi v zadnjih 3 mesecih (za graf in zgodovino izvozov)
  {
    supplier_name: SUPPLIERS.telekom.name,
    supplier_vat_id: SUPPLIERS.telekom.vat,
    invoice_number: "2026-00291",
    issueOffsetDays: -36,
    dueOffsetDays: -20,
    net_amount: 145.0,
    vat_rate: 22,
    currency: "EUR",
    iban: SUPPLIERS.telekom.iban,
    reference: "SI00 2026-00291",
    status: "exported",
    ocr_confidence: HIGH_CONF,
  },
  {
    supplier_name: SUPPLIERS.elektro.name,
    supplier_vat_id: SUPPLIERS.elektro.vat,
    invoice_number: "EL-2026-49102",
    issueOffsetDays: -42,
    dueOffsetDays: -25,
    net_amount: 712.8,
    vat_rate: 22,
    currency: "EUR",
    iban: SUPPLIERS.elektro.iban,
    reference: "SI00 491022026",
    status: "exported",
    ocr_confidence: HIGH_CONF,
  },
  {
    supplier_name: SUPPLIERS.petrol.name,
    supplier_vat_id: SUPPLIERS.petrol.vat,
    invoice_number: "PET-2026-01188",
    issueOffsetDays: -48,
    dueOffsetDays: -30,
    net_amount: 289.4,
    vat_rate: 22,
    currency: "EUR",
    iban: SUPPLIERS.petrol.iban,
    reference: "SI12 0118800001",
    status: "exported",
    ocr_confidence: HIGH_CONF,
  },
  {
    supplier_name: SUPPLIERS.komunala.name,
    supplier_vat_id: SUPPLIERS.komunala.vat,
    invoice_number: "RAC-08/2026",
    issueOffsetDays: -55,
    dueOffsetDays: -35,
    net_amount: 82.5,
    vat_rate: 9.5,
    currency: "EUR",
    iban: SUPPLIERS.komunala.iban,
    reference: "SI00 082026",
    status: "exported",
    ocr_confidence: HIGH_CONF,
  },
  {
    supplier_name: SUPPLIERS.novak.name,
    supplier_vat_id: SUPPLIERS.novak.vat,
    invoice_number: "RN-2026-041",
    issueOffsetDays: -65,
    dueOffsetDays: -45,
    net_amount: 420.0,
    vat_rate: 22,
    currency: "EUR",
    iban: SUPPLIERS.novak.iban,
    reference: "SI00 2026041",
    status: "exported",
    ocr_confidence: HIGH_CONF,
  },
  {
    supplier_name: SUPPLIERS.telekom.name,
    supplier_vat_id: SUPPLIERS.telekom.vat,
    invoice_number: "2026-00118",
    issueOffsetDays: -72,
    dueOffsetDays: -52,
    net_amount: 145.0,
    vat_rate: 22,
    currency: "EUR",
    iban: SUPPLIERS.telekom.iban,
    reference: "SI00 2026-00118",
    status: "exported",
    ocr_confidence: HIGH_CONF,
  },
  {
    supplier_name: SUPPLIERS.mercator.name,
    supplier_vat_id: SUPPLIERS.mercator.vat,
    invoice_number: "MER-7021/26",
    issueOffsetDays: -78,
    dueOffsetDays: -60,
    net_amount: 138.0,
    vat_rate: 9.5,
    currency: "EUR",
    iban: SUPPLIERS.mercator.iban,
    reference: "SI00 702126",
    status: "exported",
    ocr_confidence: HIGH_CONF,
  },

  // 20-24: Preostali statusi (uploaded, ocr_processing, ocr_error, rejected)
  {
    supplier_name: SUPPLIERS.posta.name,
    supplier_vat_id: SUPPLIERS.posta.vat,
    invoice_number: "PS-2026-4982",
    issueOffsetDays: -1,
    dueOffsetDays: 14,
    net_amount: 34.5,
    vat_rate: 22,
    currency: "EUR",
    iban: SUPPLIERS.posta.iban,
    reference: "SI00 49822026",
    status: "uploaded",
    ocr_confidence: {},
  },
  {
    supplier_name: SUPPLIERS.cinkarna.name,
    supplier_vat_id: SUPPLIERS.cinkarna.vat,
    invoice_number: "CC-2026-8014",
    issueOffsetDays: -2,
    dueOffsetDays: 18,
    net_amount: 310.0,
    vat_rate: 22,
    currency: "EUR",
    iban: SUPPLIERS.cinkarna.iban,
    reference: "SI00 80142026",
    status: "ocr_processing",
    ocr_confidence: {},
  },
  {
    supplier_name: SUPPLIERS.hofer.name,
    supplier_vat_id: SUPPLIERS.hofer.vat,
    invoice_number: "HOF-2026-412",
    issueOffsetDays: -4,
    dueOffsetDays: 11,
    net_amount: 48.0,
    vat_rate: 9.5,
    currency: "EUR",
    iban: SUPPLIERS.hofer.iban,
    reference: "SI00 2026412",
    status: "ocr_error",
    ocr_error: "Skenirani dokument je bil pretemen — prosimo ponovite OCR ali vnesite polja ročno.",
    ocr_confidence: LOW_CONF_AMOUNTS,
  },
  {
    supplier_name: SUPPLIERS.lesnina.name,
    supplier_vat_id: SUPPLIERS.lesnina.vat,
    invoice_number: "LES-2026-0991",
    issueOffsetDays: -22,
    dueOffsetDays: -2,
    net_amount: 199.0,
    vat_rate: 22,
    currency: "EUR",
    iban: SUPPLIERS.lesnina.iban,
    reference: "SI00 09912026",
    status: "rejected",
    rejection_reason: "Naročilo je bilo preklicano pred dobavo blaga.",
    ocr_confidence: HIGH_CONF,
  },
  {
    supplier_name: SUPPLIERS.adria.name,
    supplier_vat_id: SUPPLIERS.adria.vat,
    invoice_number: "AM-2026-0041",
    issueOffsetDays: -62,
    dueOffsetDays: -42,
    net_amount: 620.0,
    vat_rate: 22,
    currency: "EUR",
    iban: SUPPLIERS.adria.iban,
    reference: "SI00 20260041",
    status: "exported",
    ocr_confidence: HIGH_CONF,
  },
];

export function buildSeedInvoiceRow(
  tpl: DemoInvoiceTemplate,
  userId: string,
  baseDate = new Date(),
) {
  const addDays = (days: number) => {
    const d = new Date(baseDate.getTime() + days * 86_400_000);
    return d.toISOString().slice(0, 10);
  };

  const vatAmount = Math.round(tpl.net_amount * (tpl.vat_rate / 100) * 100) / 100;
  const grossAmount = Math.round((tpl.net_amount + vatAmount) * 100) / 100;
  const nowIso = baseDate.toISOString();

  return {
    id: crypto.randomUUID(),
    user_id: userId,
    status: tpl.status,
    rejection_reason: tpl.rejection_reason ?? null,
    supplier_name: tpl.supplier_name,
    supplier_vat_id: tpl.supplier_vat_id,
    invoice_number: tpl.invoice_number,
    issue_date: addDays(tpl.issueOffsetDays),
    due_date: addDays(tpl.dueOffsetDays),
    net_amount: tpl.net_amount,
    vat_rate: tpl.vat_rate,
    vat_amount: vatAmount,
    gross_amount: grossAmount,
    currency: tpl.currency,
    iban: tpl.iban,
    reference: tpl.reference,
    ocr_confidence: tpl.ocr_confidence,
    has_low_confidence: computeHasLowConfidence(tpl.ocr_confidence),
    ocr_error: tpl.ocr_error ?? null,
    confirmed_at:
      tpl.status === "confirmed" || tpl.status === "exported" ? nowIso : null,
    exported_at: tpl.status === "exported" ? nowIso : null,
  };
}
