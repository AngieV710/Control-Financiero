// src/app/dashboard/catalogs/[type]/page.tsx
'use client';
import { useState, useEffect } from 'react';
import { PageShell, PageHeader, Spinner, EmptyState, Alert, Modal } from '@/components/ui';

const CONFIG: Record<string, { title: string; icon: string; fields: { key: string; label: string; required?: boolean }[] }> = {
  suppliers: {
    title: 'Proveedores', icon: '🏢',
    fields: [
      { key: 'code', label: 'Código' },
      { key: 'name', label: 'Nombre', required: true },
      { key: 'taxId', label: 'Cédula Jurídica' },
      { key: 'email', label: 'Correo' },
    ],
  },
  vendors: {
    title: 'Vendedores', icon: '👤',
    fields: [
      { key: 'code', label: 'Código' },
      { key: 'name', label: 'Nombre', required: true },
      { key: 'email', label: 'Correo' },
    ],
  },
  projects: {
    title: 'Proyectos', icon: '📁',
    fields: [
      { key: 'code', label: 'Código' },
      { key: 'name', label: 'Nombre', required: true },
      { key: 'description', label: 'Descripción' },
      { key: 'budget', label: 'Presupuesto' },
    ],
  },
  lines: {
    title: 'Líneas de Negocio', icon: '📌',
    fields: [
      { key: 'code', label: 'Código' },
      { key: 'name', label: 'Nombre', required: true },
      { key: 'description', label: 'Descripción' },
    ],
  },
  zones: {
    title: 'Zonas', icon: '📍',
    fields: [
      { key: 'code', label: 'Código' },
      { key: 'name', label: 'Nombre', required: true },
      { key: 'description', label: 'Descripción' },
    ],
  },
};

export default function CatalogPage({ params }: { params: { type: string } }) {
  const cfg = CONFIG[params.type];
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');

  async function load() {
    setLoading(true);
    try {
      const res = await fetch(`/api/catalogs/${params.type}`);
      const data = await res.json();
      if (data.success) setItems(data.data);
    } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [params.type]);

  async function handleSave() {
    if (!formData.name?.trim()) { setError('Nombre requerido'); return; }
    setSaving(true); setError('');
    try {
      const res = await fetch(`/api/catalogs/${params.type}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? 'Error guardando'); return; }
      setSuccess(`${cfg.title.slice(0, -1)} creado correctamente`);
      setModal(false);
      setFormData({});
      load();
    } finally { setSaving(false); }
  }

  if (!cfg) return <PageShell><Alert type="error">Catálogo no encontrado</Alert></PageShell>;

  const filtered = items.filter(i =>
    !search || i.name?.toLowerCase().includes(search.toLowerCase()) || i.code?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <PageShell>
      <PageHeader
        title={`${cfg.icon} ${cfg.title}`}
        subtitle={`${items.length} registros activos`}
        actions={
          <button className="btn btn-primary" onClick={() => { setFormData({}); setModal(true); }}>
            + Nuevo
          </button>
        }
      />

      {success && <div className="mb-4"><Alert type="success">{success}</Alert></div>}

      <div className="table-wrap">
        <div className="px-5 py-3 border-b border-slate-100">
          <div className="relative w-64">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">🔍</span>
            <input className="form-input pl-8 py-1.5 text-sm" placeholder={`Buscar ${cfg.title.toLowerCase()}…`}
              value={search} onChange={e => setSearch(e.target.value)} />
          </div>
        </div>

        {loading ? <Spinner /> : filtered.length === 0 ? (
          <EmptyState icon={cfg.icon} title={`Sin ${cfg.title.toLowerCase()}`}
            action={<button className="btn btn-primary" onClick={() => setModal(true)}>+ Agregar primero</button>} />
        ) : (
          <table className="w-full">
            <thead className="table-head">
              <tr>
                {cfg.fields.map(f => <th key={f.key} className="table-cell text-left">{f.label}</th>)}
                <th className="table-cell text-left">Estado</th>
                <th className="table-cell" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((item: any) => (
                <tr key={item.id} className="table-row">
                  {cfg.fields.map(f => (
                    <td key={f.key} className="table-cell">
                      {f.key === 'code'
                        ? <span className="font-mono text-xs bg-slate-50 border border-slate-200 px-1.5 py-0.5 rounded">{item[f.key] ?? '—'}</span>
                        : f.key === 'budget' && item[f.key]
                        ? <span className="font-mono">₡{Number(item[f.key]).toLocaleString('es-CR')}</span>
                        : <span className={f.key === 'name' ? 'font-medium' : 'text-slate-500 text-sm'}>{item[f.key] ?? '—'}</span>}
                    </td>
                  ))}
                  <td className="table-cell">
                    <span className="badge badge-approved">Activo</span>
                  </td>
                  <td className="table-cell">
                    <button className="btn btn-ghost btn-sm text-slate-400 hover:text-red-500">🗑</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title={`Nuevo en ${cfg.title}`}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setModal(false)}>Cancelar</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? '⏳ Guardando…' : '💾 Guardar'}
            </button>
          </>
        }
      >
        {error && <div className="mb-3"><Alert type="error">{error}</Alert></div>}
        <div className="grid grid-cols-2 gap-4">
          {cfg.fields.map(f => (
            <div key={f.key} className={`form-group ${f.key === 'name' || f.key === 'description' ? 'col-span-2' : ''}`}>
              <label className="form-label">{f.label}{f.required && <span className="text-red-500 ml-0.5">*</span>}</label>
              <input className="form-input" value={formData[f.key] ?? ''}
                onChange={e => setFormData(d => ({ ...d, [f.key]: e.target.value }))} />
            </div>
          ))}
        </div>
      </Modal>
    </PageShell>
  );
}
