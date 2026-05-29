// src/lib/ocr/image-ocr.ts
// Runs Tesseract.js OCR on JPG/PNG buffers.
// Languages: Spanish + English (covers Costa Rican invoices).
// First call downloads language data (~15MB) — subsequent calls use cache.

import type { OcrResult } from './engine';
import { extractFieldsFromText } from './text-extractor';
import path from 'path';

export async function extractFromImage(buffer: Buffer, mimeHint?: string): Promise<OcrResult> {
  const start = Date.now();

  const Tesseract = (await import('tesseract.js')).default;

  // Language data cache dir — use tmp or project root
  const langPath = path.join(process.cwd(), '.tesseract-cache');

  const { data } = await Tesseract.recognize(
    buffer,
    'spa+eng', // Spanish primary, English fallback
    {
      logger: () => {}, // suppress progress logs in server context
      langPath,
    }
  );

  const rawText = data.text ?? '';
  const ocrConfidence = (data.confidence ?? 0) / 100; // Tesseract: 0-100 → 0-1

  const fields = extractFieldsFromText(rawText);

  // Scale field confidence by Tesseract's overall image quality score
  // A blurry scan (40% confidence) makes every extracted field less reliable
  const scale = Math.max(0.4, ocrConfidence);

  return {
    invoiceNumber: { value: fields.invoiceNumber.value, confidence: parseFloat((fields.invoiceNumber.confidence * scale).toFixed(3)) },
    supplierName:  { value: fields.supplierName.value,  confidence: parseFloat((fields.supplierName.confidence  * scale).toFixed(3)) },
    supplierTaxId: { value: fields.supplierTaxId.value, confidence: parseFloat((fields.supplierTaxId.confidence * scale).toFixed(3)) },
    invoiceDate:   { value: fields.invoiceDate.value,   confidence: parseFloat((fields.invoiceDate.confidence   * scale).toFixed(3)) },
    subtotal:      { value: fields.subtotal.value,      confidence: parseFloat((fields.subtotal.confidence      * scale).toFixed(3)) },
    taxAmount:     { value: fields.taxAmount.value,     confidence: parseFloat((fields.taxAmount.confidence     * scale).toFixed(3)) },
    total:         { value: fields.total.value,         confidence: parseFloat((fields.total.confidence         * scale).toFixed(3)) },
    currency:      { value: fields.currency.value,      confidence: parseFloat((fields.currency.confidence      * scale).toFixed(3)) },
    engine: 'tesseract',
    processingMs: Date.now() - start,
    rawResponse: {
      tesseractConfidence: data.confidence,
      rawTextPreview: rawText.substring(0, 3000),
    },
  };
}
