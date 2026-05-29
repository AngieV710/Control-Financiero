// src/app/api/invoices/[id]/audit/route.ts
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession } from '@/lib/auth';
import { ok, handleError } from '@/lib/api-response';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession();

    const invoice = await prisma.invoice.findFirst({
      where: { id: params.id, companyId: session.companyId },
    });
    if (!invoice) return handleError(new Error('Factura no encontrada'));

    const logs = await prisma.invoiceAudit.findMany({
      where: { invoiceId: params.id },
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    });

    return ok(logs);
  } catch (error) {
    return handleError(error);
  }
}
