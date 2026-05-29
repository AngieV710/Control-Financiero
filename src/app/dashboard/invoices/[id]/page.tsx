// src/app/dashboard/invoices/[id]/page.tsx
'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  PageShell, StatusBadge, Tabs, Spinner, Alert, SectionTitle, fmt, Modal
} from '@/components/ui';
import { DistributionPanel, type DistributionRow } from '@/components/invoices/DistributionPanel';

export default function InvoiceDetailPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const [invoice, setInvoice] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('detail');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [rejectModal, setRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  async function load() {
    setLoading(true);
    try {
      const res = await fetch(`/api/invoices/${params.id}`);
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? 'Error cargando factura'); return; }
      setInvoice(data.data);
    } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [params.id]);

  async function doAction(action: string, extra?: Record<string, string>) {
    setActionLoading(true);
    setError(''); setSuccess('');
    try {
      const res = await fetch(`/api/invoices/${params.id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? 'Error'); return; }
      setSuccess('Estado actualizado correctamente');
      load();
    } finally { setActionLoading(false); }
  }

  if (loading) return <PageShell><Spinner /></PageShell>;
  if (!invoice) return <PageShell><Alert type="error">Factura no encontrada</Alert></PageShell>;

  const inv = invoice;
  const distRows: DistributionRow[] = inv.distributions?.map((d: any) => ({
    id: d.id,
    vendorId: d.vendorId ?? '',
    businessLineId: d.businessLineId ?? '',
    projectId: d.projectId ?? '',
    zoneId: d.zoneId ?? '',
    percentage: String(d.percentage),
    amount: String(d.amount),
    assignmentSource: d.assignmentSource,
    confidenceScore: d.confidenceScore,
  })) ?? [];

  const totalDist = distRows.reduce((s, d) => s + parseFloat(d.amount || '0'), 0);

  const auditColors: Record<string, string> = {
    CREATED: 'bg-blue-600', APPROVED: 'bg-emerald-600', REJECTED: 'bg-red-600',
    POSTED: 'bg-purple-600', UPDATED: 'bg-slate-500', STATUS_CHANGED: 'bg-amber-600',
    ODOO_IMPORTED: 'bg-cyan-600', OCR_CONFIRMED: 'bg-violet-600',
    CARD_MATCH_CONFIRMED: 'bg-teal-600',
  };

  return (
    <PageShell>
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <div className="flex items-center gap-2 text-sm text-slate-400 mb-1">
            <Link href="/dashboard/invoices" className="hover:text-blue-600 transition-colors">← Facturas</Link>
            <span>/</span>
            <span className="font-mono text-slate-600">{inv.invoiceNumber}</span>
          </div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-slate-900">{inv.invoiceNumber}</h1>
            <StatusBadge status={inv.status} />
            <span className={`text-xs px-2 py-0.5 rounded font-semibold ${
              inv.sourceSystem === 'ODOO' ? 'bg-blue-50 text-blue-600' :
              inv.sourceSystem === 'OCR' ? 'bg-purple-50 text-purple-600' :
              'bg-slate-50 text-slate-500'}`}>{inv.sourceSystem}</span>
          </div>
          <div className="text-sm text-slate-500 mt-1">{inv.supplier?.name}</div>
        </div>

        {/* Actions */}
        <div className="flex gap-2 flex-wrap justify-end">
          <button className="btn btn-secondary btn-sm">⬇ PDF</button>
          {inv.status === 'DRAFT' && (
            <button className="btn btn-primary btn-sm" onClick={() => doAction('submit')} disabled={actionLoading}>
              📤 Enviar a aprobación
            </button>
          )}
          {inv.status === 'PENDING_APPROVAL' && (
            <>
              <button className="btn btn-danger btn-sm" onClick={() => setRejectModal(true)} disabled={actionLoading}>✕ Rechazar</button>
              <button className="btn btn-success btn-sm" onClick={() => doAction('approve')} disabled={actionLoading}>
                {actionLoading ? '⏳' : '✓ Aprobar'}
              </button>
            </>
          )}
          {inv.status === 'APPROVED' && (
            <button className="btn btn-secondary btn-sm" onClick={() => doAction('post')} disabled={actionLoading}>
              📒 Contabilizar
            </button>
          )}
          {inv.status === 'REJECTED' && (
            <button className="btn btn-secondary btn-sm" onClick={() => doAction('revert')} disabled={actionLoading}>
              🔄 Volver a Borrador
            </button>
          )}
        </div>
      </div>

      {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}
      {success && <div className="mb-4"><Alert type="success">{success}</Alert></div>}

      {/* Tabs */}
      <div className="mb-5">
        <Tabs
          tabs={[
            { id: 'detail', label: '📋 Detalle' },
            { id: 'distributions', label: `📐 Distribución (${inv.distributions?.length ?? 0})` },
            { id: 'audit', label: `📒 Auditoría (${inv.auditLogs?.length ?? 0})` },
          ]}
          active={tab}
          onChange={setTab}
        />
      </div>

      {/* ── Detail tab ── */}
      {tab === 'detail' && (
        <div className="grid grid-cols-3 gap-5">
          <div className="col-span-2 space-y-5">
            <div className="card">
              <SectionTitle icon="🧾">Datos de la Factura</SectionTitle>
              <div className="grid grid-cols-2 gap-x-8 gap-y-3">
                {[
                  ['Proveedor', inv.supplier?.name],
                  ['Cédula Jurídica', inv.supplier?.taxId ?? '—'],
                  ['Número de Factura', inv.invoiceNumber],
                  ['Fecha de Factura', inv.invoiceDate?.substring(0, 10)],
                  ['Fecha Vencimiento', inv.dueDate?.substring(0, 10) ?? '—'],
                  ['Moneda', inv.currency],
                  ['Tipo de Cambio', Number(inv.exchangeRate).toFixed(4)],
                  ['Subtotal', fmt(Number(inv.subtotal), inv.currency)],
                  ['Impuestos', fmt(Number(inv.taxAmount), inv.currency)],
                  ['Total', fmt(Number(inv.total), inv.currency)],
                ].map(([k, v]) => (
                  <div key={k} className="flex flex-col">
                    <span className="text-xs text-slate-400 font-semibold uppercase tracking-wide">{k}</span>
                    <span className={`text-sm mt-0.5 ${k === 'Total' ? 'text-blue-600 font-bold text-lg font-mono' : 'text-slate-700 font-medium'}`}>{v}</span>
                  </div>
                ))}
              </div>
              {inv.comments && (
                <div className="mt-4 pt-4 border-t border-slate-100">
                  <span className="text-xs text-slate-400 font-semibold uppercase tracking-wide">Comentarios</span>
                  <p className="text-sm text-slate-600 mt-1">{inv.comments}</p>
                </div>
              )}
              {inv.rejectionReason && (
                <div className="mt-4 bg-red-50 border border-red-200 rounded-lg p-3">
                  <span className="text-xs font-bold text-red-600">MOTIVO DE RECHAZO</span>
                  <p className="text-sm text-red-700 mt-1">{inv.rejectionReason}</p>
                </div>
              )}
            </div>

            {/* Odoo snapshot */}
            {inv.sourceSystem === 'ODOO' && inv.externalData && (
              <div className="card bg-blue-50 border-blue-200">
                <SectionTitle icon="🔗">Datos originales de Odoo</SectionTitle>
                <div className="grid grid-cols-3 gap-3 text-sm">
                  {[
                    ['Referencia Odoo', inv.externalData.name],
                    ['ID Odoo', inv.externalRef],
                    ['Estado en Odoo', inv.externalData.state],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <div className="text-xs text-blue-500 font-semibold">{k}</div>
                      <div className="text-blue-800 font-mono text-xs mt-0.5">{v}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right column */}
          <div className="space-y-4">
            {/* Trazabilidad */}
            <div className="card">
              <SectionTitle icon="👤">Trazabilidad</SectionTitle>
              <div className="space-y-2 text-sm">
                {[
                  ['Creado por', inv.createdBy?.name, inv.createdAt?.substring(0, 10)],
                  inv.approvedBy ? ['Aprobado por', inv.approvedBy?.name, inv.approvedAt?.substring(0, 10)] : null,
                  inv.postedAt ? ['Contabilizado', '—', inv.postedAt?.substring(0, 10)] : null,
                ].filter(Boolean).map((row: any, i) => (
                  <div key={i} className="flex justify-between items-start py-1.5 border-b border-slate-50 last:border-0">
                    <div>
                      <div className="text-xs text-slate-400">{row[0]}</div>
                      <div className="font-medium text-slate-700">{row[1]}</div>
                    </div>
                    <div className="text-xs text-slate-400 mt-1">{row[2]}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* File */}
            {inv.fileUrl ? (
              <div className="card text-center">
                <div className="text-3xl mb-2">📄</div>
                <div className="text-sm font-medium text-slate-700">{inv.fileType?.toUpperCase()} adjunto</div>
                <button className="btn btn-secondary btn-sm mt-3 w-full justify-center">Ver archivo</button>
              </div>
            ) : (
              <div className="card text-center border-dashed">
                <div className="text-3xl mb-2 opacity-30">📎</div>
                <div className="text-xs text-slate-400">Sin archivo adjunto</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Distributions tab ── */}
      {tab === 'distributions' && (
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <SectionTitle icon="📐">Distribución Analítica</SectionTitle>
            <div className="text-right">
              <div className="text-xs text-slate-400">Total factura</div>
              <div className="font-mono font-bold text-blue-600">{fmt(Number(inv.total), inv.currency)}</div>
            </div>
          </div>

          <DistributionPanel
            distributions={distRows}
            total={Number(inv.total)}
            currency={inv.currency}
            onChange={() => {}}
            readOnly
          />

          {/* Summary table */}
          <div className="mt-5">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-xs text-slate-400 uppercase">
                  <th className="px-3 py-2 text-left">Vendedor</th>
                  <th className="px-3 py-2 text-left">Línea</th>
                  <th className="px-3 py-2 text-left">Proyecto</th>
                  <th className="px-3 py-2 text-left">Zona</th>
                  <th className="px-3 py-2 text-right">%</th>
                  <th className="px-3 py-2 text-right">Monto</th>
                  <th className="px-3 py-2 text-center">Origen</th>
                </tr>
              </thead>
              <tbody>
                {inv.distributions?.map((d: any, i: number) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="px-3 py-2.5">{d.vendor?.name ?? <span className="text-slate-300">—</span>}</td>
                    <td className="px-3 py-2.5">{d.businessLine?.name ?? <span className="text-slate-300">—</span>}</td>
                    <td className="px-3 py-2.5">
                      {d.project ? <span className="bg-blue-50 text-blue-700 text-xs px-2 py-0.5 rounded font-medium">{d.project.name}</span> : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-3 py-2.5">{d.zone?.name ?? <span className="text-slate-300">—</span>}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-blue-600">{Number(d.percentage).toFixed(2)}%</td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold">{fmt(Number(d.amount), inv.currency)}</td>
                    <td className="px-3 py-2.5 text-center">
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                        d.assignmentSource === 'OCR_SUGGESTED' ? 'bg-purple-100 text-purple-700' :
                        d.assignmentSource === 'RULE_BASED' ? 'bg-amber-100 text-amber-700' :
                        'bg-slate-100 text-slate-500'}`}>
                        {d.assignmentSource ?? 'MANUAL'}
                      </span>
                    </td>
                  </tr>
                ))}
                <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold">
                  <td colSpan={4} className="px-3 py-2 text-sm">TOTAL</td>
                  <td className="px-3 py-2 text-right font-mono text-emerald-600">100.00%</td>
                  <td className="px-3 py-2 text-right font-mono">{fmt(Number(inv.total), inv.currency)}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Audit tab ── */}
      {tab === 'audit' && (
        <div className="card">
          <SectionTitle icon="📒">Bitácora de Auditoría</SectionTitle>
          {inv.auditLogs?.length === 0 ? (
            <div className="text-center text-slate-400 py-8 text-sm">Sin registros de auditoría</div>
          ) : (
            <div className="divide-y divide-slate-50">
              {inv.auditLogs?.map((log: any, i: number) => (
                <div key={i} className="flex gap-3 py-3">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0 mt-0.5 ${auditColors[log.action] ?? 'bg-slate-400'}`}>
                    {log.user?.name?.[0] ?? '?'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-700">
                        {log.action.replace(/_/g, ' ')}
                      </span>
                      <span className="text-xs text-slate-400 flex-shrink-0">
                        {new Date(log.createdAt).toLocaleString('es-CR')}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      <span className="font-medium">{log.user?.name}</span>
                      {log.fieldName && <span className="ml-2 font-mono text-slate-400">{log.fieldName}: {log.oldValue} → {log.newValue}</span>}
                    </div>
                    {log.newData && (
                      <div className="mt-1 text-[10px] font-mono text-slate-400 bg-slate-50 rounded px-2 py-1 truncate">
                        {JSON.stringify(log.newData)}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Reject modal */}
      <Modal
        open={rejectModal}
        onClose={() => setRejectModal(false)}
        title="Rechazar factura"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setRejectModal(false)}>Cancelar</button>
            <button className="btn btn-danger" onClick={async () => {
              await doAction('reject', { reason: rejectReason });
              setRejectModal(false);
            }} disabled={!rejectReason.trim()}>
              Confirmar rechazo
            </button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label">Motivo del rechazo *</label>
          <textarea rows={3} className="form-input"
            placeholder="Explique el motivo del rechazo…"
            value={rejectReason} onChange={e => setRejectReason(e.target.value)} />
        </div>
      </Modal>
    </PageShell>
  );
}
