// src/app/api/cards/route.ts
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession } from '@/lib/auth';
import { ok, created, handleError } from '@/lib/api-response';
import { parseCardExcel, scoreAllCandidates } from '@/lib/matching/engine';

// POST /api/cards — upload Excel
export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) return handleError(new Error('Archivo Excel requerido'));
    if (file.size > 20 * 1024 * 1024) return handleError(new Error('El archivo no puede superar 20MB'));

    const buffer = Buffer.from(await file.arrayBuffer());

    let rows;
    try {
      rows = parseCardExcel(buffer);
    } catch (e) {
      return handleError(new Error('No se pudo leer el Excel. Verifique el formato.'));
    }

    if (rows.length === 0) {
      return handleError(new Error('No se encontraron movimientos en el archivo'));
    }

    // Get invoices for matching (last 60 days window)
    const sixtyDaysAgo = new Date();
    sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);

    const invoices = await prisma.invoice.findMany({
      where: {
        companyId: session.companyId,
        status: { in: ['APPROVED', 'POSTED', 'PENDING_APPROVAL', 'DRAFT'] },
        invoiceDate: { gte: sixtyDaysAgo },
      },
      include: { supplier: { select: { name: true } } },
    });

    const candidates = invoices.map((inv) => ({
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      supplierName: inv.supplier.name,
      invoiceDate: inv.invoiceDate.toISOString().substring(0, 10),
      total: Number(inv.total),
      currency: inv.currency,
    }));

    // Create batch + movements in transaction
    const batch = await prisma.$transaction(async (tx) => {
      const b = await tx.cardImportBatch.create({
        data: {
          companyId: session.companyId,
          fileName: file.name,
          totalRows: rows.length,
          status: 'PROCESSING',
          uploadedById: session.userId,
        },
      });

      let matchedCount = 0;

      for (const row of rows) {
        const movement = await tx.cardMovement.create({
          data: {
            batchId: b.id,
            merchantName: row.merchantName,
            transactionDate: new Date(row.transactionDate),
            postingDate: row.postingDate ? new Date(row.postingDate) : null,
            amount: row.amount,
            currency: row.currency || 'CRC',
            cardLast4: row.cardLast4,
            cardholderName: row.cardholderName,
            reference: row.reference,
            rawRow: row.rawRow as any,
            status: 'UNMATCHED',
          },
        });

        // Run matching
        const matches = scoreAllCandidates(
          {
            merchantName: row.merchantName,
            transactionDate: row.transactionDate,
            amount: row.amount,
            currency: row.currency || 'CRC',
          },
          candidates
        );

        if (matches.length > 0) {
          matchedCount++;

          // Create suggested matches (top 3)
          const topMatches = matches.slice(0, 3);
          for (const match of topMatches) {
            await tx.reconciliationMatch.create({
              data: {
                cardMovementId: movement.id,
                invoiceId: match.invoiceId,
                matchScore: match.matchScore,
                scoreBreakdown: match.scoreBreakdown as any,
                matchType: match.matchType,
                status: 'SUGGESTED',
              },
            });
          }

          await tx.cardMovement.update({
            where: { id: movement.id },
            data: { status: 'MATCHED' },
          });
        }
      }

      await tx.cardImportBatch.update({
        where: { id: b.id },
        data: { status: 'COMPLETED', matchedRows: matchedCount },
      });

      return { ...b, matchedRows: matchedCount, totalRows: rows.length };
    });

    return created({
      batchId: batch.id,
      totalRows: batch.totalRows,
      matchedRows: batch.matchedRows,
      unmatchedRows: (batch.totalRows ?? 0) - batch.matchedRows,
      message: `${rows.length} movimientos procesados. ${batch.matchedRows} con coincidencias sugeridas.`,
    });
  } catch (error) {
    return handleError(error);
  }
}

// GET /api/cards — list batches
export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();

    const batches = await prisma.cardImportBatch.findMany({
      where: { companyId: session.companyId },
      include: {
        uploadedBy: { select: { name: true } },
        _count: { select: { movements: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    return ok(batches);
  } catch (error) {
    return handleError(error);
  }
}
