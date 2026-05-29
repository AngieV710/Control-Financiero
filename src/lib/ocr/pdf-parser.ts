// src/lib/ocr/pdf-parser.ts
// Extracts text from digital PDFs using pdf-parse (no cloud, no API keys).
// For scanned PDFs (no text layer), throws PDF_NO_TEXT so the caller
// can fall through to Tesseract image OCR.

import type { OcrResult } from './engine';
import { extractFieldsFromText } from './text-extractor';

export class PdfNoTextError extends Error {
  constructor() { super('PDF_NO_TEXT'); }
}

export async function extractFromPdf(buffer: Buffer): Promise<OcrResult> {
  const start = Date.now();

  // require() avoids webpack ESM/CJS conflicts with pdf-parse.
  // pdf-parse is CJS-only and tries to read test files at require-time
  // when bundled by Next.js — dynamic require skips the bundler.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const pdfParse = require('pdf-parse') as (buf: Buffer, opts?: Record<string, unknown>) => Promise<{ text: string; numpages: number }>;

  let data: { text: string; numpages: number };
  try {
    data = await pdfParse(buffer, { max: 0 });
  } catch (_err: any) {
    // pdf-parse can fail on PDFs with newer XRef formats (1.5+), encrypted files,
    // or any other format issue. Treat all failures as "no text" so the
    // caller can fall through to Google Vision or Tesseract.
    throw new PdfNoTextError();
  }

  const rawText = data.text ?? '';

  // If the PDF has fewer than 50 meaningful characters, it's likely scanned
  const meaningfulChars = rawText.replace(/\s/g, '').length;
  if (meaningfulChars < 50) {
    throw new PdfNoTextError();
  }

  const fields = extractFieldsFromText(rawText);

  return {
    ...fields,
    engine: 'pdf-parse',
    processingMs: Date.now() - start,
    rawResponse: {
      numPages: data.numpages,
      textLength: rawText.length,
      // First 3000 chars for manual review / debugging
      rawTextPreview: rawText.substring(0, 3000),
    },
  };
}
