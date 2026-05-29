// src/app/api/invoices/[id]/route.ts
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession } from '@/lib/auth';
import { ok, handleError } from '@/lib/api-response';
import { validateInvoiceFinancials } from '@/lib/validators/financial';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession();
    const invoice = await prisma.invoice.findFirst({
      where: { id: params.id, companyId: session.companyId },
      include: {
        supplier: true,
        createdBy: { select: { id: true, name: true, email: true } },
        approvedBy: { select: { id: true, name: true, email: true } },
        distributions: {
          include: {
            vendor: { select: { id: true, name: true } },
            project: { select: { id: true, name: true, code: true } },
            businessLine: { select: { id: true, name: true } },
            zone: { select: { id: true, name: true } },
          },
        },
        auditLogs: {
          include: { user: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });
    if (!invoice) return handleError(new Error('Factura no encontrada'));
    return ok(invoice);
  } catch (e) { return handleError(e); }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession();
    const body = await req.json();

    const invoice = await prisma.invoice.findFirst({
      where: { id: params.id, companyId: session.companyId },
    });
    if (!invoice) return handleError(new Error('Factura no encontrada'));
    if (!['DRAFT', 'REJECTED'].includes(invoice.status)) {
      return handleError(new Error('Solo se pueden editar facturas en Borrador o Rechazadas'));
    }

    const { distributions, ...fields } = body;

    if (distributions) {
      validateInvoiceFinancials({
        subtotal: Number(fields.subtotal ?? invoice.subtotal),
        taxAmount: Number(fields.taxAmount ?? invoice.taxAmount),
        total: Number(fields.total ?? invoice.total),
        distributions,
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const inv = await tx.invoice.update({
        where: { id: params.id },
        data: {
          ...(fields.invoiceNumber && { invoiceNumber: fields.invoiceNumber }),
          ...(fields.supplierId && { supplierId: fields.supplierId }),
          ...(fields.invoiceDate && { invoiceDate: new Date(fields.invoiceDate) }),
          ...(fields.subtotal != null && { subtotal: Number(fields.subtotal) }),
          ...(fields.taxAmount != null && { taxAmount: Number(fields.taxAmount) }),
          ...(fields.total != null && { total: Number(fields.total) }),
          ...(fields.currency && { currency: fields.currency }),
          ...(fields.comments !== undefined && { comments: fields.comments }),
          updatedAt: new Date(),
        },
      });

      if (distributions) {
        await tx.invoiceDistribution.deleteMany({ where: { invoiceId: params.id } });
        await tx.invoiceDistribution.createMany({
          data: distributions.map((d: any) => ({
            invoiceId: params.id,
            vendorId: d.vendorId || null,
            businessLineId: d.businessLineId || null,
            projectId: d.projectId || null,
            zoneId: d.zoneId || null,
            percentage: Number(d.percentage),
            amount: Number(d.amount),
            amountUsd: Number(d.amount) / (Number(fields.exchangeRate) || 1),
            assignmentSource: d.assignmentSource ?? 'MANUAL',
            confidenceScore: d.confidenceScore ?? null,
          })),
        });
      }

      await tx.invoiceAudit.create({
        data: {
          invoiceId: params.id,
          userId: session.userId,
          action: 'UPDATED',
          newData: { updatedFields: Object.keys(fields) },
        },
      });
      return inv;
    });

    return ok(updated);
  } catch (e) { return handleError(e); }
}
