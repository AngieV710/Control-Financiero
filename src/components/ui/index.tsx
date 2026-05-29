// src/components/ui/index.tsx
'use client';
import { ReactNode, useState } from 'react';

// ── Page shell ───────────────────────────────────────────────
export function PageHeader({
  title, subtitle, actions,
}: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex items-start justify-between mb-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function PageShell({ children }: { children: ReactNode }) {
  return <div className="p-6 max-w-screen-xl mx-auto">{children}</div>;
}

// ── KPI Card ─────────────────────────────────────────────────
const kpiColors = {
  blue:   { bar: 'bg-blue-600',   icon: 'bg-blue-50',   delta: 'text-blue-600' },
  green:  { bar: 'bg-emerald-500', icon: 'bg-emerald-50', delta: 'text-emerald-600' },
  yellow: { bar: 'bg-amber-500',  icon: 'bg-amber-50',  delta: 'text-amber-600' },
  purple: { bar: 'bg-purple-600', icon: 'bg-purple-50', delta: 'text-purple-600' },
  red:    { bar: 'bg-red-500',    icon: 'bg-red-50',    delta: 'text-red-600' },
} as const;

export function KpiCard({
  color = 'blue', icon, value, label, delta, deltaUp,
}: {
  color?: keyof typeof kpiColors;
  icon: string; value: string | number; label: string;
  delta?: string; deltaUp?: boolean;
}) {
  const c = kpiColors[color];
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 relative overflow-hidden">
      <div className={`absolute top-0 left-0 right-0 h-0.5 ${c.bar}`} />
      <div className={`w-9 h-9 ${c.icon} rounded-lg flex items-center justify-center text-lg mb-3`}>{icon}</div>
      <div className="text-2xl font-bold text-slate-900 tracking-tight">{value}</div>
      <div className="text-sm text-slate-500 mt-0.5">{label}</div>
      {delta && (
        <div className={`text-xs font-medium mt-2 ${deltaUp ? 'text-emerald-600' : 'text-red-500'}`}>
          {deltaUp ? '▲' : '▼'} {delta}
        </div>
      )}
    </div>
  );
}

// ── Status badge ─────────────────────────────────────────────
const statusMap: Record<string, { cls: string; label: string }> = {
  DRAFT:            { cls: 'badge-draft',    label: 'Borrador' },
  PENDING_APPROVAL: { cls: 'badge-pending',  label: 'Pendiente' },
  APPROVED:         { cls: 'badge-approved', label: 'Aprobada' },
  REJECTED:         { cls: 'badge-rejected', label: 'Rechazada' },
  POSTED:           { cls: 'badge-posted',   label: 'Contabilizada' },
  UNMATCHED:        { cls: 'badge-draft',    label: 'Sin match' },
  MATCHED:          { cls: 'badge-pending',  label: 'Con sugerencia' },
  CONFIRMED:        { cls: 'badge-approved', label: 'Confirmado' },
  EXCLUDED:         { cls: 'badge-rejected', label: 'Excluido' },
};

export function StatusBadge({ status }: { status: string }) {
  const s = statusMap[status] ?? { cls: 'badge-draft', label: status };
  return <span className={`badge ${s.cls}`}>{s.label}</span>;
}

// ── Confidence indicator ─────────────────────────────────────
export function ConfidenceChip({ score }: { score: number }) {
  const pct = Math.round(score * 100);
  const cls = pct >= 85 ? 'confidence-high' : pct >= 65 ? 'confidence-mid' : 'confidence-low';
  return (
    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${cls}`}>
      {pct}%
    </span>
  );
}

// ── Match type badge ─────────────────────────────────────────
export function MatchBadge({ type, score }: { type: string; score: number }) {
  const pct = Math.round(score * 100);
  const cls = type === 'EXACT' ? 'score-exact' : type === 'PROBABLE' ? 'score-probable' : 'score-doubtful';
  const label = type === 'EXACT' ? 'Exacto' : type === 'PROBABLE' ? 'Probable' : 'Dudoso';
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold ${cls}`}>
      {label} {pct}%
    </span>
  );
}

// ── Loading spinner ──────────────────────────────────────────
export function Spinner({ text = 'Cargando...' }: { text?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-slate-400 text-sm">
      <span className="animate-spin text-lg">⏳</span> {text}
    </div>
  );
}

// ── Empty state ──────────────────────────────────────────────
export function EmptyState({ icon, title, subtitle, action }: {
  icon?: string; title: string; subtitle?: string; action?: ReactNode
}) {
  return (
    <div className="text-center py-16">
      {icon && <div className="text-4xl mb-3">{icon}</div>}
      <div className="font-semibold text-slate-700 text-base">{title}</div>
      {subtitle && <div className="text-slate-400 text-sm mt-1">{subtitle}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ── Alert banner ─────────────────────────────────────────────
export function Alert({ type = 'info', children }: { type?: 'info' | 'success' | 'warning' | 'error'; children: ReactNode }) {
  const styles = {
    info:    'bg-blue-50 border-blue-200 text-blue-800',
    success: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    warning: 'bg-amber-50 border-amber-200 text-amber-800',
    error:   'bg-red-50 border-red-200 text-red-800',
  };
  return (
    <div className={`border rounded-lg px-4 py-3 text-sm ${styles[type]}`}>{children}</div>
  );
}

// ── Modal ────────────────────────────────────────────────────
export function Modal({ open, onClose, title, children, footer }: {
  open: boolean; onClose: () => void; title: string;
  children: ReactNode; footer?: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h2 className="font-bold text-slate-900 text-base">{title}</h2>
          <button onClick={onClose} className="btn btn-ghost btn-sm">✕</button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
        {footer && <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 rounded-b-2xl flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

// ── Bar chart ────────────────────────────────────────────────
export function BarChart({ data, color = '#2563EB' }: {
  data: { label: string; value: number; pct: number }[];
  color?: string;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      {data.map((item, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="text-xs text-slate-500 w-28 text-right truncate" title={item.label}>{item.label}</div>
          <div className="flex-1 h-5 bg-slate-100 rounded overflow-hidden">
            <div
              className="h-full rounded flex items-center pl-2 text-[11px] font-semibold text-white transition-all duration-700"
              style={{ width: `${Math.max(item.pct, 2)}%`, background: color }}
            >
              {item.pct > 12 ? `${item.pct}%` : ''}
            </div>
          </div>
          <div className="text-xs font-mono text-slate-700 w-24 text-right">
            {item.value >= 1000000
              ? `₡${(item.value / 1000000).toFixed(1)}M`
              : `₡${item.value.toLocaleString('es-CR')}`}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Tabs ─────────────────────────────────────────────────────
export function Tabs({ tabs, active, onChange }: {
  tabs: { id: string; label: string }[];
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="flex gap-1 bg-slate-100 rounded-lg p-1 w-fit">
      {tabs.map(t => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
            active === t.id
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

// ── Section title ────────────────────────────────────────────
export function SectionTitle({ icon, children }: { icon?: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 text-sm font-bold text-slate-700 mb-4 pb-2 border-b border-slate-100">
      {icon && <span>{icon}</span>}
      {children}
    </div>
  );
}

// ── Currency formatter ───────────────────────────────────────
export function fmt(amount: number, currency = 'CRC'): string {
  if (currency === 'USD') return `$${amount.toLocaleString('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (currency === 'EUR') return `€${amount.toLocaleString('es-CR', { minimumFractionDigits: 2 })}`;
  return `₡${amount.toLocaleString('es-CR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}
