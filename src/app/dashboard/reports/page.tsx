// src/app/dashboard/reports/page.tsx
'use client';
import { useState, useEffect } from 'react';
import { PageShell, PageHeader, BarChart, KpiCard, Spinner } from '@/components/ui';

export default function ReportsPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [year, setYear] = useState(new Date().getFullYear());
  const [month, setMonth] = useState(new Date().getMonth() + 1);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/reports/dashboard?year=${year}&month=${month}`)
      .then(r => r.json())
      .then(d => { if (d.success) setData(d.data); })
      .finally(() => setLoading(false));
  }, [year, month]);

  const months = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];

  return (
    <PageShell>
      <PageHeader
        title="Reportes y Análisis"
        subtitle="Análisis multidimensional de gastos empresariales"
        actions={
          <div className="flex gap-2 items-center">
            <select className="form-select py-1.5 text-sm w-20"
              value={month} onChange={e => setMonth(Number(e.target.value))}>
              {months.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
            </select>
            <select className="form-select py-1.5 text-sm w-24"
              value={year} onChange={e => setYear(Number(e.target.value))}>
              {[2024, 2025, 2026].map(y => <option key={y}>{y}</option>)}
            </select>
            <button className="btn btn-secondary btn-sm">⬇ Excel</button>
          </div>
        }
      />

      {loading ? <Spinner text="Cargando reportes…" /> : !data ? null : (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-4 gap-4 mb-6">
            <KpiCard color="blue" icon="🧾"
              value={`₡${((data.summary?.totalAmount ?? 0) / 1_000_000).toFixed(1)}M`}
              label="Total gastado" />
            <KpiCard color="green" icon="✅"
              value={data.summary?.totalInvoices ?? 0}
              label="Facturas registradas" />
            <KpiCard color="yellow" icon="⏳"
              value={data.summary?.pendingApproval ?? 0}
              label="Pendientes aprobación" />
            <KpiCard color="purple" icon="📊"
              value={`${data.byProject?.length ?? 0}`}
              label="Proyectos con gasto" />
          </div>

          {/* Status breakdown */}
          <div className="card mb-5">
            <div className="text-xs font-bold text-slate-400 uppercase mb-4">Facturas por Estado</div>
            <div className="flex gap-4 flex-wrap">
              {(data.byStatus ?? []).map((s: any) => {
                const colors: Record<string, string> = {
                  DRAFT: 'bg-slate-100 text-slate-600',
                  PENDING_APPROVAL: 'bg-amber-50 text-amber-700',
                  APPROVED: 'bg-emerald-50 text-emerald-700',
                  REJECTED: 'bg-red-50 text-red-700',
                  POSTED: 'bg-purple-50 text-purple-700',
                };
                return (
                  <div key={s.status} className={`px-4 py-3 rounded-xl ${colors[s.status] ?? 'bg-slate-50 text-slate-600'}`}>
                    <div className="text-2xl font-bold">{s.count}</div>
                    <div className="text-xs font-semibold mt-0.5">{s.status.replace('_', ' ')}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Charts 2x2 */}
          <div className="grid grid-cols-2 gap-5 mb-5">
            <div className="card">
              <div className="text-xs font-bold text-slate-400 uppercase mb-4">📁 Gastos por Proyecto</div>
              {data.byProject?.length > 0
                ? <BarChart data={data.byProject.map((p: any) => ({ label: p.name, value: p.amount, pct: p.pct }))} color="#2563EB" />
                : <div className="text-sm text-slate-400 text-center py-8">Sin datos</div>}
            </div>
            <div className="card">
              <div className="text-xs font-bold text-slate-400 uppercase mb-4">🏢 Top Proveedores</div>
              {data.topSuppliers?.length > 0
                ? <BarChart data={data.topSuppliers.map((s: any) => ({ label: s.name, value: s.amount, pct: s.pct }))} color="#7C3AED" />
                : <div className="text-sm text-slate-400 text-center py-8">Sin datos</div>}
            </div>
            <div className="card">
              <div className="text-xs font-bold text-slate-400 uppercase mb-4">👤 Gastos por Vendedor</div>
              {data.byVendor?.length > 0 ? (
                <BarChart
                  data={data.byVendor.map((v: any, i: number, arr: any[]) => ({
                    label: v.name,
                    value: v.amount,
                    pct: Math.round(v.amount / Math.max(...arr.map((x: any) => x.amount), 1) * 100),
                  }))}
                  color="#059669"
                />
              ) : <div className="text-sm text-slate-400 text-center py-8">Sin datos</div>}
            </div>
            <div className="card">
              <div className="text-xs font-bold text-slate-400 uppercase mb-4">📍 Gastos por Zona</div>
              {data.byZone?.length > 0 ? (
                <BarChart
                  data={data.byZone.map((z: any, i: number, arr: any[]) => ({
                    label: z.name,
                    value: z.amount,
                    pct: Math.round(z.amount / Math.max(...arr.map((x: any) => x.amount), 1) * 100),
                  }))}
                  color="#D97706"
                />
              ) : <div className="text-sm text-slate-400 text-center py-8">Sin datos</div>}
            </div>
          </div>

          {/* Business lines */}
          {data.byBusinessLine?.length > 0 && (
            <div className="card">
              <div className="text-xs font-bold text-slate-400 uppercase mb-4">📌 Gastos por Línea de Negocio</div>
              <BarChart
                data={data.byBusinessLine.map((b: any, i: number, arr: any[]) => ({
                  label: b.name,
                  value: b.amount,
                  pct: Math.round(b.amount / Math.max(...arr.map((x: any) => x.amount), 1) * 100),
                }))}
                color="#0D9488"
              />
            </div>
          )}
        </>
      )}
    </PageShell>
  );
}
