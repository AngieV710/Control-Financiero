// src/lib/ocr/text-extractor.ts
// Extracts invoice fields from raw text (PDF layer or Tesseract output).
// Tuned for Costa Rican Hacienda invoices and general Latin American formats.

import type { OcrResult } from './engine';

// ── Helpers ──────────────────────────────────────────────────

function parseAmount(raw: string): number | null {
  // Strip currency symbols, spaces, thousands separators (comma or period as thousands)
  // CR uses: 1.234.567,89 (European) or 1,234,567.89 (US) — handle both
  let s = raw.replace(/[₡$€£\s]/g, '').trim();

  // If both comma and period exist, determine which is decimal separator
  const hasComma = s.includes(',');
  const hasDot = s.includes('.');

  if (hasComma && hasDot) {
    // The last separator is decimal: "1.234,56" → 1234.56 | "1,234.56" → 1234.56
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      // European: 1.234.567,89
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      // US: 1,234,567.89
      s = s.replace(/,/g, '');
    }
  } else if (hasComma && !hasDot) {
    // Could be thousands "1,234" or decimal "1,56"
    const parts = s.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      s = s.replace(',', '.'); // decimal
    } else {
      s = s.replace(/,/g, ''); // thousands
    }
  }
  // else: only dots or no separator → parse as-is

  const num = parseFloat(s);
  return isNaN(num) || num <= 0 ? null : num;
}

function parseDate(raw: string): string | null {
  raw = raw.trim();

  // ISO 8601: 2024-01-15 or 2024-01-15T10:30:00
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  // DD/MM/YYYY or DD-MM-YYYY (most common in CR)
  const dmy = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const d = dmy[1].padStart(2, '0');
    const m = dmy[2].padStart(2, '0');
    const y = dmy[3];
    // Sanity check month
    if (parseInt(m) >= 1 && parseInt(m) <= 12) return `${y}-${m}-${d}`;
  }

  // MM/DD/YYYY (US format, less common in CR)
  const mdy = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (mdy) {
    const m2 = mdy[1].padStart(2, '0');
    const d2 = mdy[2].padStart(2, '0');
    const y2 = mdy[3];
    if (parseInt(m2) >= 1 && parseInt(m2) <= 12) return `${y2}-${m2}-${d2}`;
  }

  return null;
}

// ── Main extractor ───────────────────────────────────────────

export function extractFieldsFromText(rawText: string): Omit<OcrResult, 'engine' | 'processingMs' | 'rawResponse'> {
  // Normalize: collapse multiple spaces, keep line breaks for context
  const text = rawText.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ');
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  // ── Invoice Number ──────────────────────────────────────
  let invoiceNumber: string | null = null;
  let invoiceNumberConf = 0;

  // CR consecutive format: 00100001010000000001
  const crConsec = text.match(/\b(\d{20})\b/);
  if (crConsec) {
    invoiceNumber = crConsec[1];
    invoiceNumberConf = 0.90;
  }

  // FE-XXX-NNNNNNN or similar alphanumeric patterns labeled
  if (!invoiceNumber) {
    const labeled = text.match(
      /(?:n[úu]mero\s*(?:de\s*)?factura|factura\s*n[°º]?|n[°º]|invoice\s*(?:number|no)?|consecutivo)[:\s#]*([A-Z0-9\-\/]{5,30})/i
    );
    if (labeled) {
      invoiceNumber = labeled[1].trim();
      invoiceNumberConf = 0.85;
    }
  }

  // General: FE- prefix or alphanumeric with dashes
  if (!invoiceNumber) {
    const fe = text.match(/\b(FE[\-\s]?\d{3}[\-\s]?\d{5,})\b/i);
    if (fe) {
      invoiceNumber = fe[1].replace(/\s/g, '');
      invoiceNumberConf = 0.80;
    }
  }

  if (!invoiceNumber) {
    const generic = text.match(/\b([A-Z]{1,4}[\-\/]\d{3,}[\-\/]\d{4,})\b/);
    if (generic) {
      invoiceNumber = generic[1];
      invoiceNumberConf = 0.65;
    }
  }

  // ── Supplier Tax ID (Cédula Jurídica / RUT / NIT) ────────
  let supplierTaxId: string | null = null;
  let supplierTaxIdConf = 0;

  // Labeled: "Cédula jurídica:" or "RUC:" or "NIT:" or "Tax ID:"
  const taxIdLabeled = text.match(
    /(?:c[eé]dula\s*(?:jur[ií]dica)?|ruc|nit|tax\s*id|n[°º]?\s*contribuyente)[:\s]*(\d[\d\-]{7,14})/i
  );
  if (taxIdLabeled) {
    supplierTaxId = taxIdLabeled[1].replace(/\s/g, '');
    supplierTaxIdConf = 0.90;
  }

  // CR physical format: X-XXXX-XXXX or X-XXX-XXXXXX
  if (!supplierTaxId) {
    const crPhysical = text.match(/\b(\d{1,2}-\d{3,4}-\d{4,6})\b/);
    if (crPhysical) {
      supplierTaxId = crPhysical[1];
      supplierTaxIdConf = 0.80;
    }
  }

  // Plain 10-12 digit number (national ID or company ID)
  if (!supplierTaxId) {
    const plain = text.match(/\b(\d{10,12})\b/);
    if (plain) {
      supplierTaxId = plain[1];
      supplierTaxIdConf = 0.60;
    }
  }

  // ── Supplier Name ─────────────────────────────────────────
  let supplierName: string | null = null;
  let supplierNameConf = 0;

  // Look for labeled supplier name
  const nameLabeled = text.match(
    /(?:emisor|proveedor|raz[oó]n\s*social|nombre\s*(?:del\s*emisor|empresa|comercial)?|supplier|from)[:\s]+([^\n]{5,80})/i
  );
  if (nameLabeled) {
    supplierName = nameLabeled[1].trim().replace(/\s+/g, ' ').substring(0, 100);
    supplierNameConf = 0.82;
  }

  // CR company suffixes: S.A., Ltda., S.R.L., GmbH, S.A.S.
  if (!supplierName) {
    const company = text.match(
      /([A-ZÁÉÍÓÚÑ][^.\n]{3,60}(?:S\.A\.|Ltda\.|S\.R\.L\.|S\.A\.S\.|S\.R\.L|Ltda|Inc\.|Corp\.)\.?)/
    );
    if (company) {
      supplierName = company[1].trim();
      supplierNameConf = 0.70;
    }
  }

  // ── Invoice Date ──────────────────────────────────────────
  let invoiceDate: string | null = null;
  let invoiceDateConf = 0;

  // Labeled date
  const dateLabeled = text.match(
    /(?:fecha\s*(?:de?\s*emisi[oó]n|factura|comprobante)?|date(?:\s*of\s*invoice)?)[:\s]+(\d{1,4}[\-\/]\d{1,2}[\-\/]\d{2,4})/i
  );
  if (dateLabeled) {
    invoiceDate = parseDate(dateLabeled[1]);
    if (invoiceDate) invoiceDateConf = 0.90;
  }

  // Fallback: any date in common formats (take the first one found)
  if (!invoiceDate) {
    const dates = [...text.matchAll(/\b(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4})\b/g)];
    for (const m of dates) {
      invoiceDate = parseDate(m[1]);
      if (invoiceDate) {
        invoiceDateConf = 0.65;
        break;
      }
    }
  }

  // ── Currency ──────────────────────────────────────────────
  let currency: string | null = null;
  let currencyConf = 0;

  if (/₡|colones?|\bCRC\b/i.test(text)) { currency = 'CRC'; currencyConf = 0.97; }
  else if (/\bUSD\b|US\s*dollar|d[oó]lares?\s*(?:americanos?|estadounidenses?)/i.test(text)) { currency = 'USD'; currencyConf = 0.97; }
  else if (/\bEUR\b|euros?|€/i.test(text)) { currency = 'EUR'; currencyConf = 0.97; }
  else if (/\bMXN\b|pesos?\s*mexicanos?/i.test(text)) { currency = 'MXN'; currencyConf = 0.97; }
  // Fallback: $ symbol — could be USD or CRC (colones sometimes shown as $)
  else if (/\$/.test(text)) { currency = 'USD'; currencyConf = 0.60; }

  // ── Amounts ───────────────────────────────────────────────
  let total: number | null = null;
  let subtotal: number | null = null;
  let taxAmount: number | null = null;
  let totalConf = 0, subtotalConf = 0, taxConf = 0;

  // Total — look for the largest labeled amount (usually at bottom of invoice)
  const totalPatterns = [
    /(?:total\s*general|total\s*(?:a\s*pagar|factura|comprobante)|gran\s*total|monto\s*total|amount\s*due|total\s*amount)[:\s]*([₡$€]?\s*[\d.,]+)/gi,
    /(?:^|\s)total[:\s]+([₡$€]?\s*[\d.,]+)/gim,
  ];
  for (const pat of totalPatterns) {
    const matches = [...text.matchAll(pat)];
    if (matches.length > 0) {
      // Take the last match (usually the final total at bottom)
      const last = matches[matches.length - 1];
      total = parseAmount(last[1]);
      if (total) { totalConf = 0.88; break; }
    }
  }

  // Subtotal / Base imponible
  const subtotalMatch = text.match(
    /(?:subtotal|base\s*imponible|monto\s*gravable|venta\s*neta|sub\s*total|net\s*amount|amount\s*before\s*tax)[:\s]*([₡$€]?\s*[\d.,]+)/i
  );
  if (subtotalMatch) {
    subtotal = parseAmount(subtotalMatch[1]);
    if (subtotal) subtotalConf = 0.85;
  }

  // IVA / Tax
  const taxMatch = text.match(
    /(?:i\.?v\.?a\.?|impuesto|tax(?:es)?(?:\s*amount)?|iva\s*\d+%?)[:\s]*([₡$€]?\s*[\d.,]+)/i
  );
  if (taxMatch) {
    taxAmount = parseAmount(taxMatch[1]);
    if (taxAmount) taxConf = 0.85;
  }

  // Derive missing amounts if we have 2 of 3
  if (total && taxAmount && !subtotal) {
    subtotal = parseFloat((total - taxAmount).toFixed(2));
    subtotalConf = 0.75;
  }
  if (total && subtotal && !taxAmount) {
    taxAmount = parseFloat((total - subtotal).toFixed(2));
    taxConf = 0.75;
  }
  if (subtotal && taxAmount && !total) {
    total = parseFloat((subtotal + taxAmount).toFixed(2));
    totalConf = 0.75;
  }

  return {
    invoiceNumber: { value: invoiceNumber, confidence: invoiceNumberConf },
    supplierName: { value: supplierName, confidence: supplierNameConf },
    supplierTaxId: { value: supplierTaxId, confidence: supplierTaxIdConf },
    invoiceDate: { value: invoiceDate, confidence: invoiceDateConf },
    subtotal: { value: subtotal, confidence: subtotalConf },
    taxAmount: { value: taxAmount, confidence: taxConf },
    total: { value: total, confidence: totalConf },
    currency: { value: currency, confidence: currencyConf },
  };
}
