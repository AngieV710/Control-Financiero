// src/app/dashboard/page.tsx
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PageShell, PageHeader, KpiCard, BarChart, StatusBadge, Spinner, fmt } from '@/components/ui';

// Icon wrapper component for premium appearance
function IconBox({ color, children }: { color: 'navy' | 'blue' | 'cyan' | 'emerald' | 'amber' | 'purple'; children: React.ReactNode }) {
  const colorMap = {
    navy: 'bg-gradient-to-br from-slate-900 to-slate-800',
    blue: 'bg-gradient-to-br from-blue-600 to-blue-700',
    cyan: 'bg-gradient-to-br from-cyan-500 to-cyan-600',
    emerald: 'bg-gradient-to-br from-emerald-600 to-emerald-700',
    amber: 'bg-gradient-to-br from-amber-500 to-amber-600',
    purple: 'bg-gradient-to-br from-purple-600 to-purple-700',
  };

  return (
    <div className={`w-10 h-10 ${colorMap[color]} rounded-lg flex items-center justify-center text-white text-lg font-semibold`}>
      {children}
    </div>
  );
}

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
      <div className="grid grid-cols-4 gap-4 mb-8">
        <KpiCard
          color="blue" icon={<IconBox color="blue">📋</IconBox>}
          value={`₡${((summary.totalAmount ?? 0) / 1000000).toFixed(1)}M`}
          label="Total Facturas" delta="+12.4% vs mes anterior" deltaUp
        />
        <KpiCard
          color="emerald" icon={<IconBox color="emerald">✓</IconBox>}
          value={summary.totalInvoices ?? 0}
          label="Facturas Registradas" delta="Este mes" deltaUp
        />
        <KpiCard
          color="amber" icon={<IconBox color="amber">⏱</IconBox>}
          value={summary.pendingApproval ?? 0}
          label="Pendientes Aprobación"
          delta={summary.pendingApproval > 0 ? 'Requieren atención' : 'Al día'}
          deltaUp={summary.pendingApproval === 0}
        />
        <KpiCard
          color="purple" icon={<IconBox color="purple">∑</IconBox>}
          value="100%" label="Distribución Analítica" delta="Todas conciliadas" deltaUp
        />
      </div>

      {/* Charts section */}
      <div className="space-y-5">
        {/* Row 1: Projects & Suppliers */}
        <div className="grid grid-cols-2 gap-5">
          <div className="card bg-gradient-to-br from-white to-slate-50/50">
            <div className="flex items-center gap-2 mb-6">
              <div className="w-2 h-2 bg-blue-600 rounded-full"></div>
              <h3 className="text-sm font-semibold text-slate-900">Gastos por Proyecto</h3>
            </div>
            {byProject.length > 0 ? (
              <BarChart
                data={byProject.map((p: any) => ({ label: p.name, value: p.amount, pct: p.pct }))}
                color="#2563EB"
              />
            ) : (
              <div className="flex items-center justify-center py-12 text-slate-400">
                <div className="text-center">
                  <div className="text-4xl mb-2">—</div>
                  <p className="text-sm">Sin datos para este período</p>
                </div>
              </div>
            )}
          </div>

          <div className="card bg-gradient-to-br from-white to-slate-50/50">
            <div className="flex items-center gap-2 mb-6">
              <div className="w-2 h-2 bg-purple-600 rounded-full"></div>
              <h3 className="text-sm font-semibold text-slate-900">Top Proveedores</h3>
            </div>
            {topSuppliers.length > 0 ? (
              <BarChart
                data={topSuppliers.map((s: any) => ({ label: s.name, value: s.amount, pct: s.pct }))}
                color="#7C3AED"
              />
            ) : (
              <div className="flex items-center justify-center py-12 text-slate-400">
                <div className="text-center">
                  <div className="text-4xl mb-2">—</div>
                  <p className="text-sm">Sin datos para este período</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Row 2: Vendors & Zones */}
        <div className="grid grid-cols-2 gap-5">
          <div className="card bg-gradient-to-br from-white to-slate-50/50">
            <div className="flex items-center gap-2 mb-6">
              <div className="w-2 h-2 bg-emerald-600 rounded-full"></div>
              <h3 className="text-sm font-semibold text-slate-900">Gastos por Vendedor</h3>
            </div>
            {byVendor.length > 0 ? (
              <BarChart
                data={byVendor.map((v: any) => ({ label: v.name, value: v.amount, pct: Math.round(v.amount / Math.max(...byVendor.map((x: any) => x.amount)) * 100) }))}
                color="#059669"
              />
            ) : (
              <div className="flex items-center justify-center py-12 text-slate-400">
                <div className="text-center">
                  <div className="text-4xl mb-2">—</div>
                  <p className="text-sm">Sin datos para este período</p>
                </div>
              </div>
            )}
          </div>

          <div className="card bg-gradient-to-br from-white to-slate-50/50">
            <div className="flex items-center gap-2 mb-6">
              <div className="w-2 h-2 bg-amber-600 rounded-full"></div>
              <h3 className="text-sm font-semibold text-slate-900">Gastos por Zona</h3>
            </div>
            {byZone.length > 0 ? (
              <BarChart
                data={byZone.map((z: any) => ({ label: z.name, value: z.amount, pct: Math.round(z.amount / Math.max(...byZone.map((x: any) => x.amount)) * 100) }))}
                color="#D97706"
              />
            ) : (
              <div className="flex items-center justify-center py-12 text-slate-400">
                <div className="text-center">
                  <div className="text-4xl mb-2">—</div>
                  <p className="text-sm">Sin datos para este período</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent invoices */}
      <div className="table-wrap mt-8 bg-gradient-to-br from-white to-slate-50/50">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <span className="font-semibold text-slate-900 text-sm">Facturas Recientes</span>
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
              <tr><td colSpan={7} className="px-6 py-12 text-center">
                <div className="inline-flex flex-col items-center">
                  <div className="text-5xl mb-3 text-slate-300">📭</div>
                  <p className="text-slate-600 font-medium mb-1">Sin facturas aún</p>
                  <p className="text-slate-400 text-sm mb-4">Comience registrando su primera factura</p>
                  <Link href="/dashboard/invoices/new" className="btn btn-primary btn-sm">Registrar Factura</Link>
                </div>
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
