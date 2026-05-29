// src/lib/audit.ts
// Call this from every service that mutates invoices.
// Never put audit logic inside components or API routes directly.

import { prisma } from './prisma';

export type AuditAction =
  | 'CREATED'
  | 'UPDATED'
  | 'STATUS_CHANGED'
  | 'APPROVED'
  | 'REJECTED'
  | 'POSTED'
  | 'DELETED'
  | 'OCR_EXTRACTED'
  | 'OCR_CONFIRMED'
  | 'OCR_CORRECTED'
  | 'ODOO_IMPORTED'
  | 'CARD_MATCHED'
  | 'CARD_MATCH_CONFIRMED'
  | 'CARD_MATCH_REJECTED'
  | 'DISTRIBUTION_UPDATED';

interface AuditParams {
  invoiceId: string;
  userId: string;
  action: AuditAction;
  fieldName?: string;
  oldValue?: string;
  newValue?: string;
  oldData?: Record<string, unknown>;
  newData?: Record<string, unknown>;
  ipAddress?: string;
}

export async function logAudit(params: AuditParams): Promise<void> {
  await prisma.invoiceAudit.create({
    data: {
      invoiceId: params.invoiceId,
      userId: params.userId,
      action: params.action,
      fieldName: params.fieldName,
      oldValue: params.oldValue,
      newValue: params.newValue,
      oldData: params.oldData as any,
      newData: params.newData as any,
      ipAddress: params.ipAddress,
    },
  });
}
