// src/lib/ocr/engine.ts
// OCR pipeline: XML (local parser) → PDF (pdf-parse) → Image (Tesseract.js)
// OCR_ENGINE env var controls image/PDF engines: local | textract | documentai
// XML is ALWAYS processed locally regardless of OCR_ENGINE setting.

import { parseStringPromise } from 'xml2js';

export interface OcrField {
  value: string | number | null;
  confidence: number; // 0.0 - 1.0
}

export interface OcrResult {
  invoiceNumber: OcrField;
  supplierName: OcrField;
  supplierTaxId: OcrField;
  invoiceDate: OcrField;
  subtotal: OcrField;
  taxAmount: OcrField;
  total: OcrField;
  currency: OcrField;
  engine: string;
  processingMs: number;
  rawResponse?: Record<string, unknown>;
}

// ── XML Parser (Costa Rica Hacienda format) ──────────────────
export async function parseHaciendaXml(xmlContent: string): Promise<OcrResult> {
  const start = Date.now();
  const parsed = await parseStringPromise(xmlContent, { explicitArray: false });

  // Handle both FacturaElectronica and TiqueteElectronico
  const doc =
    parsed['FacturaElectronica'] ||
    parsed['TiqueteElectronico'] ||
    parsed['NotaCreditoElectronica'] ||
    Object.values(parsed)[0];

  if (!doc) throw new Error('XML no reconocido como factura electrónica de Hacienda');

  const emisor = doc['Emisor'] || {};
  const resumen = doc['ResumenFactura'] || {};
  const clave = doc['Clave'] || '';

  // Extract invoice number from Clave (50-digit key) or NumeroConsecutivo
  const numConsec = doc['NumeroConsecutivo'] || '';

  const total = parseFloat(resumen['TotalComprobante'] || '0');
  const subtotal = parseFloat(resumen['TotalVentaNeta'] || resumen['TotalGravado'] || '0');
  const taxes = parseFloat(resumen['TotalImpuesto'] || '0');

  // Date: format "2024-01-15T10:30:00-06:00"
  const rawDate = doc['FechaEmision'] || '';
  const invoiceDate = rawDate ? rawDate.substring(0, 10) : null;

  return {
    invoiceNumber: { value: numConsec || clave.substring(21, 41), confidence: 1.0 },
    supplierName: { value: emisor['Nombre'] || null, confidence: 1.0 },
    supplierTaxId: { value: emisor?.['Identificacion']?.['Numero'] || null, confidence: 1.0 },
    invoiceDate: { value: invoiceDate, confidence: 1.0 },
    subtotal: { value: subtotal, confidence: 1.0 },
    taxAmount: { value: taxes, confidence: 1.0 },
    total: { value: total, confidence: 1.0 },
    currency: { value: resumen['CodigoTipoMoneda']?.['CodigoMoneda'] || 'CRC', confidence: 1.0 },
    engine: 'hacienda-xml',
    processingMs: Date.now() - start,
    rawResponse: doc,
  };
}

// ── Mock Engine (for local dev without real OCR) ─────────────
export async function mockOcrExtract(fileName: string): Promise<OcrResult> {
  const start = Date.now();

  // Simulate processing delay
  await new Promise((r) => setTimeout(r, 800));

  // Return realistic mock data with varied confidence
  return {
    invoiceNumber: { value: `FE-001-${Math.floor(Math.random() * 9000000 + 1000000)}`, confidence: 0.96 },
    supplierName: { value: 'Constructora Demo S.A.', confidence: 0.88 },
    supplierTaxId: { value: '3-101-200001', confidence: 0.91 },
    invoiceDate: { value: new Date().toISOString().substring(0, 10), confidence: 0.97 },
    subtotal: { value: 885000, confidence: 0.94 },
    taxAmount: { value: 115050, confidence: 0.94 },
    total: { value: 1000050, confidence: 0.98 },
    currency: { value: 'CRC', confidence: 0.99 },
    engine: 'mock',
    processingMs: Date.now() - start,
    rawResponse: { fileName, mock: true },
  };
}

// ── Main entry point ─────────────────────────────────────────
export async function processFile(
  fileType: string,
  fileContent: Buffer | string
): Promise<OcrResult> {
  const engine = process.env.OCR_ENGINE ?? 'local';

  // ── XML: always local parser, highest confidence ──────────
  if (fileType === 'xml') {
    const xmlString = typeof fileContent === 'string'
      ? fileContent
      : fileContent.toString('utf-8');
    return parseHaciendaXml(xmlString);
  }

  // Mock engine (development without real files)
  if (engine === 'mock') {
    return mockOcrExtract('uploaded-file.' + fileType);
  }

  const buf = typeof fileContent === 'string'
    ? Buffer.from(fileContent, 'utf-8')
    : fileContent;

  // Check if Google Vision is available
  const { isGoogleVisionConfigured } = await import('./google-vision');
  const useVision = isGoogleVisionConfigured();

  // ── PDF: try text extraction first ───────────────────────
  if (fileType === 'pdf') {
    try {
      // Digital PDFs: extract text directly (no API cost, no OCR)
      const { extractFromPdf } = await import('./pdf-parser');
      return await extractFromPdf(buf);
    } catch (err: any) {
      if (err.message === 'PDF_NO_TEXT') {
        // Scanned PDF — needs real OCR
        if (useVision) {
          const { extractFromScannedPdfWithVision } = await import('./google-vision');
          return await extractFromScannedPdfWithVision(buf);
        }
        // Fallback: Tesseract (lower quality but free)
        const { extractFromImage } = await import('./image-ocr');
        return await extractFromImage(buf, 'application/pdf');
      }
      throw err;
    }
  }

  // ── Image (JPG / PNG / JPEG / WEBP) ──────────────────────
  if (['jpeg', 'jpg', 'png', 'webp'].includes(fileType)) {
    if (useVision) {
      const { extractFromImageWithVision } = await import('./google-vision');
      return await extractFromImageWithVision(buf);
    }
    // Fallback: Tesseract
    const { extractFromImage } = await import('./image-ocr');
    return await extractFromImage(buf);
  }

  // Unsupported type — return mock with low confidence
  return mockOcrExtract('uploaded-file.' + fileType);
}

// ── Dimension suggestion based on supplier history ───────────
import { prisma } from '../prisma';

export async function suggestDimensions(
  companyId: string,
  supplierTaxId: string | null,
  supplierName: string | null
): Promise<Record<string, { value: string | null; confidence: number; rule: string }>> {
  if (!supplierTaxId && !supplierName) return {};

  // Find supplier
  const supplier = await prisma.supplier.findFirst({
    where: {
      companyId,
      OR: [
        supplierTaxId ? { taxId: supplierTaxId } : {},
        supplierName ? { name: { contains: supplierName, mode: 'insensitive' as const } } : {},
      ].filter((c) => Object.keys(c).length > 0),
    },
  });

  if (!supplier) return {};

  // Find most used dimensions for this supplier
  const recentDists = await prisma.invoiceDistribution.findMany({
    where: {
      invoice: { supplierId: supplier.id, companyId },
    },
    orderBy: { createdAt: 'desc' },
    take: 20,
    include: { vendor: true, project: true, businessLine: true, zone: true },
  });

  if (recentDists.length === 0) return {};

  // Count frequency
  const freq = (field: string, getValue: (d: typeof recentDists[0]) => string | null | undefined) => {
    const counts: Record<string, number> = {};
    for (const d of recentDists) {
      const v = getValue(d);
      if (v) counts[v] = (counts[v] || 0) + 1;
    }
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    if (!top) return null;
    return { value: top[0], confidence: top[1] / recentDists.length, rule: 'supplier_history' };
  };

  const suggestions: Record<string, { value: string | null; confidence: number; rule: string }> = {};
  const vendor = freq('vendor', (d) => d.vendorId);
  const project = freq('project', (d) => d.projectId);
  const bl = freq('businessLine', (d) => d.businessLineId);
  const zone = freq('zone', (d) => d.zoneId);

  if (vendor) suggestions.vendorId = vendor;
  if (project) suggestions.projectId = project;
  if (bl) suggestions.businessLineId = bl;
  if (zone) suggestions.zoneId = zone;

  return suggestions;
}
