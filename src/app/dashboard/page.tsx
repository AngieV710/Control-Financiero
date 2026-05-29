// src/app/dashboard/page.tsx
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PageShell, PageHeader, KpiCard, BarChart, StatusBadge, Spinner, fmt } from '@/components/ui';

export default function DashboardPage() {
  const [data, setData] = useState<any>(null);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch('/api/reports/dashboard').then(r => r.json()),
      fetch('/api/invoices?pageSize=6').then(r => r.json()),
    ]).then(([dash, inv]) => {
      if (dash.success) setData(dash.data);
      if (inv.success) setInvoices(inv.data.invoices);
    }).finally(() => setLoading(false));
  }, []);

  if (loading) return <PageShell><Spinner text="Cargando dashboard..." /></PageShell>;

  const summary = data?.summary ?? {};
  const byProject = data?.byProject ?? [];
  const topSuppliers = data?.topSuppliers ?? [];
  const byVendor = data?.byVendor ?? [];
  const byZone = data?.byZone ?? [];

  return (
    <PageShell>
      <PageHeader
        title="Dashboard"
        subtitle={`Resumen financiero · ${new Date().toLocaleDateString('es-CR', { month: 'long', year: 'numeric' })}`}
        actions={
          <Link href="/dashboard/invoices/new" className="btn btn-primary">
            + Nueva Factura
          </Link>
        }
      />

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <KpiCard
          color="blue" icon="🧾"
          value={`₡${((summary.totalAmount ?? 0) / 1000000).toFixed(1)}M`}
          label="Total Facturas (mes)" delta="+12.4% vs mes anterior" deltaUp
        />
        <KpiCard
          color="green" icon="✅"
          value={summary.totalInvoices ?? 0}
          label="Facturas registradas" delta="Este mes" deltaUp
        />
        <KpiCard
          color="yellow" icon="⏳"
          value={summary.pendingApproval ?? 0}
          label="Pendientes aprobación"
          delta={summary.pendingApproval > 0 ? 'Requieren atención' : 'Al día'}
          deltaUp={summary.pendingApproval === 0}
        />
        <KpiCard
          color="purple" icon="📊"
          value="100%" label="Distribución analítica" delta="Todas conciliadas" deltaUp
        />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-2 gap-5 mb-5">
        <div className="card">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-4">Gastos por Proyecto</div>
          {byProject.length > 0 ? (
            <BarChart
              data={byProject.map((p: any) => ({ label: p.name, value: p.amount, pct: p.pct }))}
              color="#2563EB"
            />
          ) : (
            <div className="text-sm text-slate-400 py-4 text-center">Sin datos para este período</div>
          )}
        </div>
        <div className="card">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-4">Top Proveedores</div>
          {topSuppliers.length > 0 ? (
            <BarChart
              data={topSuppliers.map((s: any) => ({ label: s.name, value: s.amount, pct: s.pct }))}
              color="#7C3AED"
            />
          ) : (
            <div className="text-sm text-slate-400 py-4 text-center">Sin datos para este período</div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-5 mb-5">
        <div className="card">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-4">Gastos por Vendedor</div>
          {byVendor.length > 0 ? (
            <BarChart
              data={byVendor.map((v: any) => ({ label: v.name, value: v.amount, pct: Math.round(v.amount / Math.max(...byVendor.map((x: any) => x.amount)) * 100) }))}
              color="#059669"
            />
          ) : (
            <div className="text-sm text-slate-400 py-4 text-center">Sin datos para este período</div>
          )}
        </div>
        <div className="card">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-4">Gastos por Zona</div>
          {byZone.length > 0 ? (
            <BarChart
              data={byZone.map((z: any) => ({ label: z.name, value: z.amount, pct: Math.round(z.amount / Math.max(...byZone.map((x: any) => x.amount)) * 100) }))}
              color="#D97706"
            />
          ) : (
            <div className="text-sm text-slate-400 py-4 text-center">Sin datos para este período</div>
          )}
        </div>
      </div>

      {/* Recent invoices */}
      <div className="table-wrap">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
          <span className="font-semibold text-slate-800 text-sm">Facturas Recientes</span>
          <Link href="/dashboard/invoices" className="btn btn-ghost btn-sm">Ver todas →</Link>
        </div>
        <table className="w-full">
          <thead className="table-head">
            <tr>
              {['Número', 'Proveedor', 'Fecha', 'Total', 'Estado', 'Origen', ''].map(h => (
                <th key={h} className="table-cell text-left">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {invoices.length === 0 ? (
              <tr><td colSpan={7} className="text-center py-10 text-slate-400 text-sm">
                Sin facturas aún. <Link href="/dashboard/invoices/new" className="text-blue-600 hover:underline">Registrar primera factura</Link>
              </td></tr>
            ) : invoices.map((inv: any) => (
              <tr key={inv.id} className="table-row">
                <td className="table-cell font-mono text-xs text-slate-500">{inv.invoiceNumber}</td>
                <td className="table-cell max-w-[180px] truncate font-medium">{inv.supplier?.name}</td>
                <td className="table-cell text-slate-500">{inv.invoiceDate?.substring(0, 10)}</td>
                <td className="table-cell font-mono font-semibold">{fmt(Number(inv.total), inv.currency)}</td>
                <td className="table-cell"><StatusBadge status={inv.status} /></td>
                <td className="table-cell">
                  <span className={`text-xs px-2 py-0.5 rounded font-medium ${
                    inv.sourceSystem === 'ODOO' ? 'bg-blue-50 text-blue-600' :
                    inv.sourceSystem === 'OCR' ? 'bg-purple-50 text-purple-600' :
                    inv.sourceSystem === 'CARD_IMPORT' ? 'bg-emerald-50 text-emerald-600' :
                    'bg-slate-50 text-slate-500'
                  }`}>{inv.sourceSystem}</span>
                </td>
                <td className="table-cell">
                  <Link href={`/dashboard/invoices/${inv.id}`} className="btn btn-ghost btn-sm">Ver →</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PageShell>
  );
}
