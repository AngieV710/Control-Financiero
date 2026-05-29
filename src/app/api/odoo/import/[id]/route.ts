// src/app/api/odoo/import/[id]/route.ts
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession } from '@/lib/auth';
import { ok, handleError } from '@/lib/api-response';
import { odooClient } from '@/lib/odoo/client';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession();
    const odooId = parseInt(params.id);

    // Duplicate check
    const existing = await prisma.odooSyncLog.findUnique({
      where: {
        uq_odoo_invoice_per_company: {
          companyId: session.companyId,
          odooInvoiceId: odooId,
        },
      },
    });

    if (existing?.status === 'IMPORTED') {
      return handleError(
        Object.assign(new Error(`Esta factura de Odoo ya fue importada. ID local: ${existing.localInvoiceId}`), {
          code: 'P2002',
        })
      );
    }

    // Fetch from Odoo
    const odooInv = await odooClient.getById(odooId);
    if (!odooInv) return handleError(new Error('Factura no encontrada en Odoo'));

    // Find or create supplier
    let supplier = await prisma.supplier.findFirst({
      where: {
        companyId: session.companyId,
        OR: [
          odooInv.partnerRef ? { taxId: odooInv.partnerRef } : {},
          { name: { contains: odooInv.partnerName, mode: 'insensitive' as const } },
        ].filter((c) => Object.keys(c).length > 0),
      },
    });

    if (!supplier) {
      supplier = await prisma.supplier.create({
        data: {
          companyId: session.companyId,
          name: odooInv.partnerName,
          taxId: odooInv.partnerRef ?? undefined,
          code: `ODOO-${odooId}`,
        },
      });
    }

    // Create sync log + invoice (no distributions yet — user assigns those in UI)
    const result = await prisma.$transaction(async (tx) => {
      const syncLog = await tx.odooSyncLog.create({
        data: {
          companyId: session.companyId,
          syncType: 'IMPORT',
          odooInvoiceId: odooId,
          odooName: odooInv.name,
          payloadSnapshot: odooInv as any,
          status: 'PENDING', // becomes IMPORTED after invoice creation
          syncedById: session.userId,
        },
      });

      const admin = await tx.user.findFirst({
        where: { companyId: session.companyId, isActive: true },
        orderBy: { createdAt: 'asc' },
      });

      // Map Odoo currency
      const currencyMap: Record<string, string> = { CRC: 'CRC', USD: 'USD', EUR: 'EUR', MXN: 'MXN' };
      const currency = currencyMap[odooInv.currency] ?? 'CRC';

      const invoice = await tx.invoice.create({
        data: {
          companyId: session.companyId,
          invoiceNumber: odooInv.reference ?? odooInv.name,
          supplierId: supplier!.id,
          invoiceDate: new Date(odooInv.invoiceDate),
          dueDate: odooInv.dueDate ? new Date(odooInv.dueDate) : null,
          currency: currency as any,
          exchangeRate: 1,
          subtotal: odooInv.amountUntaxed,
          taxAmount: odooInv.amountTax,
          total: odooInv.amountTotal,
          status: 'DRAFT',
          sourceSystem: 'ODOO',
          externalRef: String(odooId),
          externalData: odooInv as any,
          comments: `Importada desde Odoo: ${odooInv.name}`,
          createdById: session.userId,
        },
      });

      await tx.invoiceAudit.create({
        data: {
          invoiceId: invoice.id,
          userId: session.userId,
          action: 'ODOO_IMPORTED',
          newData: { odooInvoiceId: odooId, odooName: odooInv.name },
        },
      });

      await tx.odooSyncLog.update({
        where: { id: syncLog.id },
        data: { status: 'IMPORTED', localInvoiceId: invoice.id },
      });

      return invoice;
    });

    return ok({
      invoiceId: result.id,
      message: `Factura ${odooInv.name} importada correctamente. Asigne las dimensiones analíticas.`,
      invoice: result,
    });
  } catch (error) {
    return handleError(error);
  }
}
