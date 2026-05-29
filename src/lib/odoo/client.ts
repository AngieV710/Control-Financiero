// src/lib/odoo/client.ts
// Decision: abstract adapter pattern. ODOO_MODE=mock uses fake data.
// Swap to real by setting ODOO_MODE=live and Odoo credentials in .env

export interface OdooInvoice {
  id: number;
  name: string;           // e.g. "CxP/2026/05/0020" or "BORRADOR-XXXX" for drafts
  invoiceDate: string;    // "2024-01-15"
  dueDate: string | null;
  partnerName: string;
  partnerRef: string | null;
  amountUntaxed: number;
  amountTax: number;
  amountTotal: number;
  currency: string;
  state: string;          // "draft" | "posted" | "cancel"
  reference: string | null;   // ref field — Hacienda CR clave for XML invoices
  invoiceOrigin: string | null; // purchase order origin (P00366, etc.)
  moveType: string;       // "in_invoice" | "in_refund"
  companyName: string | null;
  journalName: string | null;
  invoiceLines: OdooInvoiceLine[];
}

export interface OdooInvoiceLine {
  id: number;
  name: string;
  quantity: number;
  priceUnit: number;
  priceSubtotal: number;
  taxAmount: number;
}

export interface OdooSearchParams {
  dateFrom?: string;
  dateTo?: string;
  partner?: string;
  amountMin?: number;
  amountMax?: number;
  state?: string;
  reference?: string;
  journalId?: number;   // filter by specific journal (e.g. 11 for NVT Construcción)
  companyId?: number;   // filter by Odoo company ID
  limit?: number;
  offset?: number;
}

// ── Mock Adapter ─────────────────────────────────────────────
const MOCK_INVOICES: OdooInvoice[] = [
  {
    id: 1001,
    name: 'BILL/2024/0001',
    invoiceDate: '2024-01-10',
    dueDate: '2024-02-10',
    partnerName: 'Constructora Hernández S.A.',
    partnerRef: '3-101-100001',
    amountUntaxed: 2168141.59,
    amountTax: 281858.41,
    amountTotal: 2450000,
    currency: 'CRC',
    state: 'posted',
    reference: 'FE-001-0001234',
    invoiceOrigin: null,
    moveType: 'in_invoice',
    companyName: 'NVT Construcción SA',
    journalName: 'Vendor Bills',
    invoiceLines: [
      { id: 1, name: 'Materiales construcción fase 1', quantity: 1, priceUnit: 1500000, priceSubtotal: 1500000, taxAmount: 195000 },
      { id: 2, name: 'Mano de obra especializada', quantity: 1, priceUnit: 668141.59, priceSubtotal: 668141.59, taxAmount: 86858.41 },
    ],
  },
  {
    id: 1002,
    name: 'BILL/2024/0002',
    invoiceDate: '2024-01-12',
    dueDate: '2024-01-27',
    partnerName: 'Importaciones Tech CR',
    partnerRef: '3-101-100002',
    amountUntaxed: 16372.57,
    amountTax: 2127.43,
    amountTotal: 18500,
    currency: 'USD',
    state: 'posted',
    reference: 'TK-2024-0088',
    invoiceOrigin: null,
    moveType: 'in_invoice',
    companyName: 'NVT Construcción SA',
    journalName: 'Vendor Bills',
    invoiceLines: [
      { id: 3, name: 'Licencias software anual', quantity: 5, priceUnit: 2500, priceSubtotal: 12500, taxAmount: 1625 },
      { id: 4, name: 'Soporte técnico Q1', quantity: 1, priceUnit: 3872.57, priceSubtotal: 3872.57, taxAmount: 503.43 },
    ],
  },
  {
    id: 1003,
    name: 'BILL/2024/0003',
    invoiceDate: '2024-01-15',
    dueDate: '2024-02-15',
    partnerName: 'Servicios Legales Mora & Asociados',
    partnerRef: '3-101-100003',
    amountUntaxed: 752212.39,
    amountTax: 97787.61,
    amountTotal: 850000,
    currency: 'CRC',
    state: 'draft',
    reference: null,
    invoiceOrigin: null,
    moveType: 'in_invoice',
    companyName: 'NVT Construcción SA',
    journalName: 'Vendor Bills',
    invoiceLines: [
      { id: 5, name: 'Honorarios asesoría legal enero', quantity: 1, priceUnit: 752212.39, priceSubtotal: 752212.39, taxAmount: 97787.61 },
    ],
  },
  {
    id: 1004,
    name: 'BILL/2024/0004',
    invoiceDate: '2024-01-18',
    dueDate: null,
    partnerName: 'Materiales El Constructor',
    partnerRef: '3-101-100004',
    amountUntaxed: 2832743.36,
    amountTax: 367256.64,
    amountTotal: 3200000,
    currency: 'CRC',
    state: 'posted',
    reference: 'MAT-20240118',
    invoiceOrigin: null,
    moveType: 'in_invoice',
    companyName: 'NVT Construcción SA',
    journalName: 'Vendor Bills',
    invoiceLines: [
      { id: 6, name: 'Acero estructural lote 3', quantity: 20, priceUnit: 141637.17, priceSubtotal: 2832743.36, taxAmount: 367256.64 },
    ],
  },
  {
    id: 1005,
    name: 'BILL/2024/0005',
    invoiceDate: '2024-01-20',
    dueDate: '2024-02-20',
    partnerName: 'AWS Cloud Services',
    partnerRef: null,
    amountUntaxed: 4867.26,
    amountTax: 632.74,
    amountTotal: 5500,
    currency: 'USD',
    state: 'posted',
    reference: 'AWS-INV-2024-01',
    invoiceOrigin: null,
    moveType: 'in_invoice',
    companyName: 'NVT Construcción SA',
    journalName: 'Vendor Bills',
    invoiceLines: [
      { id: 7, name: 'EC2 instances - enero 2024', quantity: 1, priceUnit: 3200, priceSubtotal: 3200, taxAmount: 416 },
      { id: 8, name: 'S3 storage & data transfer', quantity: 1, priceUnit: 1667.26, priceSubtotal: 1667.26, taxAmount: 216.74 },
    ],
  },
];

class MockOdooAdapter {
  async search(params: OdooSearchParams): Promise<OdooInvoice[]> {
    await new Promise((r) => setTimeout(r, 300)); // simulate latency
    let results = [...MOCK_INVOICES];

    if (params.dateFrom) results = results.filter((i) => i.invoiceDate >= params.dateFrom!);
    if (params.dateTo) results = results.filter((i) => i.invoiceDate <= params.dateTo!);
    if (params.partner) results = results.filter((i) => i.partnerName.toLowerCase().includes(params.partner!.toLowerCase()));
    if (params.state) results = results.filter((i) => i.state === params.state);
    if (params.amountMin != null) results = results.filter((i) => i.amountTotal >= params.amountMin!);
    if (params.amountMax != null) results = results.filter((i) => i.amountTotal <= params.amountMax!);
    if (params.reference) results = results.filter((i) => i.reference?.includes(params.reference!) || i.name.includes(params.reference!));

    const offset = params.offset ?? 0;
    const limit = params.limit ?? 20;
    return results.slice(offset, offset + limit);
  }

  async getById(id: number): Promise<OdooInvoice | null> {
    await new Promise((r) => setTimeout(r, 200));
    return MOCK_INVOICES.find((i) => i.id === id) ?? null;
  }

  async testConnection(): Promise<boolean> {
    return true;
  }
}

// ── Real Odoo XML-RPC Adapter ─────────────────────────────────
// Uses OdooXmlRpcClient internally.
// Reads credentials from env vars (ODOO_URL, ODOO_DB, ODOO_USER, ODOO_PASSWORD).
// For API Key auth: set ODOO_PASSWORD to the API key value.

class RealOdooAdapter {
  private getClient() {
    const missing = (['ODOO_URL', 'ODOO_DB', 'ODOO_USER', 'ODOO_PASSWORD'] as const)
      .filter((k) => !process.env[k]);

    if (missing.length > 0) {
      throw new Error(
        `Faltan variables de entorno para Odoo: ${missing.join(', ')}. ` +
        'Configúrelas en el archivo .env y reinicie el servidor.'
      );
    }

    // Dynamic import to avoid loading xmlrpc in mock mode
    const { OdooXmlRpcClient } = require('./xmlrpc-client') as typeof import('./xmlrpc-client');
    return new OdooXmlRpcClient({
      url:      process.env.ODOO_URL!,
      db:       process.env.ODOO_DB!,
      user:     process.env.ODOO_USER!,
      password: process.env.ODOO_PASSWORD!,
    });
  }

  async search(params: OdooSearchParams): Promise<OdooInvoice[]> {
    return this.getClient().search(params);
  }

  async getById(id: number): Promise<OdooInvoice | null> {
    return this.getClient().getById(id);
  }

  async testConnection(): Promise<boolean> {
    const result = await this.getClient().testConnection();
    return result.success;
  }
}

// ── Export singleton based on env ────────────────────────────
// ODOO_MODE=live → real XML-RPC connection
// ODOO_MODE=mock (default) → static demo data
export const odooClient: MockOdooAdapter | RealOdooAdapter =
  process.env.ODOO_MODE === 'live'
    ? new RealOdooAdapter()
    : new MockOdooAdapter();
