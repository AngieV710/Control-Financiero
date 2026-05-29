// src/app/api/cards/batches/[id]/route.ts
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession } from '@/lib/auth';
import { ok, handleError } from '@/lib/api-response';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession();

    const batch = await prisma.cardImportBatch.findFirst({
      where: { id: params.id, companyId: session.companyId },
      include: { uploadedBy: { select: { name: true } } },
    });
    if (!batch) return handleError(new Error('Batch no encontrado'));

    const movements = await prisma.cardMovement.findMany({
      where: { batchId: params.id },
      include: {
        matches: {
          include: {
            invoice: {
              include: { supplier: { select: { name: true } } },
            },
            vendor: { select: { id: true, name: true } },
            project: { select: { id: true, name: true, code: true } },
            businessLine: { select: { id: true, name: true } },
            zone: { select: { id: true, name: true } },
          },
          orderBy: { matchScore: 'desc' },
        },
      },
      orderBy: { transactionDate: 'desc' },
    });

    return ok({ batch, movements });
  } catch (error) {
    return handleError(error);
  }
}
