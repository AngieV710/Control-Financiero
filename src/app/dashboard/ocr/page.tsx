// src/app/dashboard/ocr/page.tsx
'use client';
import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useDropzone } from 'react-dropzone';
import { PageShell, PageHeader, Alert, Spinner, ConfidenceChip, SectionTitle } from '@/components/ui';

export default function OcrPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [extractionId, setExtractionId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const onDrop = useCallback(async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setLoading(true);
    setError('');
    setResult(null);

    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/ocr', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? 'Error procesando'); return; }
      setResult(data.data);
      setExtractionId(data.data.extractionId);
    } catch {
      setError('Error al procesar el archivo.');
    } finally {
      setLoading(false);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': [], 'text/xml': [], 'application/xml': [], 'image/jpeg': [], 'image/png': [] },
    maxFiles: 1,
  });

  function useExtraction() {
    // Build query params and redirect to new invoice with pre-filled data
    const ex = result?.extractedData;
    const params = new URLSearchParams();
    if (extractionId) params.set('extractionId', extractionId);
    if (ex?.invoiceNumber?.value) params.set('invoiceNumber', ex.invoiceNumber.value);
    if (ex?.invoiceDate?.value) params.set('invoiceDate', ex.invoiceDate.value);
    if (ex?.subtotal?.value) params.set('subtotal', ex.subtotal.value);
    if (ex?.taxAmount?.value) params.set('taxAmount', ex.taxAmount.value);
    if (ex?.total?.value) params.set('total', ex.total.value);
    if (ex?.currency?.value) params.set('currency', ex.currency.value);
    params.set('sourceSystem', 'OCR');
    router.push(`/dashboard/invoices/new?${params.toString()}`);
  }

  const fieldLabels: Record<string, string> = {
    invoiceNumber: 'Número de Factura',
    supplierName: 'Proveedor',
    supplierTaxId: 'Cédula Jurídica',
    invoiceDate: 'Fecha',
    subtotal: 'Subtotal',
    taxAmount: 'Impuestos',
    total: 'Total',
    currency: 'Moneda',
  };

  return (
    <PageShell>
      <PageHeader
        title="Leer Factura con OCR"
        subtitle="Suba un PDF, XML o imagen para extraer los datos automáticamente"
      />

      {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}

      <div className="grid grid-cols-2 gap-6">
        {/* Upload */}
        <div className="space-y-4">
          <div className="card">
            <SectionTitle icon="📤">Subir archivo</SectionTitle>
            {loading ? (
              <Spinner text="Procesando con OCR..." />
            ) : (
              <div
                {...getRootProps()}
                className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-all ${
                  isDragActive ? 'border-blue-500 bg-blue-50' : 'border-slate-300 hover:border-purple-400 hover:bg-purple-50/30'
                }`}
              >
                <input {...getInputProps()} />
                <div className="text-5xl mb-4">🔍</div>
                <div className="text-base font-semibold text-slate-700 mb-1">
                  {isDragActive ? 'Suelte el archivo' : 'Arrastre o seleccione un archivo'}
                </div>
                <div className="text-sm text-slate-400">PDF · XML Hacienda CR · JPG · PNG — máx 10MB</div>
              </div>
            )}
          </div>

          {/* Engine info */}
          <div className="card bg-slate-50 border-slate-100">
            <SectionTitle icon="⚙️">Motor OCR</SectionTitle>
            <div className="space-y-2 text-xs text-slate-500 leading-relaxed">
              <div className="flex items-center gap-2">
                <span className="text-green-500">●</span>
                <span><strong>XML Hacienda CR</strong> — parser local, 100% exacto</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-green-500">●</span>
                <span><strong>PDF digital</strong> — extracción directa, sin API</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-blue-500">●</span>
                <span><strong>Foto / PDF escaneado</strong> — Google Cloud Vision (95%+ precisión)</span>
              </div>
              <div className="pt-1 text-slate-400">
                El motor usado aparece junto al resultado después de procesar.
              </div>
            </div>
          </div>
        </div>

        {/* Results */}
        <div>
          {!result && !loading && (
            <div className="card h-full flex items-center justify-center text-center">
              <div>
                <div className="text-5xl mb-4 opacity-20">📄</div>
                <div className="text-slate-400 text-sm">Los datos extraídos aparecerán aquí</div>
              </div>
            </div>
          )}

          {result && (
            <div className="card space-y-4">
              <div className="flex items-center justify-between">
                <SectionTitle icon="✅">Datos extraídos</SectionTitle>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-400">Motor:</span>
                  <span className="font-semibold text-purple-600">{result.extractedData?.engine ?? '—'}</span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-400">{result.processingMs}ms</span>
                </div>
              </div>

              <div className="space-y-2">
                {Object.entries(result.extractedData ?? {}).filter(([k]) => fieldLabels[k]).map(([key, field]: [string, any]) => {
                  const pct = Math.round((field.confidence ?? 1) * 100);
                  const isLow = pct < 80;
                  return (
                    <div key={key} className={`flex items-center justify-between px-3 py-2.5 rounded-lg ${
                      isLow ? 'bg-amber-50 border border-amber-200' : 'bg-slate-50'
                    }`}>
                      <div className="text-sm text-slate-600">{fieldLabels[key]}</div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-slate-800 text-sm">
                          {field.value != null ? String(field.value) : '—'}
                        </span>
                        <ConfidenceChip score={field.confidence ?? 1} />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Suggested dimensions */}
              {result.suggestedDimensions && Object.keys(result.suggestedDimensions).length > 0 && (
                <div className="bg-purple-50 border border-purple-200 rounded-xl p-3">
                  <div className="text-xs font-bold text-purple-700 mb-2">🤖 Dimensiones sugeridas por historial</div>
                  {Object.entries(result.suggestedDimensions).map(([key, sug]: [string, any]) => (
                    <div key={key} className="flex items-center justify-between text-xs py-1">
                      <span className="text-purple-600 capitalize">{key.replace('Id', '').replace(/([A-Z])/g, ' $1')}</span>
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-purple-800">{sug.value?.substring(0, 8)}…</span>
                        <ConfidenceChip score={sug.confidence} />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Low confidence warning */}
              {Object.values(result.extractedData ?? {}).some((f: any) => f.confidence < 0.8) && (
                <Alert type="warning">
                  ⚠ Algunos campos tienen confianza baja (marcados en amarillo). Verifíquelos antes de continuar.
                </Alert>
              )}

              <div className="flex gap-3 pt-2">
                <button className="btn btn-primary flex-1 justify-center" onClick={useExtraction}>
                  Usar datos → Crear factura
                </button>
                <button className="btn btn-secondary" onClick={() => { setResult(null); setExtractionId(null); }}>
                  🔄 Nuevo archivo
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </PageShell>
  );
}
