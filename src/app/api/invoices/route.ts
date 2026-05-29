// src/app/api/invoices/route.ts
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession } from '@/lib/auth';
import { ok, created, handleError } from '@/lib/api-response';
import { validateInvoiceFinancials, recalcDistributionAmounts } from '@/lib/validators/financial';
import { logAudit } from '@/lib/audit';

// ── GET /api/invoices ────────────────────────────────────────
export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const { searchParams } = new URL(req.url);

    const status = searchParams.get('status');
    const supplierId = searchParams.get('supplierId');
    const search = searchParams.get('search');
    const dateFrom = searchParams.get('dateFrom');
    const dateTo = searchParams.get('dateTo');
    const page = parseInt(searchParams.get('page') ?? '1');
    const pageSize = parseInt(searchParams.get('pageSize') ?? '25');

    const where: Record<string, unknown> = { companyId: session.companyId };
    if (status) where.status = status;
    if (supplierId) where.supplierId = supplierId;
    if (dateFrom || dateTo) {
      where.invoiceDate = {};
      if (dateFrom) (where.invoiceDate as any).gte = new Date(dateFrom);
      if (dateTo) (where.invoiceDate as any).lte = new Date(dateTo);
    }
    if (search) {
      where.OR = [
        { invoiceNumber: { contains: search, mode: 'insensitive' } },
        { supplier: { name: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [total, invoices] = await Promise.all([
      prisma.invoice.count({ where }),
      prisma.invoice.findMany({
        where,
        include: {
          supplier: { select: { id: true, name: true, taxId: true } },
          createdBy: { select: { id: true, name: true } },
          approvedBy: { select: { id: true, name: true } },
          distributions: {
            include: {
              vendor: { select: { id: true, name: true } },
              project: { select: { id: true, name: true, code: true } },
              businessLine: { select: { id: true, name: true } },
              zone: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return ok({ invoices, total, page, pageSize, totalPages: Math.ceil(total / pageSize) });
  } catch (error) {
    return handleError(error);
  }
}

// ── POST /api/invoices ───────────────────────────────────────
export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    const body = await req.json();

    const {
      invoiceNumber, supplierId, invoiceDate, dueDate,
      currency, exchangeRate, subtotal, taxAmount, total,
      comments, fileUrl, fileType, sourceSystem, externalRef, externalData,
      distributions,
    } = body;

    // Financial validation — single source of truth
    validateInvoiceFinancials({
      subtotal: Number(subtotal),
      taxAmount: Number(taxAmount),
      total: Number(total),
      distributions: distributions ?? [],
    });

    // Recalc amounts to ensure consistency
    const recalcedDists = recalcDistributionAmounts(
      distributions,
      Number(total),
      Number(exchangeRate) || 1
    );

    const invoice = await prisma.$transaction(async (tx) => {
      const inv = await tx.invoice.create({
        data: {
          companyId: session.companyId,
          invoiceNumber,
          supplierId,
          invoiceDate: new Date(invoiceDate),
          dueDate: dueDate ? new Date(dueDate) : null,
          currency: currency ?? 'CRC',
          exchangeRate: Number(exchangeRate) || 1,
          subtotal: Number(subtotal),
          taxAmount: Number(taxAmount),
          total: Number(total),
          comments,
          fileUrl,
          fileType,
          sourceSystem: sourceSystem ?? 'MANUAL',
          externalRef,
          externalData,
          status: 'DRAFT',
          createdById: session.userId,
        },
      });

      if (recalcedDists.length > 0) {
        await tx.invoiceDistribution.createMany({
          data: recalcedDists.map((d: any) => ({
            invoiceId: inv.id,
            vendorId: d.vendorId || null,
            businessLineId: d.businessLineId || null,
            projectId: d.projectId || null,
            zoneId: d.zoneId || null,
            percentage: Number(d.percentage),
            amount: Number(d.amount),
            amountUsd: Number(d.amount) / (Number(exchangeRate) || 1),
            assignmentSource: d.assignmentSource ?? 'MANUAL',
            confidenceScore: d.confidenceScore ?? null,
            notes: d.notes ?? null,
          })),
        });
      }

      await tx.invoiceAudit.create({
        data: {
          invoiceId: inv.id,
          userId: session.userId,
          action: 'CREATED',
          newData: { status: 'DRAFT', sourceSystem: sourceSystem ?? 'MANUAL' },
        },
      });

      return inv;
    });

    const fullInvoice = await prisma.invoice.findUnique({
      where: { id: invoice.id },
      include: {
        supplier: true,
        distributions: { include: { vendor: true, project: true, businessLine: true, zone: true } },
        createdBy: { select: { id: true, name: true } },
      },
    });

    return created(fullInvoice);
  } catch (error) {
    return handleError(error);
  }
}
