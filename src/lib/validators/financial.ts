// src/lib/validators/financial.ts
// THE only place where financial rules live.
// All API routes call these before persisting anything.

export interface DistributionInput {
  percentage: number;
  amount: number;
}

export interface InvoiceFinancialInput {
  subtotal: number;
  taxAmount: number;
  total: number;
  distributions: DistributionInput[];
}

export class FinancialValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FinancialValidationError';
  }
}

const TOLERANCE = 0.01;

export function validateInvoiceFinancials(data: InvoiceFinancialInput): void {
  const { subtotal, taxAmount, total, distributions } = data;

  // Rule 1: total = subtotal + taxes
  const expectedTotal = subtotal + taxAmount;
  if (Math.abs(total - expectedTotal) > TOLERANCE) {
    throw new FinancialValidationError(
      `Total ${total} no coincide con subtotal ${subtotal} + impuestos ${taxAmount} = ${expectedTotal}`
    );
  }

  // Rule 2: all amounts positive
  if (subtotal < 0 || taxAmount < 0 || total <= 0) {
    throw new FinancialValidationError(
      'Subtotal, impuestos y total deben ser valores positivos'
    );
  }

  // Rule 3: distributions exist
  if (!distributions || distributions.length === 0) {
    throw new FinancialValidationError(
      'La factura debe tener al menos una distribución analítica'
    );
  }

  // Rule 4: distribution percentages sum to 100%
  const sumPct = distributions.reduce((s, d) => s + Number(d.percentage), 0);
  if (Math.abs(sumPct - 100) > TOLERANCE) {
    throw new FinancialValidationError(
      `La distribución suma ${sumPct.toFixed(4)}%, debe ser exactamente 100%`
    );
  }

  // Rule 5: no negative distribution amounts or percentages
  for (const d of distributions) {
    if (Number(d.percentage) <= 0) {
      throw new FinancialValidationError(
        `Cada porcentaje de distribución debe ser mayor a 0`
      );
    }
    if (Number(d.amount) <= 0) {
      throw new FinancialValidationError(
        `Cada monto de distribución debe ser mayor a 0`
      );
    }
  }
}

/**
 * Recalculate distribution amounts from percentages and total.
 * Use this when total changes after distributions are set.
 */
export function recalcDistributionAmounts(
  distributions: DistributionInput[],
  total: number,
  exchangeRate: number = 1
): DistributionInput[] {
  return distributions.map((d) => ({
    ...d,
    amount: parseFloat(((d.percentage / 100) * total).toFixed(2)),
  }));
}
