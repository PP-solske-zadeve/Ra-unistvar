import fs from "node:fs";
import path from "node:path";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";

const OUTPUT_DIR = path.join(process.cwd(), "public", "samples");

const FONT_CANDIDATES = [
  "C:/Windows/Fonts/arial.ttf",
  "C:/Windows/Fonts/segoeui.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
  "/System/Library/Fonts/Supplemental/Arial.ttf",
];

const BOLD_FONT_CANDIDATES = [
  "C:/Windows/Fonts/arialbd.ttf",
  "C:/Windows/Fonts/segoeuib.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
];

function findExistingFont(candidates) {
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function stripDiacritics(str) {
  return str
    .replace(/č/g, "c")
    .replace(/Č/g, "C")
    .replace(/š/g, "s")
    .replace(/Š/g, "S")
    .replace(/ž/g, "z")
    .replace(/Ž/g, "Z")
    .replace(/€/g, "EUR");
}

function formatDateOffset(offsetDays) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

function formatMoney(num) {
  return num.toFixed(2).replace(".", ",");
}

function makeSi56Iban(prefix13) {
  const base13 = prefix13.replace(/\D/g, "").padStart(13, "0").slice(0, 13);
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

const SAMPLE_INVOICES = [
  {
    fileName: "telekom-racun.pdf",
    supplierName: "Telekom Slovenije d.d.",
    supplierAddress: "Cigaletova ulica 15, 1000 Ljubljana",
    vatId: "SI67123457",
    iban: makeSi56Iban("0292200194812"),
    invoiceNumber: "2026-00412",
    reference: "SI00 2026-00412",
    issueDate: formatDateOffset(-6),
    dueDate: formatDateOffset(5),
    vatRate: 22,
    items: [
      { desc: "Poslovni optični internet 1 Gbps", qty: "1", unit: "mesec", net: 75.0 },
      { desc: "Mobilni paket Poslovni Neo (3x)", qty: "3", unit: "kos", net: 70.0 },
    ],
  },
  {
    fileName: "petrol-racun.pdf",
    supplierName: "Petrol d.d.",
    supplierAddress: "Dunajska cesta 50, 1000 Ljubljana",
    vatId: "SI80267432",
    iban: makeSi56Iban("0292200158321"),
    invoiceNumber: "PET-2026-01942",
    reference: "SI12 0194200001",
    issueDate: formatDateOffset(-10),
    dueDate: formatDateOffset(4),
    vatRate: 22,
    items: [
      { desc: "Q Max Diesel (službeni vozni park)", qty: "180", unit: "L", net: 215.5 },
      { desc: "Električno polnjenje Petrol OneCharge", qty: "1", unit: "paket", net: 97.0 },
    ],
  },
  {
    fileName: "komunala-celje-racun.pdf",
    supplierName: "Komunala Celje d.o.o.",
    supplierAddress: "Cesta v Trnovlje 12, 3000 Celje",
    vatId: "SI51298341",
    iban: makeSi56Iban("0121160309218"),
    invoiceNumber: "RAC-15/2026",
    reference: "SI00 152026",
    issueDate: formatDateOffset(-14),
    dueDate: formatDateOffset(2),
    vatRate: 9.5,
    items: [
      { desc: "Oskrba s pitno vodo in odvajanje", qty: "24", unit: "m3", net: 48.0 },
      { desc: "Ravnanje s komunalnimi odpadki", qty: "1", unit: "stor.", net: 36.0 },
    ],
  },
  {
    fileName: "novak-racunovodstvo-racun.pdf",
    supplierName: "Računovodski servis Novak s.p.",
    supplierAddress: "Prešernova ulica 8, 3000 Celje",
    vatId: "SI28419367",
    iban: makeSi56Iban("0400100481726"),
    invoiceNumber: "RN-2026-088",
    reference: "SI00 2026088",
    issueDate: formatDateOffset(-8),
    dueDate: formatDateOffset(7),
    vatRate: 22,
    items: [
      { desc: "Mesečno računovodstvo in obračun DDV", qty: "1", unit: "stor.", net: 320.0 },
      { desc: "Obračun plač in REK obrazcev", qty: "5", unit: "zaposl.", net: 100.0 },
    ],
  },
];

async function createSamplePdf(inv) {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  const regularPath = findExistingFont(FONT_CANDIDATES);
  const boldPath = findExistingFont(BOLD_FONT_CANDIDATES);

  let fontRegular;
  let fontBold;
  let unicodeSupported = false;

  if (regularPath && boldPath) {
    fontRegular = await pdfDoc.embedFont(fs.readFileSync(regularPath));
    fontBold = await pdfDoc.embedFont(fs.readFileSync(boldPath));
    unicodeSupported = true;
  } else {
    fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  }

  const txt = (s) => (unicodeSupported ? s : stripDiacritics(s));

  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const { height } = page.getSize();
  const teal = rgb(0.06, 0.46, 0.43);
  const dark = rgb(0.06, 0.09, 0.16);
  const muted = rgb(0.39, 0.45, 0.55);

  const draw = (text, x, y, size = 10, bold = false, color = dark) => {
    page.drawText(txt(text), {
      x,
      y,
      size,
      font: bold ? fontBold : fontRegular,
      color,
    });
  };

  // Glava dobavitelja
  draw(inv.supplierName, 50, height - 60, 16, true, teal);
  draw(inv.supplierAddress, 50, height - 78, 10, false, muted);
  draw(`ID za DDV: ${inv.vatId}`, 50, height - 94, 10, false, dark);
  draw(`IBAN: ${inv.iban}`, 50, height - 110, 10, false, dark);

  // Oznaka računa
  draw(`RAČUN št.: ${inv.invoiceNumber}`, 330, height - 60, 14, true, dark);
  draw(`Datum računa: ${inv.issueDate}`, 330, height - 82, 10, false, dark);
  draw(`Datum zapadlosti: ${inv.dueDate}`, 330, height - 98, 10, false, dark);
  draw(`Sklic: ${inv.reference}`, 330, height - 114, 10, false, dark);

  // Kupec
  page.drawRectangle({
    x: 50,
    y: height - 200,
    width: 495,
    height: 62,
    color: rgb(0.97, 0.98, 0.99),
    borderColor: rgb(0.88, 0.91, 0.94),
    borderWidth: 1,
  });
  draw("Prejemnik:", 64, height - 156, 9, true, muted);
  draw("Primer Podjetje d.o.o.", 64, height - 172, 11, true, dark);
  draw("Slovenska cesta 42, 1000 Ljubljana • ID za DDV: SI11223344", 64, height - 188, 9, false, muted);

  // Postavke
  let y = height - 245;
  draw("Opis storitve / blaga", 50, y, 10, true, muted);
  draw("Kol.", 330, y, 10, true, muted);
  draw("Enota", 380, y, 10, true, muted);
  draw("Neto (EUR)", 475, y, 10, true, muted);

  page.drawLine({
    start: { x: 50, y: y - 6 },
    end: { x: 545, y: y - 6 },
    thickness: 1,
    color: rgb(0.85, 0.88, 0.92),
  });

  y -= 28;
  let netTotal = 0;
  for (const item of inv.items) {
    netTotal += item.net;
    draw(item.desc, 50, y, 10, false, dark);
    draw(item.qty, 330, y, 10, false, dark);
    draw(item.unit, 380, y, 10, false, dark);
    draw(`${formatMoney(item.net)} EUR`, 475, y, 10, false, dark);
    y -= 22;
  }

  const vatAmount = Math.round(netTotal * (inv.vatRate / 100) * 100) / 100;
  const grossAmount = Math.round((netTotal + vatAmount) * 100) / 100;

  // Povzetek zneskov
  y -= 24;
  page.drawLine({
    start: { x: 300, y: y + 12 },
    end: { x: 545, y: y + 12 },
    thickness: 1,
    color: rgb(0.85, 0.88, 0.92),
  });

  draw("Neto znesek:", 300, y - 6, 10, false, dark);
  draw(`${formatMoney(netTotal)} EUR`, 465, y - 6, 10, true, dark);

  draw(`Znesek DDV (${formatMoney(inv.vatRate)} %):`, 300, y - 24, 10, false, dark);
  draw(`${formatMoney(vatAmount)} EUR`, 465, y - 24, 10, true, dark);

  draw("Skupaj za plačilo:", 300, y - 48, 12, true, teal);
  draw(`${formatMoney(grossAmount)} EUR`, 465, y - 48, 12, true, teal);

  draw("Valuta: EUR", 50, y - 48, 9, false, muted);
  draw("Hvala za zaupanje. Račun je izdan elektronsko.", 50, 70, 9, false, muted);

  const bytes = await pdfDoc.save();
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT_DIR, inv.fileName), bytes);
  console.log(`Ustvarjen vzorčni PDF: public/samples/${inv.fileName}`);
}

async function main() {
  for (const inv of SAMPLE_INVOICES) {
    await createSamplePdf(inv);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
