"use client";

import {
  parseSlovenianInvoiceText,
  type OcrWordToken,
  type ParsedInvoiceResult,
} from "./parser";

export interface OcrExtractionProgress {
  stage: "reading_pdf" | "rendering_pages" | "ocr_init" | "ocr_running" | "parsing";
  progress: number; // 0..100
  message: string;
}

export interface OcrExtractionOutput {
  method: "pdf_text" | "ocr_pdf" | "ocr_image";
  rawText: string;
  averageConfidence: number;
  parsed: ParsedInvoiceResult;
}

async function extractTextLayerWithPdfJs(file: File): Promise<{
  text: string;
  pageCount: number;
}> {
  const pdfjsLib = await import("pdfjs-dist");
  pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  const pageTexts: string[] = [];
  const maxPages = Math.min(pdf.numPages, 5);

  for (let p = 1; p <= maxPages; p += 1) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();

    // Rekonstruiraj vrstice glede na Y koordinato, da ostanejo zneski ob oznakah
    const rows = new Map<number, { x: number; text: string }[]>();
    for (const item of content.items) {
      if (!("str" in item) || !("transform" in item)) continue;
      const text = item.str.trim();
      if (!text) continue;
      const y = Math.round(item.transform[5] / 4) * 4;
      const x = item.transform[4];
      const bucket = rows.get(y) ?? [];
      bucket.push({ x, text });
      rows.set(y, bucket);
    }

    const sortedYs = [...rows.keys()].sort((a, b) => b - a);
    const lines = sortedYs.map((y) => {
      const cells = (rows.get(y) ?? []).sort((a, b) => a.x - b.x);
      return cells.map((c) => c.text).join(" ");
    });

    pageTexts.push(lines.join("\n"));
  }

  return {
    text: pageTexts.join("\n\n").trim(),
    pageCount: pdf.numPages,
  };
}

async function renderPdfPagesToImages(
  file: File,
  onProgress?: (p: OcrExtractionProgress) => void,
): Promise<string[]> {
  const pdfjsLib = await import("pdfjs-dist");
  pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const maxPages = Math.min(pdf.numPages, 3);
  const images: string[] = [];

  for (let p = 1; p <= maxPages; p += 1) {
    onProgress?.({
      stage: "rendering_pages",
      progress: Math.round((p / maxPages) * 35),
      message: `Pretvarjanje skenirane strani ${p} od ${maxPages}…`,
    });

    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 2.0 });
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;

    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);

    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    images.push(canvas.toDataURL("image/png"));
  }

  return images;
}

async function runTesseractOnSources(
  sources: Array<File | string>,
  onProgress?: (p: OcrExtractionProgress) => void,
): Promise<{
  text: string;
  averageConfidence: number;
  words: OcrWordToken[];
}> {
  onProgress?.({
    stage: "ocr_init",
    progress: 40,
    message: "Nalaganje jezikovnega modela OCR (slv+eng)…",
  });

  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker(["slv", "eng"], 1, {
    logger: (m) => {
      if (m.status === "recognizing text" && typeof m.progress === "number") {
        onProgress?.({
          stage: "ocr_running",
          progress: Math.round(45 + m.progress * 45),
          message: `Prepoznavanje besedila (${Math.round(m.progress * 100)} %)…`,
        });
      }
    },
  });

  try {
    const texts: string[] = [];
    const confidences: number[] = [];
    const words: OcrWordToken[] = [];

    for (const src of sources) {
      const result = await worker.recognize(src, {}, { blocks: true });
      texts.push(result.data.text);
      if (typeof result.data.confidence === "number") {
        confidences.push(result.data.confidence);
      }

      const blocks = result.data.blocks ?? [];
      for (const block of blocks) {
        for (const para of block.paragraphs ?? []) {
          for (const line of para.lines ?? []) {
            for (const word of line.words ?? []) {
              if (word.text?.trim()) {
                words.push({
                  text: word.text.trim(),
                  confidence: word.confidence ?? result.data.confidence ?? 75,
                });
              }
            }
          }
        }
      }
    }

    const avg =
      confidences.length > 0
        ? confidences.reduce((a, b) => a + b, 0) / confidences.length
        : 75;

    return {
      text: texts.join("\n\n").trim(),
      averageConfidence: avg,
      words,
    };
  } finally {
    await worker.terminate();
  }
}

export async function extractInvoiceWithOcr(
  file: File,
  onProgress?: (p: OcrExtractionProgress) => void,
): Promise<OcrExtractionOutput> {
  const isPdf =
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

  if (isPdf) {
    onProgress?.({
      stage: "reading_pdf",
      progress: 15,
      message: "Preverjanje besedilnega sloja PDF z pdf.js…",
    });

    try {
      const pdfResult = await extractTextLayerWithPdfJs(file);
      const compactLength = pdfResult.text.replace(/\s+/g, "").length;
      if (compactLength >= 60) {
        onProgress?.({
          stage: "parsing",
          progress: 92,
          message: "Razčlenjevanje polj računa iz PDF besedila…",
        });

        const parsed = parseSlovenianInvoiceText(pdfResult.text, {
          source: "pdf_text",
        });

        return {
          method: "pdf_text",
          rawText: pdfResult.text,
          averageConfidence: 96,
          parsed,
        };
      }
    } catch {
      // Če izvleček besedila z pdf.js ne uspe, nadaljuj s slikovnim OCR kot rezervo.
    }

    const pageImages = await renderPdfPagesToImages(file, onProgress);
    if (pageImages.length === 0) {
      throw new Error("PDF dokumenta ni bilo mogoče pretvoriti v sliko za OCR.");
    }

    const ocrResult = await runTesseractOnSources(pageImages, onProgress);
    onProgress?.({
      stage: "parsing",
      progress: 94,
      message: "Razčlenjevanje polj računa…",
    });

    const parsed = parseSlovenianInvoiceText(ocrResult.text, {
      source: "ocr",
      averageOcrConfidence: ocrResult.averageConfidence,
      words: ocrResult.words,
    });

    return {
      method: "ocr_pdf",
      rawText: ocrResult.text,
      averageConfidence: Math.round(ocrResult.averageConfidence),
      parsed,
    };
  }

  // Slike (JPG/PNG) gredo neposredno v Tesseract.js
  const ocrResult = await runTesseractOnSources([file], onProgress);
  onProgress?.({
    stage: "parsing",
    progress: 94,
    message: "Razčlenjevanje polj računa…",
  });

  const parsed = parseSlovenianInvoiceText(ocrResult.text, {
    source: "ocr",
    averageOcrConfidence: ocrResult.averageConfidence,
    words: ocrResult.words,
  });

  return {
    method: "ocr_image",
    rawText: ocrResult.text,
    averageConfidence: Math.round(ocrResult.averageConfidence),
    parsed,
  };
}
