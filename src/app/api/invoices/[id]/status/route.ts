// src/app/api/invoices/[id]/status/route.ts
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession } from '@/lib/auth';
import { ok, handleError } from '@/lib/api-response';
import { logAudit } from '@/lib/audit';


// Valid state transitions
const TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['PENDING_APPROVAL'],
  PENDING_APPROVAL: ['APPROVED', 'REJECTED', 'DRAFT'],
  APPROVED: ['POSTED', 'PENDING_APPROVAL'],
  REJECTED: ['DRAFT'],
  POSTED: [], // terminal state
};

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession();
    const { action, reason } = await req.json();

    const invoice = await prisma.invoice.findFirst({
      where: { id: params.id, companyId: session.companyId },
    });

    if (!invoice) return handleError(Object.assign(new Error('Factura no encontrada'), { status: 404 }));

    const actionToStatus: Record<string, string> = {
      submit: 'PENDING_APPROVAL',
      approve: 'APPROVED',
      reject: 'REJECTED',
      post: 'POSTED',
      revert: 'DRAFT',
    };

    const newStatus = actionToStatus[action];
    if (!newStatus) {
      return handleError(new Error(`Acción inválida: ${action}`));
    }

    const allowedTransitions = TRANSITIONS[invoice.status];
    if (!allowedTransitions.includes(newStatus)) {
      return handleError(
        new Error(`No se puede cambiar de ${invoice.status} a ${newStatus}`)
      );
    }

    const updateData: Record<string, unknown> = {
      status: newStatus,
      updatedAt: new Date(),
    };

    if (newStatus === 'APPROVED') {
      updateData.approvedById = session.userId;
      updateData.approvedAt = new Date();
    }
    if (newStatus === 'POSTED') {
      updateData.postedAt = new Date();
    }
    if (newStatus === 'REJECTED' && reason) {
      updateData.rejectionReason = reason;
    }

    const auditAction: Record<string, any> = {
      submit: 'STATUS_CHANGED',
      approve: 'APPROVED',
      reject: 'REJECTED',
      post: 'POSTED',
      revert: 'STATUS_CHANGED',
    };

    const updated = await prisma.$transaction(async (tx) => {
      const inv = await tx.invoice.update({
        where: { id: params.id },
        data: updateData,
      });

      await tx.invoiceAudit.create({
        data: {
          invoiceId: params.id,
          userId: session.userId,
          action: auditAction[action],
          fieldName: 'status',
          oldValue: invoice.status,
          newValue: newStatus,
          newData: reason ? { reason } : undefined,
        },
      });

      return inv;
    });

    return ok(updated);
  } catch (error) {
    return handleError(error);
  }
}
