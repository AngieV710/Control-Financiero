// src/app/dashboard/invoices/new/page.tsx
'use client';
import { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PageShell, PageHeader, Alert, Spinner, SectionTitle, fmt } from '@/components/ui';
import { DistributionPanel, type DistributionRow } from '@/components/invoices/DistributionPanel';
import { useDropzone } from 'react-dropzone';

type Step = 0 | 1 | 2 | 3;

const STEPS = ['Origen', 'Datos', 'Distribución', 'Confirmar'];

interface FormData {
  invoiceNumber: string;
  supplierId: string;
  invoiceDate: string;
  dueDate: string;
  currency: string;
  exchangeRate: string;
  subtotal: string;
  taxAmount: string;
  total: string;
  comments: string;
}

const EMPTY_FORM: FormData = {
  invoiceNumber: '', supplierId: '', invoiceDate: '', dueDate: '',
  currency: 'CRC', exchangeRate: '1.0000', subtotal: '', taxAmount: '', total: '', comments: '',
};

export default function NewInvoicePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [step, setStep] = useState<Step>(0);
  const [sourceSystem, setSourceSystem] = useState<'MANUAL' | 'OCR' | 'ODOO'>('MANUAL');
  const [form, setForm] = useState<FormData>(EMPTY_FORM);
  const [distributions, setDistributions] = useState<DistributionRow[]>([
    { vendorId: '', businessLineId: '', projectId: '', zoneId: '', percentage: '100', amount: '', assignmentSource: 'MANUAL' },
  ]);
  const [suppliers, setSuppliers] = useState<{ id: string; name: string }[]>([]);
  const [errors, setErrors] = useState<string>('');
  const [saving, setSaving] = useState(false);

  // OCR state
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrResult, setOcrResult] = useState<any>(null);
  const [ocrExtractionId, setOcrExtractionId] = useState<string | null>(null);
  const [correctedFields, setCorrectedFields] = useState<string[]>([]);
  const [originalOcrValues, setOriginalOcrValues] = useState<Record<string, any>>({});

  useEffect(() => {
    fetch('/api/catalogs/suppliers').then(r => r.json()).then(d => {
      if (d.success) setSuppliers(d.data);
    });

    // Pre-fill from Odoo import if odooId is in query
    const odooId = searchParams?.get('odooId');
    if (odooId) {
      setSourceSystem('ODOO');
      setStep(1);
      // Data should already be in URL params for Odoo flow
      const params = Object.fromEntries(searchParams?.entries() ?? []);
      setForm(f => ({
        ...f,
        invoiceNumber: params.invoiceNumber ?? '',
        invoiceDate: params.invoiceDate ?? '',
        currency: params.currency ?? 'CRC',
        subtotal: params.subtotal ?? '',
        taxAmount: params.taxAmount ?? '',
        total: params.total ?? '',
        comments: `Importada de Odoo: ${params.odooName ?? ''}`,
      }));
    }
  }, [searchParams]);

  // Recalc distribution amounts when total changes
  useEffect(() => {
    const t = parseFloat(form.total) || 0;
    if (t > 0) {
      setDistributions(prev => prev.map(d => ({
        ...d,
        amount: ((parseFloat(d.percentage) || 0) / 100 * t).toFixed(2),
      })));
    }
  }, [form.total]);

  // Handle OCR file drop
  const onDrop = useCallback(async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setOcrLoading(true);
    setErrors('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/ocr', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) { setErrors(data.error ?? 'Error procesando archivo'); return; }

      const { extractionId, extractedData, suggestedDimensions } = data.data;
      setOcrExtractionId(extractionId);
      setOcrResult({ extractedData, suggestedDimensions });

      // Pre-fill form
      const ex = extractedData;
      const origValues: Record<string, any> = {};
      const newForm = { ...form };

      if (ex.invoiceNumber?.value) { newForm.invoiceNumber = String(ex.invoiceNumber.value); origValues.invoiceNumber = ex.invoiceNumber.value; }
      if (ex.invoiceDate?.value) { newForm.invoiceDate = String(ex.invoiceDate.value); origValues.invoiceDate = ex.invoiceDate.value; }
      if (ex.subtotal?.value) { newForm.subtotal = String(ex.subtotal.value); origValues.subtotal = ex.subtotal.value; }
      if (ex.taxAmount?.value) { newForm.taxAmount = String(ex.taxAmount.value); origValues.taxAmount = ex.taxAmount.value; }
      if (ex.total?.value) { newForm.total = String(ex.total.value); origValues.total = ex.total.value; }
      if (ex.currency?.value) { newForm.currency = String(ex.currency.value); origValues.currency = ex.currency.value; }

      setOriginalOcrValues(origValues);
      setForm(newForm);

      // Pre-fill dimensions if suggested
      if (suggestedDimensions && Object.keys(suggestedDimensions).length > 0) {
        setDistributions([{
          vendorId: suggestedDimensions.vendorId?.value ?? '',
          businessLineId: suggestedDimensions.businessLineId?.value ?? '',
          projectId: suggestedDimensions.projectId?.value ?? '',
          zoneId: suggestedDimensions.zoneId?.value ?? '',
          percentage: '100',
          amount: String(ex.total?.value ?? ''),
          assignmentSource: 'OCR_SUGGESTED',
          confidenceScore: Math.min(
            ...[suggestedDimensions.vendorId, suggestedDimensions.projectId].filter(Boolean).map((s: any) => s.confidence)
          ),
        }]);
      }

      setStep(1);
    } catch (e) {
      setErrors('Error al procesar el archivo. Intente manualmente.');
    } finally {
      setOcrLoading(false);
    }
  }, [form]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop, accept: { 'application/pdf': [], 'text/xml': [], 'application/xml': [], 'image/jpeg': [], 'image/png': [] }, maxFiles: 1,
  });

  // Track OCR corrections
  function updateForm(field: keyof FormData, value: string) {
    if (ocrResult && originalOcrValues[field] !== undefined && String(originalOcrValues[field]) !== value) {
      setCorrectedFields(prev => prev.includes(field) ? prev : [...prev, field]);
    }
    const next = { ...form, [field]: value };
    if (field === 'subtotal' || field === 'taxAmount') {
      const sub = field === 'subtotal' ? parseFloat(value) || 0 : parseFloat(form.subtotal) || 0;
      const tax = field === 'taxAmount' ? parseFloat(value) || 0 : parseFloat(form.taxAmount) || 0;
      next.total = (sub + tax).toFixed(2);
    }
    setForm(next);
  }

  function validateStep1(): string {
    if (!form.invoiceNumber.trim()) return 'Número de factura requerido';
    if (!form.supplierId) return 'Proveedor requerido';
    if (!form.invoiceDate) return 'Fecha de factura requerida';
    if (!form.subtotal || parseFloat(form.subtotal) <= 0) return 'Subtotal inválido';
    if (!form.total || parseFloat(form.total) <= 0) return 'Total inválido';
    const expectedTotal = (parseFloat(form.subtotal) || 0) + (parseFloat(form.taxAmount) || 0);
    if (Math.abs(parseFloat(form.total) - expectedTotal) > 0.01) return `Total (${form.total}) no coincide con subtotal + impuestos (${expectedTotal.toFixed(2)})`;
    return '';
  }

  function validateStep2(): string {
    const sum = distributions.reduce((s, d) => s + (parseFloat(d.percentage) || 0), 0);
    if (Math.abs(sum - 100) > 0.01) return `La distribución suma ${sum.toFixed(2)}%, debe ser 100%`;
    if (distributions.some(d => parseFloat(d.amount) <= 0)) return 'Todos los montos deben ser positivos';
    return '';
  }

  async function handleSave(sendToApproval = false) {
    const err = validateStep1() || validateStep2();
    if (err) { setErrors(err); return; }
    setErrors('');
    setSaving(true);

    try {
      const res = await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          subtotal: parseFloat(form.subtotal),
          taxAmount: parseFloat(form.taxAmount) || 0,
          total: parseFloat(form.total),
          exchangeRate: parseFloat(form.exchangeRate) || 1,
          sourceSystem,
          distributions: distributions.map(d => ({
            vendorId: d.vendorId || null,
            businessLineId: d.businessLineId || null,
            projectId: d.projectId || null,
            zoneId: d.zoneId || null,
            percentage: parseFloat(d.percentage),
            amount: parseFloat(d.amount),
            assignmentSource: d.assignmentSource ?? 'MANUAL',
            confidenceScore: d.confidenceScore ?? null,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) { setErrors(data.error ?? 'Error guardando factura'); return; }

      const invoiceId = data.data.id;

      // Confirm OCR extraction if applicable
      if (ocrExtractionId && sourceSystem === 'OCR') {
        await fetch(`/api/ocr/${ocrExtractionId}/confirm`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ invoiceId, correctedFields }),
        });
      }

      // Send to approval if requested
      if (sendToApproval) {
        await fetch(`/api/invoices/${invoiceId}/status`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'submit' }),
        });
      }

      router.push(`/dashboard/invoices/${invoiceId}`);
    } catch {
      setErrors('Error de conexión. Intente nuevamente.');
    } finally {
      setSaving(false);
    }
  }

  const totalNum = parseFloat(form.total) || 0;

  return (
    <PageShell>
      <PageHeader
        title="Nueva Factura"
        subtitle="Registro y conciliación analítica"
        actions={<button className="btn btn-secondary" onClick={() => router.back()}>✕ Cancelar</button>}
      />

      {/* Step indicators */}
      <div className="flex items-center mb-8">
        {STEPS.map((label, i) => (
          <div key={i} className="flex items-center">
            <div className="flex flex-col items-center">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all ${
                i < step ? 'bg-emerald-500 text-white' :
                i === step ? 'bg-blue-600 text-white' :
                'bg-slate-200 text-slate-400'
              }`}>
                {i < step ? '✓' : i + 1}
              </div>
              <span className={`text-xs mt-1 font-medium ${i === step ? 'text-blue-600' : i < step ? 'text-emerald-600' : 'text-slate-400'}`}>
                {label}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <div className={`h-0.5 w-16 mx-2 mb-5 ${i < step ? 'bg-emerald-400' : 'bg-slate-200'}`} />
            )}
          </div>
        ))}
      </div>

      {errors && <div className="mb-4"><Alert type="error">{errors}</Alert></div>}

      {/* ── STEP 0: Origen ── */}
      {step === 0 && (
        <div className="card space-y-6">
          <SectionTitle icon="📂">¿Cómo desea registrar esta factura?</SectionTitle>
          <div className="grid grid-cols-3 gap-4">
            {[
              { id: 'MANUAL', icon: '✍️', title: 'Ingreso Manual', desc: 'Complete el formulario paso a paso' },
              { id: 'OCR', icon: '🔍', title: 'Leer Archivo', desc: 'Suba PDF, XML o imagen. El sistema extrae los datos automáticamente.' },
              { id: 'ODOO', icon: '🔗', title: 'Importar de Odoo', desc: 'Seleccione una factura ya registrada en Odoo' },
            ].map(o => (
              <button
                key={o.id}
                onClick={() => setSourceSystem(o.id as any)}
                className={`p-5 rounded-xl border-2 text-left transition-all ${
                  sourceSystem === o.id
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-3xl mb-3">{o.icon}</div>
                <div className={`font-bold text-sm mb-1 ${sourceSystem === o.id ? 'text-blue-700' : 'text-slate-800'}`}>{o.title}</div>
                <div className="text-xs text-slate-500 leading-relaxed">{o.desc}</div>
              </button>
            ))}
          </div>

          {/* OCR dropzone */}
          {sourceSystem === 'OCR' && (
            <div>
              {ocrLoading ? (
                <div className="border-2 border-dashed border-blue-200 rounded-xl p-10 text-center">
                  <Spinner text="Procesando archivo con OCR..." />
                </div>
              ) : ocrResult ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-center gap-3">
                  <span className="text-2xl">✅</span>
                  <div>
                    <div className="font-semibold text-emerald-800">Archivo procesado correctamente</div>
                    <div className="text-sm text-emerald-600">Los datos fueron extraídos. Verifíquelos en el siguiente paso.</div>
                  </div>
                </div>
              ) : (
                <div
                  {...getRootProps()}
                  className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-all ${
                    isDragActive ? 'border-blue-500 bg-blue-50' : 'border-slate-300 bg-slate-50 hover:border-blue-400 hover:bg-blue-50/50'
                  }`}
                >
                  <input {...getInputProps()} />
                  <div className="text-4xl mb-3">📄</div>
                  <div className="text-sm font-medium text-slate-700">
                    {isDragActive ? 'Suelte el archivo aquí' : 'Arrastre un archivo o haga clic para seleccionar'}
                  </div>
                  <div className="text-xs text-slate-400 mt-1">PDF, XML (Hacienda CR), JPG, PNG — máx 10MB</div>
                </div>
              )}
            </div>
          )}

          {/* Odoo redirect */}
          {sourceSystem === 'ODOO' && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-center justify-between">
              <div>
                <div className="font-semibold text-blue-800 text-sm">Importar desde Odoo</div>
                <div className="text-xs text-blue-600 mt-0.5">Busque y seleccione una factura desde el módulo de integración Odoo</div>
              </div>
              <button className="btn btn-primary btn-sm" onClick={() => router.push('/dashboard/odoo')}>
                Ir a Odoo →
              </button>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              className="btn btn-primary"
              onClick={() => {
                if (sourceSystem === 'OCR' && !ocrResult) { setErrors('Primero suba un archivo para procesar'); return; }
                if (sourceSystem === 'ODOO') { router.push('/dashboard/odoo'); return; }
                setErrors('');
                setStep(1);
              }}
            >
              Siguiente →
            </button>
          </div>
        </div>
      )}

      {/* ── STEP 1: Datos generales ── */}
      {step === 1 && (
        <div className="card space-y-5">
          <SectionTitle icon="📋">Datos de la Factura</SectionTitle>

          {ocrResult && (
            <Alert type="info">
              🤖 Datos pre-llenados por OCR. Los campos en <span className="font-semibold">amarillo</span> tienen confianza baja — verifíquelos.
            </Alert>
          )}

          <div className="grid grid-cols-3 gap-4">
            <div className="form-group">
              <label className="form-label">Número de Factura *</label>
              <input className={`form-input ${ocrResult && (ocrResult.extractedData?.invoiceNumber?.confidence ?? 1) < 0.85 ? 'border-amber-400' : ''}`}
                placeholder="FE-001-0001234" value={form.invoiceNumber}
                onChange={e => updateForm('invoiceNumber', e.target.value)} />
              {ocrResult?.extractedData?.invoiceNumber && (
                <span className="form-hint">Confianza OCR: <b>{Math.round(ocrResult.extractedData.invoiceNumber.confidence * 100)}%</b></span>
              )}
            </div>
            <div className="form-group col-span-2">
              <label className="form-label">Proveedor *</label>
              <select className="form-select" value={form.supplierId} onChange={e => updateForm('supplierId', e.target.value)}>
                <option value="">Seleccionar proveedor…</option>
                {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              {ocrResult?.extractedData?.supplierName && (
                <span className="form-hint">OCR detectó: <b>{ocrResult.extractedData.supplierName.value}</b></span>
              )}
            </div>

            <div className="form-group">
              <label className="form-label">Fecha Factura *</label>
              <input type="date" className="form-input" value={form.invoiceDate} onChange={e => updateForm('invoiceDate', e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Fecha Vencimiento</label>
              <input type="date" className="form-input" value={form.dueDate} onChange={e => updateForm('dueDate', e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Moneda *</label>
              <select className="form-select" value={form.currency} onChange={e => updateForm('currency', e.target.value)}>
                <option>CRC</option><option>USD</option><option>EUR</option><option>MXN</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Tipo de Cambio</label>
              <input type="number" step="0.0001" className="form-input font-mono" value={form.exchangeRate}
                onChange={e => updateForm('exchangeRate', e.target.value)} />
              <span className="form-hint">1 {form.currency} = {form.exchangeRate} referencia</span>
            </div>
            <div className="form-group">
              <label className="form-label">Subtotal *</label>
              <input type="number" step="0.01" className={`form-input font-mono ${ocrResult && (ocrResult.extractedData?.subtotal?.confidence ?? 1) < 0.85 ? 'border-amber-400' : ''}`}
                placeholder="0.00" value={form.subtotal} onChange={e => updateForm('subtotal', e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Impuestos</label>
              <input type="number" step="0.01" className="form-input font-mono"
                placeholder="0.00" value={form.taxAmount} onChange={e => updateForm('taxAmount', e.target.value)} />
            </div>

            <div className="form-group col-span-3 bg-slate-50 rounded-xl p-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-400 uppercase">Total calculado</div>
                <div className="text-2xl font-bold text-blue-600 font-mono mt-0.5">
                  {form.currency === 'USD' ? '$' : '₡'}{parseFloat(form.total || '0').toLocaleString('es-CR', { minimumFractionDigits: 2 })}
                </div>
              </div>
              <input type="hidden" value={form.total} />
              {ocrResult?.extractedData?.total && (
                <div className="text-right">
                  <div className="text-xs text-slate-400">Total OCR</div>
                  <div className="font-mono font-semibold text-slate-600">
                    {form.currency === 'USD' ? '$' : '₡'}{Number(ocrResult.extractedData.total.value).toLocaleString('es-CR')}
                  </div>
                  <div className="text-xs text-emerald-600">Confianza: {Math.round(ocrResult.extractedData.total.confidence * 100)}%</div>
                </div>
              )}
            </div>

            <div className="form-group col-span-3">
              <label className="form-label">Comentarios</label>
              <textarea rows={2} className="form-input" placeholder="Observaciones, referencias internas…"
                value={form.comments} onChange={e => updateForm('comments', e.target.value)} />
            </div>
          </div>

          <div className="flex justify-between pt-2">
            <button className="btn btn-secondary" onClick={() => setStep(0)}>← Atrás</button>
            <button className="btn btn-primary" onClick={() => {
              const err = validateStep1();
              if (err) { setErrors(err); return; }
              setErrors('');
              setStep(2);
            }}>
              Siguiente → Distribución
            </button>
          </div>
        </div>
      )}

      {/* ── STEP 2: Distribución ── */}
      {step === 2 && (
        <div className="card space-y-4">
          <div className="flex items-start justify-between">
            <SectionTitle icon="📐">Distribución Analítica</SectionTitle>
            <div className="text-right">
              <div className="text-xs text-slate-400">Total a distribuir</div>
              <div className="font-mono font-bold text-blue-600 text-lg">{fmt(totalNum, form.currency)}</div>
            </div>
          </div>

          <p className="text-sm text-slate-500">
            Distribuya el monto total entre las dimensiones analíticas. La suma de porcentajes debe ser exactamente 100%.
          </p>

          <DistributionPanel
            distributions={distributions}
            total={totalNum}
            currency={form.currency}
            onChange={setDistributions}
            suggestedDimensions={ocrResult?.suggestedDimensions}
          />

          <div className="flex justify-between pt-2">
            <button className="btn btn-secondary" onClick={() => setStep(1)}>← Atrás</button>
            <button className="btn btn-primary" onClick={() => {
              const err = validateStep2();
              if (err) { setErrors(err); return; }
              setErrors('');
              setStep(3);
            }}>
              Siguiente → Confirmar
            </button>
          </div>
        </div>
      )}

      {/* ── STEP 3: Confirmación ── */}
      {step === 3 && (
        <div className="card space-y-5">
          <SectionTitle icon="✅">Confirmación</SectionTitle>

          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
            <div className="font-semibold text-emerald-800 mb-1">✓ Factura lista para guardar</div>
            <div className="text-sm text-emerald-600">Puede guardar como borrador o enviar directamente a aprobación.</div>
          </div>

          <div className="grid grid-cols-2 gap-5">
            <div>
              <div className="text-xs font-bold text-slate-400 uppercase mb-3">Datos Principales</div>
              <table className="w-full text-sm">
                {[
                  ['Número', form.invoiceNumber],
                  ['Proveedor', suppliers.find(s => s.id === form.supplierId)?.name ?? '—'],
                  ['Fecha', form.invoiceDate],
                  ['Moneda', form.currency],
                  ['Subtotal', fmt(parseFloat(form.subtotal) || 0, form.currency)],
                  ['Impuestos', fmt(parseFloat(form.taxAmount) || 0, form.currency)],
                  ['Total', fmt(parseFloat(form.total) || 0, form.currency)],
                  ['Origen', sourceSystem],
                ].map(([k, v]) => (
                  <tr key={k} className="border-b border-slate-100">
                    <td className="py-2 text-slate-400 pr-3 w-24">{k}</td>
                    <td className={`py-2 font-medium ${k === 'Total' ? 'text-blue-600 font-bold' : ''}`}>{v}</td>
                  </tr>
                ))}
              </table>
            </div>
            <div>
              <div className="text-xs font-bold text-slate-400 uppercase mb-3">Distribución ({distributions.length} líneas)</div>
              {distributions.map((d, i) => (
                <div key={i} className="flex items-center justify-between py-2 border-b border-slate-100 text-sm">
                  <div className="text-slate-500 text-xs">Línea {i + 1} · {d.assignmentSource?.replace('_', ' ')}</div>
                  <div className="font-mono font-bold text-slate-700">{parseFloat(d.percentage).toFixed(2)}%</div>
                </div>
              ))}
              <div className="flex justify-between pt-2 font-bold text-sm">
                <span>Total</span>
                <span className="font-mono text-emerald-600">{fmt(totalNum, form.currency)}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-between pt-2">
            <button className="btn btn-secondary" onClick={() => setStep(2)}>← Atrás</button>
            <div className="flex gap-3">
              <button className="btn btn-secondary" onClick={() => handleSave(false)} disabled={saving}>
                {saving ? '⏳ Guardando...' : '💾 Guardar como Borrador'}
              </button>
              <button className="btn btn-primary" onClick={() => handleSave(true)} disabled={saving}>
                {saving ? '⏳ Enviando...' : '📤 Enviar a Aprobación'}
              </button>
            </div>
          </div>
        </div>
      )}
    </PageShell>
  );
}
