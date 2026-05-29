// src/app/api/ocr/route.ts
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession } from '@/lib/auth';
import { ok, created, handleError } from '@/lib/api-response';
import { processFile, suggestDimensions } from '@/lib/ocr/engine';

// POST /api/ocr — upload file and extract data
export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    const startMs = Date.now();

    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) return handleError(new Error('Archivo requerido'));

    const allowedTypes = ['application/pdf', 'application/xml', 'text/xml',
      'image/jpeg', 'image/jpg', 'image/png'];
    if (!allowedTypes.includes(file.type) && !file.name.endsWith('.xml')) {
      return handleError(new Error('Tipo de archivo no permitido. Use PDF, XML, JPG o PNG.'));
    }

    if (file.size > 10 * 1024 * 1024) {
      return handleError(new Error('El archivo no puede superar 10MB'));
    }

    // Determine file type
    const ext = file.name.split('.').pop()?.toLowerCase() ?? 'pdf';
    const fileType = ext === 'jpg' ? 'jpeg' : ext;

    // Create extraction record as PROCESSING
    const extraction = await prisma.ocrExtraction.create({
      data: {
        companyId: session.companyId,
        fileType,
        status: 'PROCESSING',
        ocrEngine: process.env.OCR_ENGINE ?? 'mock',
        createdById: session.userId,
      },
    });

    try {
      const buffer = Buffer.from(await file.arrayBuffer());
      const result = await processFile(fileType, buffer);

      // Suggest dimensions based on supplier history
      const supplierTaxId = result.supplierTaxId.value as string | null;
      const supplierName = result.supplierName.value as string | null;
      const suggestions = await suggestDimensions(
        session.companyId,
        supplierTaxId,
        supplierName
      );

      const updated = await prisma.ocrExtraction.update({
        where: { id: extraction.id },
        data: {
          status: 'COMPLETED',
          extractedData: result as any,
          suggestedDimensions: suggestions as any,
          processingMs: Date.now() - startMs,
          rawResponse: result.rawResponse as any,
        },
      });

      return created({
        extractionId: updated.id,
        status: 'COMPLETED',
        extractedData: result,
        suggestedDimensions: suggestions,
        processingMs: updated.processingMs,
      });
    } catch (ocrError) {
      await prisma.ocrExtraction.update({
        where: { id: extraction.id },
        data: { status: 'FAILED' },
      });
      throw ocrError;
    }
  } catch (error) {
    return handleError(error);
  }
}
