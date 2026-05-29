// src/lib/odoo/xmlrpc-client.ts
// Real Odoo XML-RPC client — compatible with Odoo 14, 15, 16, 17, 18, 19+
// Protocol: XML-RPC (Odoo standard since v8, unchanged)
// Auth: username + password OR username + API key (same call, key replaces password)

import xmlrpc from 'xmlrpc';
import type { OdooInvoice, OdooInvoiceLine, OdooSearchParams } from './client';

export interface OdooCredentials {
  url: string;      // e.g. https://mycompany.odoo.com
  db: string;       // database name
  user: string;     // login email
  password: string; // password OR api key
}

export interface OdooConnectionResult {
  success: boolean;
  uid?: number;
  version?: Record<string, unknown>;
  error?: string;
}

// ── Low-level XML-RPC call wrapper ────────────────────────────

function rpcCall(client: ReturnType<typeof xmlrpc.createClient | typeof xmlrpc.createSecureClient>, method: string, params: unknown[]): Promise<unknown> {
  return new Promise((resolve, reject) => {
    (client as any).methodCall(method, params, (err: Error | null, value: unknown) => {
      if (err) reject(err);
      else resolve(value);
    });
  });
}

function buildClient(baseUrl: string, path: string) {
  const u = new URL(baseUrl);
  const isHttps = u.protocol === 'https:';
  const port = u.port ? parseInt(u.port, 10) : (isHttps ? 443 : 80);

  const opts = { host: u.hostname, port, path };
  return isHttps ? xmlrpc.createSecureClient(opts) : xmlrpc.createClient(opts);
}

// ── OdooXmlRpcClient ──────────────────────────────────────────

export class OdooXmlRpcClient {
  private creds: OdooCredentials;
  private _uid: number | null = null;

  constructor(creds: OdooCredentials) {
    this.creds = creds;
  }

  // Authenticate and return user ID (cached)
  async authenticate(): Promise<number> {
    if (this._uid !== null) return this._uid;

    const common = buildClient(this.creds.url, '/xmlrpc/2/common');
    const uid = await rpcCall(common, 'authenticate', [
      this.creds.db,
      this.creds.user,
      this.creds.password,
      {},
    ]);

    if (!uid || uid === false || typeof uid !== 'number') {
      throw new Error(
        'Autenticación Odoo fallida. Verifique URL, base de datos, usuario y contraseña/API key.'
      );
    }

    this._uid = uid;
    return uid;
  }

  // Test connection — returns version info on success
  async testConnection(): Promise<OdooConnectionResult> {
    try {
      const uid = await this.authenticate();
      const common = buildClient(this.creds.url, '/xmlrpc/2/common');
      const version = await rpcCall(common, 'version', []) as Record<string, unknown>;
      return { success: true, uid, version };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  // Execute a model method on the object endpoint
  private async execute<T>(
    model: string,
    method: string,
    args: unknown[],
    kwargs: Record<string, unknown> = {}
  ): Promise<T> {
    const uid = await this.authenticate();
    const models = buildClient(this.creds.url, '/xmlrpc/2/object');

    return rpcCall(models, 'execute_kw', [
      this.creds.db,
      uid,
      this.creds.password,
      model,
      method,
      args,
      kwargs,
    ]) as Promise<T>;
  }

  // ── Build search domain from params ──────────────────────

  private buildDomain(params: OdooSearchParams): unknown[] {
    const domain: unknown[] = [
      ['move_type', 'in', ['in_invoice', 'in_refund']],
    ];

    // Journal filter — restricts to invoices from a specific journal (e.g. email alias)
    if (params.journalId)  domain.push(['journal_id', '=', params.journalId]);
    if (params.companyId)  domain.push(['company_id', '=', params.companyId]);

    if (params.dateFrom) domain.push(['invoice_date', '>=', params.dateFrom]);
    if (params.dateTo)   domain.push(['invoice_date', '<=', params.dateTo]);
    if (params.partner)  domain.push(['partner_id.name', 'ilike', params.partner]);
    if (params.state)    domain.push(['state', '=', params.state]);
    if (params.amountMin != null) domain.push(['amount_total', '>=', params.amountMin]);
    if (params.amountMax != null) domain.push(['amount_total', '<=', params.amountMax]);

    if (params.reference) {
      domain.push('|');
      domain.push(['name',  'ilike', params.reference]);
      domain.push(['ref',   'ilike', params.reference]);
    }

    return domain;
  }

  // ── Map raw Odoo record to OdooInvoice ────────────────────

  private mapRecord(r: Record<string, any>): OdooInvoice {
    // partner_id comes as [id, name] in search_read
    const partnerName = Array.isArray(r.partner_id)
      ? String(r.partner_id[1])
      : (r.partner_id?.name ?? '');

    // currency_id comes as [id, name]
    const currency = Array.isArray(r.currency_id)
      ? String(r.currency_id[1])
      : (r.currency_id?.name ?? 'CRC');

    return {
      id: r.id,
      // Odoo draft invoices return name=false (not yet numbered)
      name: r.name && r.name !== false ? String(r.name) : `BORRADOR-${r.id}`,
      invoiceDate: r.invoice_date ?? '',
      dueDate: r.invoice_date_due || null,
      partnerName,
      // partner_ref removed in Odoo 19 — not available on account.move
      partnerRef: null,
      amountUntaxed: r.amount_untaxed ?? 0,
      amountTax: r.amount_tax ?? 0,
      amountTotal: r.amount_total ?? 0,
      currency,
      state: r.state ?? 'draft',
      // ref = Hacienda CR clave or supplier reference
      reference: r.ref || null,
      // invoice_origin = purchase order (P00366, etc.) or email subject
      invoiceOrigin: r.invoice_origin || null,
      moveType: r.move_type ?? 'in_invoice',
      companyName: Array.isArray(r.company_id) ? String(r.company_id[1]) : null,
      journalName: Array.isArray(r.journal_id) ? String(r.journal_id[1]) : null,
      invoiceLines: [],
    };
  }

  // ── Public API ────────────────────────────────────────────

  async search(params: OdooSearchParams): Promise<OdooInvoice[]> {
    const records = await this.execute<Record<string, any>[]>(
      'account.move',
      'search_read',
      [this.buildDomain(params)],
      {
        fields: [
          'id', 'name', 'invoice_date', 'invoice_date_due',
          'partner_id',
          'amount_untaxed', 'amount_tax', 'amount_total',
          'currency_id', 'state', 'ref', 'move_type',
          'invoice_origin', 'journal_id', 'company_id',
        ],
        limit:  params.limit  ?? 20,
        offset: params.offset ?? 0,
        order: 'invoice_date desc, id desc',
      }
    );

    return records.map((r) => this.mapRecord(r));
  }

  async getById(id: number): Promise<OdooInvoice | null> {
    const records = await this.execute<Record<string, any>[]>(
      'account.move',
      'search_read',
      [[['id', '=', id]]],
      {
        fields: [
          'id', 'name', 'invoice_date', 'invoice_date_due',
          'partner_id',
          'amount_untaxed', 'amount_tax', 'amount_total',
          'currency_id', 'state', 'ref', 'move_type',
          'invoice_origin', 'journal_id', 'company_id',
          'invoice_line_ids',
        ],
      }
    );

    if (!records || records.length === 0) return null;

    const invoice = this.mapRecord(records[0]);

    // Fetch invoice lines if present
    const lineIds: number[] = records[0].invoice_line_ids ?? [];
    if (lineIds.length > 0) {
      const lines = await this.execute<Record<string, any>[]>(
        'account.move.line',
        'search_read',
        [[
          ['id', 'in', lineIds],
          ['display_type', 'not in', ['line_section', 'line_note']],
        ]],
        {
          fields: ['id', 'name', 'quantity', 'price_unit', 'price_subtotal'],
        }
      );

      invoice.invoiceLines = lines.map<OdooInvoiceLine>((l) => ({
        id: l.id,
        name: l.name ?? '',
        quantity: l.quantity ?? 0,
        priceUnit: l.price_unit ?? 0,
        priceSubtotal: l.price_subtotal ?? 0,
        taxAmount: 0, // per-line tax requires additional query; total is in invoice header
      }));
    }

    return invoice;
  }
}
