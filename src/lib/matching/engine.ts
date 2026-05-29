// src/lib/matching/engine.ts
// Scoring engine for card movement vs invoice matching.
// All weights and thresholds declared as constants for easy tuning.

export interface MatchCandidate {
  invoiceId: string;
  invoiceNumber: string;
  supplierName: string;
  invoiceDate: string;
  total: number;
  currency: string;
}

export interface CardMovementInput {
  merchantName: string;
  transactionDate: string;
  amount: number;
  currency: string;
}

export interface ScoreBreakdown {
  amountMatch: number;    // 0-1, weight 40%
  dateProximity: number;  // 0-1, weight 30%
  merchantName: number;   // 0-1, weight 20%
  currencyMatch: number;  // 0-1, weight 10%
}

export interface MatchResult {
  invoiceId: string;
  matchScore: number;
  scoreBreakdown: ScoreBreakdown;
  matchType: 'EXACT' | 'PROBABLE' | 'DOUBTFUL' | 'NO_MATCH';
}

// ── Weights ──────────────────────────────────────────────────
const WEIGHTS = { amount: 0.40, date: 0.30, merchant: 0.20, currency: 0.10 };
const THRESHOLDS = { EXACT: 0.90, PROBABLE: 0.70, DOUBTFUL: 0.50 };

// ── Scoring functions ────────────────────────────────────────
function scoreAmount(movAmount: number, invAmount: number, currency: string, invCurrency: string): number {
  // Same currency: direct comparison
  // Different currency: skip amount comparison (0.30 neutral score)
  if (currency !== invCurrency) return 0.30;

  const pctDiff = Math.abs(movAmount - invAmount) / invAmount;
  if (pctDiff === 0) return 1.00;
  if (pctDiff <= 0.01) return 0.95; // 1% diff (rounding)
  if (pctDiff <= 0.03) return 0.75; // 3% diff (IVA included/excluded)
  if (pctDiff <= 0.05) return 0.50;
  if (pctDiff <= 0.10) return 0.20;
  return 0.00;
}

function scoreDateProximity(movDate: string, invDate: string): number {
  const d1 = new Date(movDate).getTime();
  const d2 = new Date(invDate).getTime();
  const daysDiff = Math.abs(d1 - d2) / (1000 * 60 * 60 * 24);

  if (daysDiff === 0) return 1.00;
  if (daysDiff <= 1) return 0.95;
  if (daysDiff <= 3) return 0.80;
  if (daysDiff <= 7) return 0.55;
  if (daysDiff <= 14) return 0.30;
  return 0.00;
}

function scoreMerchantName(merchant: string, supplier: string): number {
  const a = normalize(merchant);
  const b = normalize(supplier);

  if (a === b) return 1.00;
  if (a.includes(b) || b.includes(a)) return 0.90;

  // Trigram similarity (simplified)
  const sim = trigramSimilarity(a, b);
  if (sim >= 0.90) return 1.00;
  if (sim >= 0.70) return 0.85;
  if (sim >= 0.50) return 0.60;
  if (sim >= 0.30) return 0.35;
  return 0.10;
}

function normalize(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')   // remove accents
    .replace(/[^a-z0-9\s]/g, ' ')      // remove special chars
    .replace(/\s+/g, ' ')
    .trim();
}

function trigramSimilarity(a: string, b: string): number {
  const getTrigrams = (s: string): Set<string> => {
    const trigrams = new Set<string>();
    const padded = `  ${s}  `;
    for (let i = 0; i < padded.length - 2; i++) {
      trigrams.add(padded.substring(i, i + 3));
    }
    return trigrams;
  };

  const ta = getTrigrams(a);
  const tb = getTrigrams(b);
  let intersection = 0;
  for (const t of ta) { if (tb.has(t)) intersection++; }
  return (2 * intersection) / (ta.size + tb.size);
}

function scoreCurrency(movCurrency: string, invCurrency: string): number {
  return movCurrency.toUpperCase() === invCurrency.toUpperCase() ? 1.00 : 0.00;
}

function classifyScore(score: number): 'EXACT' | 'PROBABLE' | 'DOUBTFUL' | 'NO_MATCH' {
  if (score >= THRESHOLDS.EXACT) return 'EXACT';
  if (score >= THRESHOLDS.PROBABLE) return 'PROBABLE';
  if (score >= THRESHOLDS.DOUBTFUL) return 'DOUBTFUL';
  return 'NO_MATCH';
}

// ── Main scoring function ────────────────────────────────────
export function scoreMatch(
  movement: CardMovementInput,
  candidate: MatchCandidate
): MatchResult {
  const breakdown: ScoreBreakdown = {
    amountMatch: scoreAmount(movement.amount, candidate.total, movement.currency, candidate.currency),
    dateProximity: scoreDateProximity(movement.transactionDate, candidate.invoiceDate),
    merchantName: scoreMerchantName(movement.merchantName, candidate.supplierName),
    currencyMatch: scoreCurrency(movement.currency, candidate.currency),
  };

  const total =
    breakdown.amountMatch * WEIGHTS.amount +
    breakdown.dateProximity * WEIGHTS.date +
    breakdown.merchantName * WEIGHTS.merchant +
    breakdown.currencyMatch * WEIGHTS.currency;

  const roundedTotal = Math.round(total * 10000) / 10000;

  return {
    invoiceId: candidate.invoiceId,
    matchScore: roundedTotal,
    scoreBreakdown: breakdown,
    matchType: classifyScore(roundedTotal),
  };
}

export function scoreAllCandidates(
  movement: CardMovementInput,
  candidates: MatchCandidate[]
): MatchResult[] {
  return candidates
    .map((c) => scoreMatch(movement, c))
    .filter((r) => r.matchType !== 'NO_MATCH')
    .sort((a, b) => b.matchScore - a.matchScore);
}

// ── Excel parser for card movements ─────────────────────────
import * as XLSX from 'xlsx';

export interface ParsedCardRow {
  merchantName: string;
  transactionDate: string;
  postingDate: string | null;
  amount: number;
  currency: string;
  cardLast4: string | null;
  cardholderName: string | null;
  reference: string | null;
  rawRow: Record<string, unknown>;
}

/**
 * Parse Excel file with card movements.
 * Handles common column name variations from CR banks.
 */
export function parseCardExcel(buffer: Buffer): ParsedCardRow[] {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  // Column name aliases (handles different bank formats)
  const findCol = (row: Record<string, unknown>, aliases: string[]): string => {
    for (const key of Object.keys(row)) {
      if (aliases.some((a) => key.toLowerCase().includes(a.toLowerCase()))) {
        return String(row[key] || '');
      }
    }
    return '';
  };

  const findAmount = (row: Record<string, unknown>, aliases: string[]): number => {
    const val = findCol(row, aliases);
    return Math.abs(parseFloat(val.replace(/[^0-9.-]/g, '')) || 0);
  };

  const parseDate = (val: string): string => {
    if (!val) return new Date().toISOString().substring(0, 10);
    // Handle DD/MM/YYYY and MM/DD/YYYY
    const parts = val.split(/[/\-\.]/);
    if (parts.length === 3) {
      const [a, b, c] = parts;
      if (c.length === 4) return `${c}-${b.padStart(2, '0')}-${a.padStart(2, '0')}`;
      return val.substring(0, 10);
    }
    return val.substring(0, 10);
  };

  return rows
    .filter((row) => {
      const merchant = findCol(row, ['comercio', 'merchant', 'descripcion', 'description', 'establecimiento']);
      return merchant.length > 0;
    })
    .map((row) => ({
      merchantName: findCol(row, ['comercio', 'merchant', 'descripcion', 'description', 'establecimiento']),
      transactionDate: parseDate(findCol(row, ['fecha transaccion', 'transaction date', 'fecha'])),
      postingDate: parseDate(findCol(row, ['fecha registro', 'posting date', 'fecha aplicacion'])) || null,
      amount: findAmount(row, ['monto', 'amount', 'importe', 'valor']),
      currency: findCol(row, ['moneda', 'currency']) || 'CRC',
      cardLast4: findCol(row, ['tarjeta', 'card', 'ultimos']).replace(/\D/g, '').slice(-4) || null,
      cardholderName: findCol(row, ['titular', 'cardholder', 'nombre tarjetahabiente']) || null,
      reference: findCol(row, ['referencia', 'reference', 'autorizacion', 'authorization']) || null,
      rawRow: row,
    }));
}
