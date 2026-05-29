// src/lib/ocr/google-vision.ts
// Google Cloud Vision OCR — DOCUMENT_TEXT_DETECTION feature
// Handles phone photos and scanned PDFs with 95%+ accuracy.
// Cost: first 1,000 units/month free → $1.50/1,000 after that.
//
// Setup: https://console.cloud.google.com → Enable Vision API → Create API Key
// Add GOOGLE_VISION_API_KEY="AIzaSy..." to .env

import type { OcrResult } from './engine';
import { extractFieldsFromText } from './text-extractor';

const VISION_BASE = 'https://vision.googleapis.com/v1';

// ── Check if Vision is configured ────────────────────────────────
export function isGoogleVisionConfigured(): boolean {
  return !!process.env.GOOGLE_VISION_API_KEY;
}

function getApiKey(): string {
  const key = process.env.GOOGLE_VISION_API_KEY;
  if (!key) {
    throw new Error(
      'GOOGLE_VISION_API_KEY no está configurado en .env. ' +
      'Ve a console.cloud.google.com → Vision API → Credentials → Create API Key'
    );
  }
  return key;
}

// ── Build result from extracted text ─────────────────────────────
function buildResult(
  rawText: string,
  confidence: number,
  engine: string,
  processingMs: number,
  extra: Record<string, unknown> = {}
): OcrResult {
  const fields = extractFieldsFromText(rawText);
  const scale = Math.max(0.5, confidence);

  return {
    invoiceNumber: { value: fields.invoiceNumber.value, confidence: parseFloat((fields.invoiceNumber.confidence * scale).toFixed(3)) },
    supplierName:  { value: fields.supplierName.value,  confidence: parseFloat((fields.supplierName.confidence  * scale).toFixed(3)) },
    supplierTaxId: { value: fields.supplierTaxId.value, confidence: parseFloat((fields.supplierTaxId.confidence * scale).toFixed(3)) },
    invoiceDate:   { value: fields.invoiceDate.value,   confidence: parseFloat((fields.invoiceDate.confidence   * scale).toFixed(3)) },
    subtotal:      { value: fields.subtotal.value,      confidence: parseFloat((fields.subtotal.confidence      * scale).toFixed(3)) },
    taxAmount:     { value: fields.taxAmount.value,     confidence: parseFloat((fields.taxAmount.confidence     * scale).toFixed(3)) },
    total:         { value: fields.total.value,         confidence: parseFloat((fields.total.confidence         * scale).toFixed(3)) },
    currency:      { value: fields.currency.value,      confidence: parseFloat((fields.currency.confidence      * scale).toFixed(3)) },
    engine,
    processingMs,
    rawResponse: {
      visionConfidence: confidence,
      rawTextPreview: rawText.substring(0, 3000),
      ...extra,
    },
  };
}

// ── Image OCR (JPG / PNG / WEBP) ──────────────────────────────────
// Uses images:annotate with DOCUMENT_TEXT_DETECTION.
// DOCUMENT_TEXT_DETECTION is optimized for dense text on documents —
// much better than TEXT_DETECTION for invoices.
export async function extractFromImageWithVision(
  buffer: Buffer
): Promise<OcrResult> {
  const start = Date.now();
  const key = getApiKey();

  const body = {
    requests: [{
      image: { content: buffer.toString('base64') },
      features: [{ type: 'DOCUMENT_TEXT_DETECTION', maxResults: 1 }],
      imageContext: {
        languageHints: ['es', 'en'],  // Spanish primary, English fallback
      },
    }],
  };

  const res = await fetch(`${VISION_BASE}/images:annotate?key=${key}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Vision API ${res.status}: ${errText}`);
  }

  const data = await res.json() as { responses: VisionImageResponse[] };
  const vRes = data.responses?.[0];

  if (vRes?.error) {
    throw new Error(`Google Vision error: ${vRes.error.message} (code ${vRes.error.code})`);
  }

  const rawText = vRes?.fullTextAnnotation?.text ?? '';
  // Page-level confidence from Vision (0.0 – 1.0)
  const confidence = vRes?.fullTextAnnotation?.pages?.[0]?.confidence ?? 0.85;

  return buildResult(rawText, confidence, 'google-vision', Date.now() - start);
}

// ── Scanned PDF OCR ───────────────────────────────────────────────
// Uses files:annotate (supports PDF/TIFF natively, up to 5 pages).
// No need to convert PDF pages to images — Vision handles it directly.
export async function extractFromScannedPdfWithVision(
  buffer: Buffer
): Promise<OcrResult> {
  const start = Date.now();
  const key = getApiKey();

  const body = {
    requests: [{
      inputConfig: {
        content: buffer.toString('base64'),
        mimeType: 'application/pdf',
      },
      features: [{ type: 'DOCUMENT_TEXT_DETECTION' }],
      pages: [1, 2, 3],  // First 3 pages (most invoices fit in 1-2 pages)
    }],
  };

  const res = await fetch(`${VISION_BASE}/files:annotate?key=${key}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Vision Files API ${res.status}: ${errText}`);
  }

  const data = await res.json() as { responses: VisionFileResponse[] };
  const fileRes = data.responses?.[0];

  if ((fileRes as any)?.error) {
    throw new Error(`Google Vision Files error: ${(fileRes as any).error.message}`);
  }

  // files:annotate returns nested responses — one entry per page
  const pageResponses: VisionImageResponse[] = fileRes?.responses ?? [];
  const rawText = pageResponses
    .map((p) => p.fullTextAnnotation?.text ?? '')
    .filter(Boolean)
    .join('\n\n--- Página siguiente ---\n\n');

  const confidences = pageResponses
    .map((p) => p.fullTextAnnotation?.pages?.[0]?.confidence ?? 0.85)
    .filter((c) => c > 0);
  const avgConfidence = confidences.length > 0
    ? confidences.reduce((a, b) => a + b, 0) / confidences.length
    : 0.85;

  return buildResult(
    rawText,
    avgConfidence,
    'google-vision-pdf',
    Date.now() - start,
    { pageCount: pageResponses.length }
  );
}

// ── Types ─────────────────────────────────────────────────────────
interface VisionImageResponse {
  fullTextAnnotation?: {
    text: string;
    pages?: Array<{ confidence: number }>;
  };
  error?: { code: number; message: string };
}

interface VisionFileResponse {
  responses: VisionImageResponse[];
  inputConfig?: { mimeType: string };
}
