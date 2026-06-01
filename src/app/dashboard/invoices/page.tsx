// src/app/dashboard/invoices/page.tsx
'use client';
import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PageShell, PageHeader, StatusBadge, Spinner, EmptyState, Alert, fmt } from '@/components/ui';
import { Search, FileText, Send, BookOpen, Loader2, Plus, Download } from 'lucide-react';
const STATUSES = [
  { value: '', label: 'Todas' },
  { value: 'DRAFT', label: 'Borrador' },
  { value: 'PENDING_APPROVAL', label: 'Pendientes' },
  { value: 'APPROVED', label: 'Aprobadas' },
  { value: 'REJECTED', label: 'Rechazadas' },
  { value: 'POSTED', label: 'Contabilizadas' },
];

export default function InvoicesPage() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState('');

  const PAGE_SIZE = 20;

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (search) params.set('search', search);
      if (statusFilter) params.set('status', statusFilter);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);

      const res = await fetch(`/api/invoices?${params}`);
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? 'Error cargando facturas'); return; }
      setInvoices(data.data.invoices);
      setTotal(data.data.total);
    } catch {
      setError('Error de conexión.');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, dateFrom, dateTo]);

  useEffect(() => { fetchInvoices(); }, [fetchInvoices]);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => { setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [search]);

  async function changeStatus(invoiceId: string, action: string, reason?: string) {
    setActionLoading(invoiceId);
    setError('');
    setActionSuccess('');
    try {
      const res = await fetch(`/api/invoices/${invoiceId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reason }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? 'Error cambiando estado'); return; }
      setActionSuccess(`Estado actualizado correctamente`);
      fetchInvoices();
    } finally {
      setActionLoading(null);
    }
  }

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <PageShell>
      <PageHeader
        title="Facturas"
        subtitle={`${total} facturas registradas`}
        actions={
          <div className="flex gap-2">
            <button className="btn btn-secondary btn-sm">
  <Download className="h-4 w-4" />
  Exportar Excel
</button>

<Link href="/dashboard/invoices/new" className="btn btn-primary">
  <Plus className="h-4 w-4" />
  Nueva Factura
</Link>  </div>
        }
      />

      {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}
      {actionSuccess && <div className="mb-4"><Alert type="success">{actionSuccess}</Alert></div>}

      {/* Filters */}
      <div className="card mb-5">
        <div className="flex flex-wrap items-end gap-3">
          {/* Search */}
          <div className="form-group flex-1 min-w-52">
            <label className="form-label">Buscar</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                className="form-input pl-8"
                placeholder="Número, proveedor…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
          </div>

          {/* Date range */}
          <div className="form-group">
            <label className="form-label">Desde</label>
            <input type="date" className="form-input" value={dateFrom}
              onChange={e => { setDateFrom(e.target.value); setPage(1); }} />
          </div>
          <div className="form-group">
            <label className="form-label">Hasta</label>
            <input type="date" className="form-input" value={dateTo}
              onChange={e => { setDateTo(e.target.value); setPage(1); }} />
          </div>

          {/* Clear */}
          {(search || dateFrom || dateTo || statusFilter) && (
            <button className="btn btn-ghost btn-sm" onClick={() => {
              setSearch(''); setDateFrom(''); setDateTo(''); setStatusFilter(''); setPage(1);
            }}>
              ✕ Limpiar
            </button>
          )}
        </div>

        {/* Status tabs */}
        <div className="flex gap-1.5 mt-3 flex-wrap">
          {STATUSES.map(s => (
            <button
              key={s.value}
              onClick={() => { setStatusFilter(s.value); setPage(1); }}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-all border ${
                statusFilter === s.value
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-slate-500 border-slate-200 hover:border-slate-300'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="table-wrap">
        {loading ? (
          <Spinner />
        ) : invoices.length === 0 ? (
          <EmptyState
            icon=""
            title="No hay facturas"
            subtitle={search ? 'Sin resultados para esta búsqueda' : 'Registre la primera factura para comenzar'}
            action={<Link href="/dashboard/invoices/new" className="btn btn-primary">+ Nueva Factura</Link>}
          />
        ) : (
          <>
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  {['Número', 'Proveedor', 'Fecha', 'Proyecto', 'Vendedor', 'Total', 'Origen', 'Estado', 'Acciones'].map(h => (
                    <th key={h} className="table-cell font-semibold text-xs text-slate-400 uppercase tracking-wide">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv: any) => {
                  const primaryDist = inv.distributions?.[0];
                  return (
                    <tr key={inv.id} className="table-row cursor-pointer"
                      onClick={() => router.push(`/dashboard/invoices/${inv.id}`)}>
                      <td className="table-cell">
                        <span className="font-mono text-xs text-slate-500 bg-slate-50 border border-slate-200 px-1.5 py-0.5 rounded">
                          {inv.invoiceNumber}
                        </span>
                      </td>
                      <td className="table-cell max-w-[160px]">
                        <div className="truncate font-medium text-sm">{inv.supplier?.name}</div>
                        <div className="text-xs text-slate-400 font-mono">{inv.supplier?.taxId}</div>
                      </td>
                      <td className="table-cell text-slate-500 text-sm whitespace-nowrap">
                        {inv.invoiceDate?.substring(0, 10)}
                      </td>
                      <td className="table-cell text-sm">
                        {primaryDist?.project?.name
                          ? <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded font-medium">{primaryDist.project.name}</span>
                          : <span className="text-slate-300">—</span>}
                        {inv.distributions?.length > 1 && (
                          <span className="text-xs text-slate-400 ml-1">+{inv.distributions.length - 1}</span>
                        )}
                      </td>
                      <td className="table-cell text-sm text-slate-600">
                        {primaryDist?.vendor?.name ?? <span className="text-slate-300">—</span>}
                      </td>
                      <td className="table-cell">
                        <span className="font-mono font-semibold text-sm">{fmt(Number(inv.total), inv.currency)}</span>
                        <div className="text-xs text-slate-400">{inv.currency}</div>
                      </td>
                      <td className="table-cell">
                        <span className={`text-xs px-2 py-0.5 rounded font-semibold ${
                          inv.sourceSystem === 'ODOO' ? 'bg-blue-50 text-blue-600' :
                          inv.sourceSystem === 'OCR' ? 'bg-purple-50 text-purple-600' :
                          inv.sourceSystem === 'CARD_IMPORT' ? 'bg-emerald-50 text-emerald-600' :
                          'bg-slate-50 text-slate-500'
                        }`}>{inv.sourceSystem}</span>
                      </td>
                      <td className="table-cell"><StatusBadge status={inv.status} /></td>
                      <td className="table-cell" onClick={e => e.stopPropagation()}>
                        <div className="flex gap-1 flex-wrap">
                          <Link href={`/dashboard/invoices/${inv.id}`} className="btn btn-ghost btn-sm">Ver</Link>
                          {inv.status === 'DRAFT' && (
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => changeStatus(inv.id, 'submit')}
                              disabled={actionLoading === inv.id}
                            >
                              {actionLoading === inv.id ? (
  <Loader2 className="h-3.5 w-3.5 animate-spin" />
) : (
  <Send className="h-3.5 w-3.5" />
)}
Enviar
                            </button>
                          )}
                          {inv.status === 'PENDING_APPROVAL' && (
                            <>
                              <button
                                className="btn btn-success btn-sm"
                                onClick={() => changeStatus(inv.id, 'approve')}
                                disabled={actionLoading === inv.id}
                              >
                                {actionLoading === inv.id ? '⏳' : '✓'} Aprobar
                              </button>
                              <button
                                className="btn btn-danger btn-sm"
                                onClick={() => changeStatus(inv.id, 'reject', 'Rechazado desde lista')}
                                disabled={actionLoading === inv.id}
                              >
                                ✕
                              </button>
                            </>
                          )}
                          {inv.status === 'APPROVED' && (
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => changeStatus(inv.id, 'post')}
                              disabled={actionLoading === inv.id}
                            >
                              <BookOpen className="h-3.5 w-3.5" />
Contabilizar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-5 py-3 border-t border-slate-100">
                <span className="text-sm text-slate-500">
                  {((page - 1) * PAGE_SIZE) + 1}–{Math.min(page * PAGE_SIZE, total)} de {total} facturas
                </span>
                <div className="flex gap-1">
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page === 1}
                  >
                    ← Anterior
                  </button>
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    const p = Math.max(1, Math.min(page - 2, totalPages - 4)) + i;
                    return (
                      <button
                        key={p}
                        onClick={() => setPage(p)}
                        className={`w-8 h-8 rounded text-sm font-medium transition-all ${
                          p === page ? 'bg-blue-600 text-white' : 'text-slate-500 hover:bg-slate-100'
                        }`}
                      >
                        {p}
                      </button>
                    );
                  })}
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                  >
                    Siguiente →
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </PageShell>
  );
}
