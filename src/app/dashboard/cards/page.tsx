// src/app/dashboard/cards/page.tsx
'use client';
import { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { PageShell, PageHeader, MatchBadge, StatusBadge, Spinner, EmptyState, Alert, Modal, fmt } from '@/components/ui';

export default function CardsPage() {
  const [batches, setBatches] = useState<any[]>([]);
  const [activeBatch, setActiveBatch] = useState<any>(null);
  const [movements, setMovements] = useState<any[]>([]);
  const [uploading, setUploading] = useState(false);
  const [loadingBatch, setLoadingBatch] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [confirmModal, setConfirmModal] = useState<any>(null);
  const [confirmForm, setConfirmForm] = useState({ vendorId: '', businessLineId: '', projectId: '', zoneId: '' });
  const [catalogs, setCatalogs] = useState<any>({});
  const [confirming, setConfirming] = useState(false);

  // Load catalogs for dimension assignment
  useState(() => {
    Promise.all([
      fetch('/api/catalogs/vendors').then(r => r.json()),
      fetch('/api/catalogs/projects').then(r => r.json()),
      fetch('/api/catalogs/lines').then(r => r.json()),
      fetch('/api/catalogs/zones').then(r => r.json()),
    ]).then(([v, p, l, z]) => {
      setCatalogs({
        vendors: v.data ?? [], projects: p.data ?? [],
        lines: l.data ?? [], zones: z.data ?? [],
      });
    });
  });

  const onDrop = useCallback(async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setUploading(true);
    setError('');
    setSuccess('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/cards', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? 'Error procesando archivo'); return; }

      const { batchId, totalRows, matchedRows } = data.data;
      setSuccess(`✓ ${totalRows} movimientos procesados. ${matchedRows} con coincidencias sugeridas.`);
      loadBatch(batchId);
    } catch {
      setError('Error al procesar el Excel. Verifique el formato.');
    } finally {
      setUploading(false);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop, accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': [], 'application/vnd.ms-excel': [] }, maxFiles: 1,
  });

  async function loadBatch(batchId: string) {
    setLoadingBatch(true);
    try {
      const res = await fetch(`/api/cards/batches/${batchId}`);
      const data = await res.json();
      if (res.ok) {
        setActiveBatch(data.data.batch);
        setMovements(data.data.movements);
      }
    } finally {
      setLoadingBatch(false);
    }
  }

  async function handleConfirm(matchId: string) {
    setConfirming(true);
    try {
      const res = await fetch(`/api/cards/matches/${matchId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'confirm', ...confirmForm }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? 'Error confirmando match'); return; }

      // Refresh movements
      if (activeBatch) loadBatch(activeBatch.id);
      setConfirmModal(null);
      setSuccess('✓ Match confirmado correctamente');
    } finally {
      setConfirming(false);
    }
  }

  async function handleReject(matchId: string) {
    await fetch(`/api/cards/matches/${matchId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'reject', rejectionReason: 'Rechazado manualmente' }),
    });
    if (activeBatch) loadBatch(activeBatch.id);
  }

  const confirmedCount = movements.filter(m => m.status === 'CONFIRMED').length;
  const totalCount = movements.length;
  const progressPct = totalCount > 0 ? Math.round(confirmedCount / totalCount * 100) : 0;

  return (
    <PageShell>
      <PageHeader
        title="Conciliación Tarjetas Corporativas"
        subtitle="Cargue el reporte de movimientos y concilie con facturas"
      />

      {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}
      {success && <div className="mb-4"><Alert type="success">{success}</Alert></div>}

      {/* Upload zone */}
      {!activeBatch && (
        <div className="card mb-6">
          <div className="text-xs font-bold text-slate-400 uppercase mb-3">Cargar reporte de tarjetas</div>
          {uploading ? (
            <Spinner text="Procesando movimientos y calculando coincidencias..." />
          ) : (
            <div
              {...getRootProps()}
              className={`border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition-all ${
                isDragActive ? 'border-blue-500 bg-blue-50' : 'border-slate-300 bg-slate-50 hover:border-emerald-400 hover:bg-emerald-50/40'
              }`}
            >
              <input {...getInputProps()} />
              <div className="text-5xl mb-4">📊</div>
              <div className="text-base font-semibold text-slate-700 mb-1">
                {isDragActive ? 'Suelte el archivo aquí' : 'Arrastre el Excel de movimientos'}
              </div>
              <div className="text-sm text-slate-400 mb-4">o haga clic para seleccionar</div>
              <div className="text-xs text-slate-300">Excel (.xlsx) con columnas: fecha, comercio, monto, moneda, tarjeta</div>
            </div>
          )}

          {/* Format hint */}
          <div className="mt-4 bg-slate-50 rounded-lg p-3">
            <div className="text-xs font-semibold text-slate-500 mb-2">Columnas reconocidas automáticamente:</div>
            <div className="flex flex-wrap gap-2">
              {['Fecha Transacción', 'Comercio / Descripción', 'Monto', 'Moneda', 'Tarjeta (últimos 4)', 'Titular', 'Referencia / Autorización'].map(c => (
                <span key={c} className="text-[10px] font-mono bg-white border border-slate-200 px-2 py-0.5 rounded text-slate-500">{c}</span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Active batch */}
      {activeBatch && (
        <>
          {/* Batch header */}
          <div className="card mb-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="font-semibold text-slate-800">{activeBatch.fileName}</div>
                <div className="text-sm text-slate-400 mt-0.5">
                  {activeBatch.totalRows} movimientos · Subido por {activeBatch.uploadedBy?.name}
                </div>
              </div>
              <div className="flex gap-2">
                <button className="btn btn-secondary btn-sm" onClick={() => { setActiveBatch(null); setMovements([]); }}>
                  ← Nuevo archivo
                </button>
                <button className="btn btn-secondary btn-sm">⬇ Exportar conciliación</button>
              </div>
            </div>

            {/* Progress */}
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <div className="flex justify-between text-xs text-slate-500 mb-1">
                  <span>Progreso de conciliación</span>
                  <span>{confirmedCount}/{totalCount} confirmados</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                    style={{ width: `${progressPct}%` }} />
                </div>
              </div>
              <div className="text-2xl font-bold text-slate-900 font-mono">{progressPct}%</div>
            </div>

            {/* Stats chips */}
            <div className="flex gap-3 mt-4">
              {[
                { label: 'Sin match', count: movements.filter(m => m.status === 'UNMATCHED').length, color: 'bg-slate-100 text-slate-600' },
                { label: 'Con sugerencia', count: movements.filter(m => m.status === 'MATCHED').length, color: 'bg-amber-50 text-amber-700' },
                { label: 'Confirmados', count: confirmedCount, color: 'bg-emerald-50 text-emerald-700' },
              ].map(s => (
                <div key={s.label} className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold ${s.color}`}>
                  <span className="text-base font-bold">{s.count}</span> {s.label}
                </div>
              ))}
            </div>
          </div>

          {/* Movements table */}
          {loadingBatch ? <Spinner /> : movements.length === 0 ? (
            <EmptyState icon="📋" title="Sin movimientos" subtitle="No se encontraron movimientos en este archivo" />
          ) : (
            <div className="space-y-3">
              {movements.map((mov: any) => (
                <div key={mov.id} className={`bg-white border rounded-xl overflow-hidden ${
                  mov.status === 'CONFIRMED' ? 'border-emerald-200' :
                  mov.status === 'MATCHED' ? 'border-amber-200' : 'border-slate-200'
                }`}>
                  {/* Movement header */}
                  <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100">
                    <div className="flex items-center gap-4">
                      <div>
                        <div className="font-semibold text-slate-800">{mov.merchantName}</div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          {mov.transactionDate?.substring(0, 10)} · {mov.cardLast4 ? `····${mov.cardLast4}` : 'Tarjeta'} {mov.cardholderName ? `· ${mov.cardholderName}` : ''}
                        </div>
                      </div>
                      <StatusBadge status={mov.status} />
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-bold text-slate-900">{fmt(Number(mov.amount), mov.currency)}</div>
                      <div className="text-xs text-slate-400">{mov.currency}</div>
                    </div>
                  </div>

                  {/* Matches */}
                  {mov.matches && mov.matches.length > 0 && (
                    <div className="divide-y divide-slate-50">
                      {mov.matches.map((match: any) => (
                        <div key={match.id} className={`flex items-center gap-4 px-5 py-3 ${
                          match.status === 'CONFIRMED' ? 'bg-emerald-50' :
                          match.status === 'REJECTED' ? 'bg-slate-50 opacity-60' : 'bg-amber-50/40'
                        }`}>
                          <div className="flex-shrink-0">
                            <MatchBadge type={match.matchType} score={Number(match.matchScore)} />
                          </div>

                          {/* Candidate invoice */}
                          <div className="flex-1">
                            <div className="text-sm font-medium text-slate-700">
                              {match.invoice?.supplier?.name ?? 'Sin factura local'} · {match.invoice?.invoiceNumber}
                            </div>
                            <div className="flex items-center gap-3 mt-0.5 text-xs text-slate-400">
                              <span>{match.invoice?.invoiceDate?.substring(0, 10)}</span>
                              <span className="font-mono font-semibold">{match.invoice ? fmt(Number(match.invoice.total), match.invoice.currency) : '—'}</span>
                            </div>

                            {/* Score breakdown */}
                            <div className="flex gap-3 mt-1.5">
                              {Object.entries(match.scoreBreakdown ?? {}).map(([key, val]: [string, any]) => {
                                const labels: Record<string, string> = {
                                  amountMatch: 'Monto', dateProximity: 'Fecha',
                                  merchantName: 'Comercio', currencyMatch: 'Moneda',
                                };
                                const pct = Math.round(Number(val) * 100);
                                return (
                                  <span key={key} className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                                    pct >= 85 ? 'bg-emerald-100 text-emerald-700' :
                                    pct >= 60 ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'
                                  }`}>
                                    {labels[key] ?? key}: {pct}%
                                  </span>
                                );
                              })}
                            </div>
                          </div>

                          {/* Actions */}
                          {match.status === 'CONFIRMED' ? (
                            <div className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
                              ✓ Confirmado
                              {match.project && <span className="ml-2 bg-emerald-100 px-2 py-0.5 rounded">{match.project.name}</span>}
                            </div>
                          ) : match.status === 'REJECTED' ? (
                            <span className="text-xs text-slate-400">Rechazado</span>
                          ) : (
                            <div className="flex gap-2 flex-shrink-0">
                              <button
                                className="btn btn-success btn-sm"
                                onClick={() => {
                                  setConfirmModal(match);
                                  setConfirmForm({ vendorId: '', businessLineId: '', projectId: '', zoneId: '' });
                                }}
                              >
                                ✓ Confirmar
                              </button>
                              <button className="btn btn-ghost btn-sm text-red-500" onClick={() => handleReject(match.id)}>
                                ✕ Rechazar
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* No matches */}
                  {(!mov.matches || mov.matches.length === 0) && mov.status === 'UNMATCHED' && (
                    <div className="px-5 py-3 text-sm text-slate-400 bg-slate-50 flex items-center justify-between">
                      <span>Sin coincidencias encontradas en facturas locales</span>
                      <button className="btn btn-secondary btn-sm">Asignar manualmente</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Confirm modal */}
      <Modal
        open={!!confirmModal}
        onClose={() => setConfirmModal(null)}
        title="Confirmar conciliación y asignar dimensiones"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setConfirmModal(null)}>Cancelar</button>
            <button className="btn btn-primary" onClick={() => handleConfirm(confirmModal?.id)} disabled={confirming}>
              {confirming ? '⏳ Confirmando...' : '✓ Confirmar match'}
            </button>
          </>
        }
      >
        {confirmModal && (
          <div className="space-y-4">
            <div className="bg-slate-50 rounded-xl p-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-xs text-slate-400 mb-0.5">Movimiento</div>
                  <div className="font-medium">{confirmModal.cardMovement?.merchantName ?? 'Movimiento'}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400 mb-0.5">Factura</div>
                  <div className="font-medium">{confirmModal.invoice?.invoiceNumber ?? '—'}</div>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <MatchBadge type={confirmModal.matchType} score={Number(confirmModal.matchScore)} />
                <span className="text-xs text-slate-400">Confianza del sistema</span>
              </div>
            </div>

            <div className="text-sm font-semibold text-slate-700">Asigne las dimensiones analíticas:</div>

            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Vendedor', key: 'vendorId', options: catalogs.vendors ?? [] },
                { label: 'Línea de Negocio', key: 'businessLineId', options: catalogs.lines ?? [] },
                { label: 'Proyecto', key: 'projectId', options: catalogs.projects ?? [] },
                { label: 'Zona', key: 'zoneId', options: catalogs.zones ?? [] },
              ].map(({ label, key, options }) => (
                <div key={key} className="form-group">
                  <label className="form-label">{label}</label>
                  <select
                    className="form-select"
                    value={(confirmForm as any)[key]}
                    onChange={e => setConfirmForm(f => ({ ...f, [key]: e.target.value }))}
                  >
                    <option value="">— Sin {label.toLowerCase()}</option>
                    {options.map((o: any) => <option key={o.id} value={o.id}>{o.name}</option>)}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </PageShell>
  );
}
