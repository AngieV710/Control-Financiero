// src/app/api/odoo/invoices/route.ts
import { NextRequest } from 'next/server';
import { requireSession } from '@/lib/auth';
import { ok, handleError } from '@/lib/api-response';
import { odooClient } from '@/lib/odoo/client';
import { prisma } from '@/lib/prisma';

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const { searchParams } = new URL(req.url);

    // journalId defaults to 11 (NVT Construcción — compras.construccion@novatec.co.cr)
    // Pass journalId=0 to disable filter and see all journals
    const rawJournalId = searchParams.get('journalId');
    const journalId = rawJournalId === '0'
      ? undefined
      : rawJournalId ? Number(rawJournalId) : 11;

    const params = {
      dateFrom:  searchParams.get('dateFrom')  ?? undefined,
      dateTo:    searchParams.get('dateTo')    ?? undefined,
      partner:   searchParams.get('partner')   ?? undefined,
      amountMin: searchParams.get('amountMin') ? Number(searchParams.get('amountMin')) : undefined,
      amountMax: searchParams.get('amountMax') ? Number(searchParams.get('amountMax')) : undefined,
      state:     searchParams.get('state')     ?? undefined,
      reference: searchParams.get('reference') ?? undefined,
      journalId,
      limit:  searchParams.get('limit')  ? Number(searchParams.get('limit'))  : 20,
      offset: searchParams.get('offset') ? Number(searchParams.get('offset')) : 0,
    };

    const invoices = await odooClient.search(params);

    // Mark which ones are already imported
    const odooIds = invoices.map((i) => i.id);
    const alreadyImported = await prisma.odooSyncLog.findMany({
      where: {
        companyId: session.companyId,
        odooInvoiceId: { in: odooIds },
        status: 'IMPORTED',
      },
      select: { odooInvoiceId: true, localInvoiceId: true },
    });

    const importedMap = new Map(alreadyImported.map((l) => [l.odooInvoiceId, l.localInvoiceId]));

    return ok(
      invoices.map((inv) => ({
        ...inv,
        alreadyImported: importedMap.has(inv.id),
        localInvoiceId: importedMap.get(inv.id) ?? null,
      }))
    );
  } catch (error) {
    return handleError(error);
  }
}
