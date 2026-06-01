// src/components/invoices/DistributionPanel.tsx
'use client';
import { useEffect, useState } from 'react';
import { ConfidenceChip } from '@/components/ui';

export interface DistributionRow {
  id?: string;
  vendorId: string;
  businessLineId: string;
  projectId: string;
  zoneId: string;
  percentage: string;
  amount: string;
  assignmentSource?: string;
  confidenceScore?: number | null;
}

interface Catalog { id: string; name: string; code?: string; }

interface Props {
  distributions: DistributionRow[];
  total: number;
  currency?: string;
  exchangeRate?: number;
  onChange: (rows: DistributionRow[]) => void;
  suggestedDimensions?: Record<string, { value: string; confidence: number; rule: string }>;
  readOnly?: boolean;
}

export function DistributionPanel({
  distributions, total, currency = 'CRC', onChange, suggestedDimensions, readOnly,
}: Props) {
  const [vendors, setVendors] = useState<Catalog[]>([]);
  const [projects, setProjects] = useState<Catalog[]>([]);
  const [lines, setLines] = useState<Catalog[]>([]);
  const [zones, setZones] = useState<Catalog[]>([]);

  useEffect(() => {
    Promise.all([
      fetch('/api/catalogs/vendors').then(r => r.json()),
      fetch('/api/catalogs/projects').then(r => r.json()),
      fetch('/api/catalogs/lines').then(r => r.json()),
      fetch('/api/catalogs/zones').then(r => r.json()),
    ]).then(([v, p, l, z]) => {
      if (v.success) setVendors(v.data);
      if (p.success) setProjects(p.data);
      if (l.success) setLines(l.data);
      if (z.success) setZones(z.data);
    });
  }, []);

  const totalPct = distributions.reduce((s, d) => s + (parseFloat(d.percentage) || 0), 0);
  const pctOk = Math.abs(totalPct - 100) < 0.01;
  const isOver = totalPct > 100.01;

  function update(index: number, field: keyof DistributionRow, value: string) {
    const next = distributions.map((d, i) => {
      if (i !== index) return d;
      const updated = { ...d, [field]: value, assignmentSource: 'MANUAL' };
      if (field === 'percentage' && total > 0) {
        updated.amount = ((parseFloat(value) || 0) / 100 * total).toFixed(2);
      }
      if (field === 'amount' && total > 0) {
        updated.percentage = (((parseFloat(value) || 0) / total) * 100).toFixed(4);
      }
      return updated;
    });
    onChange(next);
  }

  function add() {
    const remaining = Math.max(0, 100 - totalPct);
    const newRow: DistributionRow = {
      vendorId: suggestedDimensions?.vendorId?.value ?? '',
      businessLineId: suggestedDimensions?.businessLineId?.value ?? '',
      projectId: suggestedDimensions?.projectId?.value ?? '',
      zoneId: suggestedDimensions?.zoneId?.value ?? '',
      percentage: remaining.toFixed(2),
      amount: (remaining / 100 * total).toFixed(2),
      assignmentSource: suggestedDimensions ? 'OCR_SUGGESTED' : 'MANUAL',
      confidenceScore: null,
    };
    onChange([...distributions, newRow]);
  }

  function remove(index: number) {
    if (distributions.length <= 1) return;
    onChange(distributions.filter((_, i) => i !== index));
  }

  const sym = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '₡';

  return (
    <div className="space-y-3">
      {/* Suggestions banner */}
      {suggestedDimensions && Object.keys(suggestedDimensions).length > 0 && (
        <div className="bg-purple-50 border border-purple-200 rounded-lg px-4 py-2.5 text-sm text-purple-800 flex items-center gap-2">
          <span>🤖</span>
          <span>Dimensiones sugeridas basadas en historial del proveedor. Verifique antes de guardar.</span>
        </div>
      )}

      {/* Rows */}
      <div className="space-y-2">
        {distributions.map((d, i) => (
          <div key={i} className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
            {/* Row header */}
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Línea {i + 1}</span>
              <div className="flex items-center gap-2">
                {d.confidenceScore != null && (
                  <ConfidenceChip score={d.confidenceScore} />
                )}
                {d.assignmentSource && d.assignmentSource !== 'MANUAL' && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 font-semibold">
                    {d.assignmentSource === 'OCR_SUGGESTED' ? 'OCR' :
                     d.assignmentSource === 'RULE_BASED' ? 'Regla' : 'Auto'}
                  </span>
                )}
                {!readOnly && (
                  <button onClick={() => remove(i)} disabled={distributions.length === 1}
                    className="text-slate-400 hover:text-red-500 disabled:opacity-30 text-sm transition-colors">✕</button>
                )}
              </div>
            </div>

            {/* Selects grid */}
            <div className="grid grid-cols-4 gap-2">
              <div>
                <label className="text-[10px] font-semibold text-slate-400 uppercase mb-1 block">Vendedor</label>
                <select
                  className="form-select text-xs py-1.5"
                  value={d.vendorId}
                  onChange={e => update(i, 'vendorId', e.target.value)}
                  disabled={readOnly}
                >
                  <option value="">— Sin vendedor</option>
                  {vendors.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-semibold text-slate-400 uppercase mb-1 block">Línea Negocio</label>
                <select
                  className="form-select text-xs py-1.5"
                  value={d.businessLineId}
                  onChange={e => update(i, 'businessLineId', e.target.value)}
                  disabled={readOnly}
                >
                  <option value="">— Sin línea</option>
                  {lines.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-semibold text-slate-400 uppercase mb-1 block">Proyecto</label>
                <select
                  className="form-select text-xs py-1.5"
                  value={d.projectId}
                  onChange={e => update(i, 'projectId', e.target.value)}
                  disabled={readOnly}
                >
                  <option value="">— Sin proyecto</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-semibold text-slate-400 uppercase mb-1 block">Zona</label>
                <select
                  className="form-select text-xs py-1.5"
                  value={d.zoneId}
                  onChange={e => update(i, 'zoneId', e.target.value)}
                  disabled={readOnly}
                >
                  <option value="">— Sin zona</option>
                  {zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
                </select>
              </div>
            </div>

            {/* Amount inputs */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-semibold text-slate-400 uppercase mb-1 block">Porcentaje</label>
                <div className="relative">
                  <input
                    type="number" min="0" max="100" step="0.01"
                    className={`form-input font-mono text-sm py-1.5 pr-7 ${parseFloat(d.percentage) <= 0 ? 'error' : ''}`}
                    value={d.percentage}
                    onChange={e => update(i, 'percentage', e.target.value)}
                    disabled={readOnly}
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm">%</span>
                </div>
              </div>
              <div>
                <label className="text-[10px] font-semibold text-slate-400 uppercase mb-1 block">Monto</label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm">{sym}</span>
                  <input
                    type="number" min="0" step="0.01"
                    className="form-input font-mono text-sm py-1.5 pl-6"
                    value={d.amount}
                    onChange={e => update(i, 'amount', e.target.value)}
                    disabled={readOnly}
                  />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add button */}
      {!readOnly && (
        <button onClick={add} className="btn btn-secondary btn-sm w-full justify-center">
          + Agregar línea de distribución
        </button>
      )}

      {/* Summary bar */}
      <div className={`rounded-xl p-3 flex items-center gap-4 ${
        pctOk ? 'bg-slate-900' : isOver ? 'bg-red-900' : 'bg-slate-900'
      }`}>
        <div>
          <div className="text-[10px] text-white/60 uppercase font-bold mb-0.5">Total distribuido</div>
          <div className="text-2xl font-bold font-mono text-white">{totalPct.toFixed(2)}%</div>
        </div>
        <div className="flex-1">
          <div className="h-2 bg-white/10 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                pctOk ? 'bg-emerald-400' : isOver ? 'bg-red-400' : 'bg-amber-400'
              }`}
              style={{ width: `${Math.min(totalPct, 100)}%` }}
            />
          </div>
        </div>
        <div className="text-right">
          {pctOk ? (
            <span className="text-emerald-400 font-semibold text-sm">✓ Distribución válida</span>
          ) : isOver ? (
            <span className="text-red-400 font-semibold text-sm">⚠ Excede 100%</span>
          ) : (
            <span className="text-amber-400 font-semibold text-sm">
              Faltan {(100 - totalPct).toFixed(2)}%
            </span>
          )}
          <div className="text-white/30 text-xs mt-0.5">{distributions.length} línea{distributions.length !== 1 ? 's' : ''}</div>
        </div>
      </div>
    </div>
  );
}
