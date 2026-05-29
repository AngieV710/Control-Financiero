// src/app/api/cards/matches/[id]/route.ts
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession } from '@/lib/auth';
import { ok, handleError } from '@/lib/api-response';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession();
    const body = await req.json();
    const { action, vendorId, businessLineId, projectId, zoneId, rejectionReason } = body;

    const match = await prisma.reconciliationMatch.findUnique({
      where: { id: params.id },
      include: { cardMovement: true },
    });

    if (!match) return handleError(new Error('Match no encontrado'));

    if (match.status === 'CONFIRMED') {
      return handleError(new Error('Este match ya fue confirmado'));
    }

    if (action === 'confirm') {
      // Validate no other confirmed match for this movement
      const alreadyConfirmed = await prisma.reconciliationMatch.findFirst({
        where: {
          cardMovementId: match.cardMovementId,
          status: 'CONFIRMED',
          id: { not: params.id },
        },
      });
      if (alreadyConfirmed) {
        return handleError(new Error('Este movimiento ya tiene un match confirmado'));
      }

      const updated = await prisma.$transaction(async (tx) => {
        const m = await tx.reconciliationMatch.update({
          where: { id: params.id },
          data: {
            status: 'CONFIRMED',
            confirmedById: session.userId,
            confirmedAt: new Date(),
            vendorId: vendorId ?? null,
            businessLineId: businessLineId ?? null,
            projectId: projectId ?? null,
            zoneId: zoneId ?? null,
          },
        });

        await tx.cardMovement.update({
          where: { id: match.cardMovementId },
          data: { status: 'CONFIRMED' },
        });

        // Update batch counter
        const batchId = match.cardMovement.batchId;
        const confirmedCount = await tx.reconciliationMatch.count({
          where: { cardMovement: { batchId }, status: 'CONFIRMED' },
        });
        await tx.cardImportBatch.update({
          where: { id: batchId },
          data: { confirmedRows: confirmedCount },
        });

        if (match.invoiceId) {
          await tx.invoiceAudit.create({
            data: {
              invoiceId: match.invoiceId,
              userId: session.userId,
              action: 'CARD_MATCH_CONFIRMED',
              newData: { matchId: params.id, cardMovementId: match.cardMovementId },
            },
          });
        }

        return m;
      });

      return ok({ match: updated, confirmed: true });
    }

    if (action === 'reject') {
      const updated = await prisma.reconciliationMatch.update({
        where: { id: params.id },
        data: { status: 'REJECTED', rejectionReason },
      });

      if (match.invoiceId) {
        await prisma.invoiceAudit.create({
          data: {
            invoiceId: match.invoiceId,
            userId: session.userId,
            action: 'CARD_MATCH_REJECTED',
            newData: { matchId: params.id, reason: rejectionReason },
          },
        });
      }

      return ok({ match: updated, rejected: true });
    }

    return handleError(new Error(`Acción inválida: ${action}`));
  } catch (error) {
    return handleError(error);
  }
}
