// src/app/dashboard/odoo/page.tsx
'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageShell, PageHeader, StatusBadge, Spinner, EmptyState, Alert, fmt } from '@/components/ui';

interface OdooStatus {
  mode: string;
  configured: boolean;
  status: string;
  url?: string;
  db?: string;
  user?: string;
  version?: any;
  error?: string;
  message?: string;
}

interface TestForm {
  url: string;
  db: string;
  user: string;
  password: string;
}

export default function OdooPage() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [filters, setFilters] = useState({
    dateFrom: '', dateTo: '', partner: '', state: '', amountMin: '', amountMax: '', reference: '',
    journalId: '11', // default: journal 11 — compras.construccion@novatec.co.cr
  });

  // Connection state
  const [connStatus, setConnStatus] = useState<OdooStatus | null>(null);
  const [showConfigPanel, setShowConfigPanel] = useState(false);
  const [testForm, setTestForm] = useState<TestForm>({ url: '', db: '', user: '', password: '' });
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<any>(null);

  // Load connection status on mount
  useEffect(() => {
    fetch('/api/odoo/config')
      .then((r) => r.json())
      .then((d) => { if (d.data) setConnStatus(d.data); })
      .catch(() => {});
  }, []);

  async function search() {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => { if (v !== '') params.set(k, v); });
      const res = await fetch(`/api/odoo/invoices?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? 'Error consultando Odoo'); return; }
      setInvoices(data.data);
    } catch {
      setError('Error de conexión con Odoo.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { search(); }, []);

  async function testOdooConnection() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/odoo/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(testForm),
      });
      const data = await res.json();
      setTestResult(data.data ?? data);
    } catch {
      setTestResult({ success: false, message: 'Error de red al probar conexión.' });
    } finally {
      setTesting(false);
    }
  }

  async function importInvoice(odooId: number, inv: any) {
    setImporting(odooId);
    setError('');
    setSuccess('');
    try {
      const res = await fetch(`/api/odoo/import/${odooId}`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? 'Error importando factura'); return; }

      setSuccess(`Factura ${inv.name} importada. Redirigiendo para asignar dimensiones...`);
      setTimeout(() => {
        router.push(`/dashboard/invoices/${data.data.invoiceId}`);
      }, 1500);
    } catch {
      setError('Error al importar. Intente nuevamente.');
    } finally {
      setImporting(null);
    }
  }

  const stateLabel: Record<string, string> = { draft: 'Borrador', posted: 'Publicada', cancel: 'Cancelada' };
  const stateBadge: Record<string, string> = { draft: 'badge-draft', posted: 'badge-approved', cancel: 'badge-rejected' };

  return (
    <PageShell>
      <PageHeader
        title="Importar desde Odoo"
        subtitle="Consulte facturas de proveedor registradas en Odoo y tráigalas al sistema"
        actions={
          <div className="flex items-center gap-2">
            {connStatus && (
              <span className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border font-medium ${
                connStatus.status === 'connected'
                  ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                  : connStatus.status === 'mock'
                  ? 'text-amber-700 bg-amber-50 border-amber-200'
                  : 'text-red-700 bg-red-50 border-red-200'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${
                  connStatus.status === 'connected' ? 'bg-emerald-500 animate-pulse' :
                  connStatus.status === 'mock' ? 'bg-amber-500' : 'bg-red-500'
                }`} />
                {connStatus.status === 'connected' ? `Odoo live · ${connStatus.url}` :
                 connStatus.status === 'mock' ? 'Modo demo' : 'Sin conexión'}
              </span>
            )}
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => { setShowConfigPanel(!showConfigPanel); setTestResult(null); }}
            >
              ⚙️ Configurar Odoo
            </button>
          </div>
        }
      />

      {/* ── Odoo Configuration Panel ─────────────────────────── */}
      {showConfigPanel && (
        <div className="card mb-5 border-blue-200 bg-blue-50/30">
          <div className="flex items-center justify-between mb-4">
            <div className="font-semibold text-slate-800">Configurar conexión con Odoo</div>
            <button className="text-slate-400 hover:text-slate-600 text-lg" onClick={() => setShowConfigPanel(false)}>✕</button>
          </div>

          {connStatus?.status === 'connected' && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-800">
              ✅ Conectado a <strong>{connStatus.url}</strong> · Base de datos: <strong>{connStatus.db}</strong> · Usuario: <strong>{connStatus.user}</strong>
              {connStatus.version && (
                <span className="ml-2 text-xs text-emerald-600">
                  · Odoo {(connStatus.version as any)?.server_version}
                </span>
              )}
            </div>
          )}

          <div className="text-xs text-slate-500 mb-3 leading-relaxed">
            Ingrese las credenciales de su Odoo para probar la conexión. Para hacerla permanente,
            configure las variables en su archivo <code className="bg-slate-100 px-1 rounded">.env</code> y reinicie el servidor.
          </div>

          <div className="grid grid-cols-2 gap-3 mb-3">
            <div className="col-span-2 form-group">
              <label className="form-label">URL de Odoo</label>
              <input className="form-input font-mono" placeholder="https://miempresa.odoo.com"
                value={testForm.url} onChange={e => setTestForm(f => ({ ...f, url: e.target.value }))} />
            </div>
            <div className="form-group">
              <label className="form-label">Base de datos</label>
              <input className="form-input font-mono" placeholder="nombre_bd"
                value={testForm.db} onChange={e => setTestForm(f => ({ ...f, db: e.target.value }))} />
            </div>
            <div className="form-group">
              <label className="form-label">Usuario (email)</label>
              <input className="form-input" placeholder="admin@empresa.com" type="email"
                value={testForm.user} onChange={e => setTestForm(f => ({ ...f, user: e.target.value }))} />
            </div>
            <div className="col-span-2 form-group">
              <label className="form-label">Contraseña o API Key</label>
              <input className="form-input font-mono" placeholder="Contraseña o API key de Odoo" type="password"
                value={testForm.password} onChange={e => setTestForm(f => ({ ...f, password: e.target.value }))} />
              <div className="text-xs text-slate-400 mt-1">
                Para API Key: vaya en Odoo a Ajustes → Técnico → Claves API → Nueva clave
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              className="btn btn-primary"
              onClick={testOdooConnection}
              disabled={testing || !testForm.url || !testForm.db || !testForm.user || !testForm.password}
            >
              {testing ? '⏳ Probando...' : '🔌 Probar conexión'}
            </button>
          </div>

          {testResult && (
            <div className={`mt-3 p-3 rounded-lg text-sm ${testResult.success ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' : 'bg-red-50 border border-red-200 text-red-800'}`}>
              <div className="font-semibold mb-1">{testResult.success ? '✅ Conexión exitosa' : '❌ Error de conexión'}</div>
              <div>{testResult.message}</div>
              {testResult.success && testResult.instructions && (
                <div className="mt-3">
                  <div className="font-semibold mb-1 text-xs text-emerald-700">Variables de entorno para .env:</div>
                  <pre className="bg-white/70 rounded p-2 text-xs font-mono text-slate-700 overflow-x-auto">
                    {testResult.instructions.slice(1).join('\n')}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Filters */}
      <div className="card mb-5">
        <div className="flex items-center justify-between mb-3">
          <div className="text-xs font-bold text-slate-400 uppercase">Filtros de búsqueda</div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="font-medium text-slate-600">Journal activo:</span>
            <span className="font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-700">
              {filters.journalId === '11' ? 'CxP — compras.construccion@novatec.co.cr' :
               filters.journalId === '0'  ? 'Todos los journals' :
               `Journal #${filters.journalId}`}
            </span>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-3 mb-3">
          <div className="form-group">
            <label className="form-label">Journal / Buzón</label>
            <select className="form-select font-mono text-xs" value={filters.journalId}
              onChange={e => setFilters(f => ({ ...f, journalId: e.target.value }))}>
              <option value="11">CxP — compras.construccion (40 facturas)</option>
              <option value="62">BILL1 — factura.construccion (1 factura)</option>
              <option value="49">BILL — Free Zone (4 facturas)</option>
              <option value="2">BILL — Novatec Industrial</option>
              <option value="0">📋 Todos los journals</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Fecha desde</label>
            <input type="date" className="form-input" value={filters.dateFrom}
              onChange={e => setFilters(f => ({ ...f, dateFrom: e.target.value }))} />
          </div>
          <div className="form-group">
            <label className="form-label">Fecha hasta</label>
            <input type="date" className="form-input" value={filters.dateTo}
              onChange={e => setFilters(f => ({ ...f, dateTo: e.target.value }))} />
          </div>
          <div className="form-group">
            <label className="form-label">Proveedor</label>
            <input className="form-input" placeholder="Nombre del proveedor…" value={filters.partner}
              onChange={e => setFilters(f => ({ ...f, partner: e.target.value }))} />
          </div>
          <div className="form-group">
            <label className="form-label">Estado en Odoo</label>
            <select className="form-select" value={filters.state}
              onChange={e => setFilters(f => ({ ...f, state: e.target.value }))}>
              <option value="">Todos</option>
              <option value="draft">Borrador</option>
              <option value="posted">Publicada</option>
              <option value="cancel">Cancelada</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Monto mínimo</label>
            <input type="number" className="form-input font-mono" placeholder="0" value={filters.amountMin}
              onChange={e => setFilters(f => ({ ...f, amountMin: e.target.value }))} />
          </div>
          <div className="form-group">
            <label className="form-label">Ref. Hacienda / OC</label>
            <input className="form-input font-mono" placeholder="00200001… ó P00366" value={filters.reference}
              onChange={e => setFilters(f => ({ ...f, reference: e.target.value }))} />
          </div>
          <div className="flex items-end">
            <button className="btn btn-primary w-full justify-center" onClick={search} disabled={loading}>
              {loading ? '⏳' : '🔍'} Buscar
            </button>
          </div>
        </div>
      </div>

      {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}
      {success && <div className="mb-4"><Alert type="success">{success}</Alert></div>}

      {/* Results */}
      <div className="table-wrap">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
          <span className="font-semibold text-slate-800 text-sm">
            {loading ? 'Consultando Odoo…' : `${invoices.length} facturas encontradas`}
          </span>
        </div>

        {loading ? (
          <Spinner text="Consultando Odoo..." />
        ) : invoices.length === 0 ? (
          <EmptyState icon="🔍" title="Sin resultados" subtitle="Ajuste los filtros y busque nuevamente" />
        ) : (
          <table className="w-full">
            <thead className="table-head">
              <tr>
                {['# Odoo', 'Proveedor', 'Fecha', 'Ref. Hacienda / OC', 'Monto', 'Estado', 'Acción'].map(h => (
                  <th key={h} className="table-cell text-left">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv: any) => (
                <tr key={inv.id} className="table-row">
                  <td className="table-cell">
                    <div className="font-mono text-xs text-blue-600 font-semibold">{inv.name}</div>
                    {inv.journalName && (
                      <div className="text-xs text-slate-400 truncate max-w-[120px]">{inv.journalName}</div>
                    )}
                  </td>
                  <td className="table-cell max-w-[180px]">
                    <div className="font-medium text-sm truncate">{inv.partnerName}</div>
                    {inv.companyName && (
                      <div className="text-xs text-slate-400 truncate">{inv.companyName}</div>
                    )}
                  </td>
                  <td className="table-cell text-slate-500 whitespace-nowrap">
                    <div>{inv.invoiceDate}</div>
                    {inv.dueDate && inv.dueDate !== inv.invoiceDate && (
                      <div className="text-xs text-slate-400">Vence: {inv.dueDate}</div>
                    )}
                  </td>
                  <td className="table-cell max-w-[180px]">
                    {/* ref = Hacienda CR key (XML invoices from email) */}
                    {inv.reference && (
                      <div className="font-mono text-xs text-emerald-700 bg-emerald-50 rounded px-1.5 py-0.5 inline-block max-w-full truncate" title={inv.reference}>
                        🏛 {inv.reference.length > 20 ? inv.reference.substring(0, 20) + '…' : inv.reference}
                      </div>
                    )}
                    {/* invoiceOrigin = purchase order */}
                    {inv.invoiceOrigin && (
                      <div className="text-xs text-purple-600 font-mono mt-0.5">
                        📦 OC: {inv.invoiceOrigin}
                      </div>
                    )}
                    {!inv.reference && !inv.invoiceOrigin && (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  <td className="table-cell whitespace-nowrap">
                    <div className="font-mono font-semibold">{fmt(inv.amountTotal, inv.currency)}</div>
                    <div className="text-xs text-slate-400">
                      Base: {fmt(inv.amountUntaxed, inv.currency)} · IVA: {fmt(inv.amountTax, inv.currency)}
                    </div>
                  </td>
                  <td className="table-cell">
                    <span className={`badge ${stateBadge[inv.state] ?? 'badge-draft'}`}>
                      {stateLabel[inv.state] ?? inv.state}
                    </span>
                  </td>
                  <td className="table-cell">
                    {inv.alreadyImported ? (
                      <div className="flex flex-col gap-1">
                        <span className="text-xs text-emerald-600 font-semibold">✓ Ya importada</span>
                        <button
                          className="btn btn-ghost btn-sm text-blue-600"
                          onClick={() => router.push(`/dashboard/invoices/${inv.localInvoiceId}`)}
                        >
                          Ver →
                        </button>
                      </div>
                    ) : (
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => importInvoice(inv.id, inv)}
                        disabled={importing === inv.id || inv.state === 'cancel'}
                      >
                        {importing === inv.id ? '⏳' : '⬇'} Importar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Info panel */}
      <div className="mt-5 bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-800">
        <div className="font-semibold mb-1">ℹ️ Cómo funciona la integración con Odoo</div>
        <ul className="list-disc list-inside space-y-1 text-xs text-blue-700">
          <li>Las facturas se consultan en tiempo real desde Odoo (o modo demo).</li>
          <li>Al importar, se crea una copia local en estado Borrador con los datos de Odoo.</li>
          <li>Se guarda un snapshot del payload de Odoo para trazabilidad permanente.</li>
          <li>Las facturas ya importadas se marcan para evitar duplicados.</li>
          <li>Usted asigna las dimensiones analíticas (proyecto, zona, vendedor, línea) en esta plataforma.</li>
        </ul>
      </div>
    </PageShell>
  );
}
