// src/app/api/ocr/[id]/confirm/route.ts
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession } from '@/lib/auth';
import { ok, handleError } from '@/lib/api-response';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession();
    const body = await req.json();

    const extraction = await prisma.ocrExtraction.findFirst({
      where: { id: params.id, companyId: session.companyId },
    });
    if (!extraction) return handleError(new Error('Extracción no encontrada'));
    if (extraction.status === 'CONFIRMED') {
      return handleError(new Error('Esta extracción ya fue confirmada'));
    }

    // The confirmed invoice ID is passed from the frontend after creating the invoice
    const { invoiceId, correctedFields } = body;

    await prisma.ocrExtraction.update({
      where: { id: params.id },
      data: {
        status: 'CONFIRMED',
        confirmedInvoiceId: invoiceId,
        // Store which fields were corrected by the user
        extractedData: {
          ...(extraction.extractedData as any),
          correctedFields: correctedFields ?? [],
        },
      },
    });

    return ok({ extractionId: params.id, invoiceId, confirmed: true });
  } catch (error) {
    return handleError(error);
  }
}
