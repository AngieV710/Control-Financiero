// src/lib/__tests__/financial.test.ts
import { validateInvoiceFinancials, FinancialValidationError } from '../validators/financial';

describe('validateInvoiceFinancials', () => {
  const validBase = {
    subtotal: 885000,
    taxAmount: 115050,
    total: 1000050,
    distributions: [{ percentage: 100, amount: 1000050 }],
  };

  test('passes with valid data', () => {
    expect(() => validateInvoiceFinancials(validBase)).not.toThrow();
  });

  test('fails when total != subtotal + taxes', () => {
    expect(() => validateInvoiceFinancials({ ...validBase, total: 999999 }))
      .toThrow(FinancialValidationError);
  });

  test('fails when distributions dont sum to 100%', () => {
    expect(() => validateInvoiceFinancials({
      ...validBase,
      distributions: [
        { percentage: 60, amount: 600030 },
        { percentage: 30, amount: 300015 },
      ],
    })).toThrow(/100%/);
  });

  test('fails with negative amounts', () => {
    expect(() => validateInvoiceFinancials({ ...validBase, subtotal: -100, total: -100 + 115050 }))
      .toThrow(FinancialValidationError);
  });

  test('fails with zero percentage in distribution', () => {
    expect(() => validateInvoiceFinancials({
      ...validBase,
      distributions: [
        { percentage: 0, amount: 0 },
        { percentage: 100, amount: 1000050 },
      ],
    })).toThrow(/positivos/);
  });

  test('fails with empty distributions', () => {
    expect(() => validateInvoiceFinancials({ ...validBase, distributions: [] }))
      .toThrow(/distribución/);
  });

  test('passes with multi-line distributions summing to 100%', () => {
    expect(() => validateInvoiceFinancials({
      ...validBase,
      distributions: [
        { percentage: 40, amount: 400020 },
        { percentage: 35, amount: 350017.5 },
        { percentage: 25, amount: 250012.5 },
      ],
    })).not.toThrow();
  });

  test('tolerates 0.01 rounding difference in total', () => {
    expect(() => validateInvoiceFinancials({ ...validBase, total: 1000050.005 }))
      .not.toThrow();
  });
});

// src/lib/__tests__/matching.test.ts
import { scoreMatch, scoreAllCandidates } from '../matching/engine';

describe('scoreMatch', () => {
  const movement = {
    merchantName: 'Constructora Hernandez SA',
    transactionDate: '2024-01-10',
    amount: 2450000,
    currency: 'CRC',
  };

  const exactCandidate = {
    invoiceId: 'inv-001',
    invoiceNumber: 'FE-001-0001234',
    supplierName: 'Constructora Hernández S.A.',
    invoiceDate: '2024-01-10',
    total: 2450000,
    currency: 'CRC',
  };

  test('returns EXACT for perfect match', () => {
    const result = scoreMatch(movement, exactCandidate);
    expect(result.matchType).toBe('EXACT');
    expect(result.matchScore).toBeGreaterThanOrEqual(0.90);
  });

  test('returns PROBABLE for close match', () => {
    const result = scoreMatch(movement, {
      ...exactCandidate,
      invoiceDate: '2024-01-13',   // 3 days off
      total: 2470000,               // ~0.8% diff
    });
    expect(['PROBABLE', 'EXACT']).toContain(result.matchType);
    expect(result.matchScore).toBeGreaterThanOrEqual(0.70);
  });

  test('returns NO_MATCH for wrong currency', () => {
    const result = scoreMatch(movement, { ...exactCandidate, currency: 'USD' });
    expect(result.matchScore).toBeLessThan(0.70);
  });

  test('currency mismatch lowers score', () => {
    const withCurrency = scoreMatch(movement, exactCandidate);
    const withoutCurrency = scoreMatch(movement, { ...exactCandidate, currency: 'USD' });
    expect(withCurrency.matchScore).toBeGreaterThan(withoutCurrency.matchScore);
  });

  test('scoreBreakdown components sum correctly', () => {
    const result = scoreMatch(movement, exactCandidate);
    const { amountMatch, dateProximity, merchantName, currencyMatch } = result.scoreBreakdown;
    const expected = amountMatch * 0.40 + dateProximity * 0.30 + merchantName * 0.20 + currencyMatch * 0.10;
    expect(Math.abs(result.matchScore - expected)).toBeLessThan(0.0001);
  });

  test('scoreAllCandidates returns sorted results excluding NO_MATCH', () => {
    const candidates = [
      { ...exactCandidate, invoiceId: 'a', total: 999 },       // bad
      { ...exactCandidate, invoiceId: 'b' },                   // good
      { ...exactCandidate, invoiceId: 'c', total: 2455000 },   // probable
    ];
    const results = scoreAllCandidates(movement, candidates);
    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(results[0].matchScore).toBeGreaterThanOrEqual(results[results.length - 1].matchScore);
    expect(results.every(r => r.matchType !== 'NO_MATCH')).toBe(true);
  });
});
