// src/app/api/reports/dashboard/route.ts
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession } from '@/lib/auth';
import { ok, handleError } from '@/lib/api-response';

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const { searchParams } = new URL(req.url);

    const year = parseInt(searchParams.get('year') ?? String(new Date().getFullYear()));
    const month = parseInt(searchParams.get('month') ?? String(new Date().getMonth() + 1));

    const startOfMonth = new Date(year, month - 1, 1);
    const endOfMonth = new Date(year, month, 0, 23, 59, 59);

    const cid = session.companyId;

    const [
      totalInvoices, pendingApproval, totalAmountResult, byStatus,
      byProject, byVendor, byZone, byBusinessLine, topSuppliers,
    ] = await Promise.all([
      // Count all invoices this month
      prisma.invoice.count({
        where: { companyId: cid, invoiceDate: { gte: startOfMonth, lte: endOfMonth } },
      }),

      // Pending approval
      prisma.invoice.count({ where: { companyId: cid, status: 'PENDING_APPROVAL' } }),

      // Total amount this month (approved + posted)
      prisma.invoice.aggregate({
        where: {
          companyId: cid,
          status: { in: ['APPROVED', 'POSTED'] },
          invoiceDate: { gte: startOfMonth, lte: endOfMonth },
          currency: 'CRC',
        },
        _sum: { total: true },
      }),

      // By status
      prisma.invoice.groupBy({
        by: ['status'],
        where: { companyId: cid },
        _count: true,
      }),

      // By project (via distributions)
      prisma.invoiceDistribution.groupBy({
        by: ['projectId'],
        where: {
          invoice: { companyId: cid, invoiceDate: { gte: startOfMonth, lte: endOfMonth } },
          projectId: { not: null },
        },
        _sum: { amount: true },
        orderBy: { _sum: { amount: 'desc' } },
        take: 8,
      }),

      // By vendor
      prisma.invoiceDistribution.groupBy({
        by: ['vendorId'],
        where: {
          invoice: { companyId: cid, invoiceDate: { gte: startOfMonth, lte: endOfMonth } },
          vendorId: { not: null },
        },
        _sum: { amount: true },
        orderBy: { _sum: { amount: 'desc' } },
        take: 5,
      }),

      // By zone
      prisma.invoiceDistribution.groupBy({
        by: ['zoneId'],
        where: {
          invoice: { companyId: cid, invoiceDate: { gte: startOfMonth, lte: endOfMonth } },
          zoneId: { not: null },
        },
        _sum: { amount: true },
        orderBy: { _sum: { amount: 'desc' } },
        take: 5,
      }),

      // By business line
      prisma.invoiceDistribution.groupBy({
        by: ['businessLineId'],
        where: {
          invoice: { companyId: cid, invoiceDate: { gte: startOfMonth, lte: endOfMonth } },
          businessLineId: { not: null },
        },
        _sum: { amount: true },
        orderBy: { _sum: { amount: 'desc' } },
      }),

      // Top suppliers
      prisma.invoice.groupBy({
        by: ['supplierId'],
        where: {
          companyId: cid,
          invoiceDate: { gte: startOfMonth, lte: endOfMonth },
          currency: 'CRC',
        },
        _sum: { total: true },
        _count: true,
        orderBy: { _sum: { total: 'desc' } },
        take: 5,
      }),
    ]);

    // Resolve IDs to names
    const [projects, vendors, zones, businessLines, suppliers] = await Promise.all([
      prisma.project.findMany({ where: { id: { in: byProject.map((r) => r.projectId!).filter(Boolean) } } }),
      prisma.vendor.findMany({ where: { id: { in: byVendor.map((r) => r.vendorId!).filter(Boolean) } } }),
      prisma.zone.findMany({ where: { id: { in: byZone.map((r) => r.zoneId!).filter(Boolean) } } }),
      prisma.businessLine.findMany({ where: { id: { in: byBusinessLine.map((r) => r.businessLineId!).filter(Boolean) } } }),
      prisma.supplier.findMany({ where: { id: { in: topSuppliers.map((r) => r.supplierId) } } }),
    ]);

    const maxProject = Math.max(...byProject.map((r) => Number(r._sum.amount) || 0), 1);
    const maxVendor = Math.max(...byVendor.map((r) => Number(r._sum.amount) || 0), 1);
    const maxSupplier = Math.max(...topSuppliers.map((r) => Number(r._sum.total) || 0), 1);

    return ok({
      summary: {
        totalInvoices,
        pendingApproval,
        totalAmount: Number(totalAmountResult._sum.total) || 0,
        period: { year, month },
      },
      byStatus: byStatus.map((s) => ({ status: s.status, count: s._count })),
      byProject: byProject.map((r) => ({
        projectId: r.projectId,
        name: projects.find((p) => p.id === r.projectId)?.name ?? 'Sin proyecto',
        amount: Number(r._sum.amount) || 0,
        pct: Math.round(((Number(r._sum.amount) || 0) / maxProject) * 100),
      })),
      byVendor: byVendor.map((r) => ({
        vendorId: r.vendorId,
        name: vendors.find((v) => v.id === r.vendorId)?.name ?? 'Sin vendedor',
        amount: Number(r._sum.amount) || 0,
        pct: Math.round(((Number(r._sum.amount) || 0) / maxVendor) * 100),
      })),
      byZone: byZone.map((r) => ({
        zoneId: r.zoneId,
        name: zones.find((z) => z.id === r.zoneId)?.name ?? 'Sin zona',
        amount: Number(r._sum.amount) || 0,
      })),
      byBusinessLine: byBusinessLine.map((r) => ({
        businessLineId: r.businessLineId,
        name: businessLines.find((b) => b.id === r.businessLineId)?.name ?? 'Sin línea',
        amount: Number(r._sum.amount) || 0,
      })),
      topSuppliers: topSuppliers.map((r) => ({
        supplierId: r.supplierId,
        name: suppliers.find((s) => s.id === r.supplierId)?.name ?? 'Desconocido',
        amount: Number(r._sum.total) || 0,
        count: r._count,
        pct: Math.round(((Number(r._sum.total) || 0) / maxSupplier) * 100),
      })),
    });
  } catch (error) {
    return handleError(error);
  }
}
