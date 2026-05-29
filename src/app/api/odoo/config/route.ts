// src/app/api/odoo/config/route.ts
// GET  → returns current Odoo connection status (from env vars, masked)
// POST → tests a connection with provided credentials (does NOT save them)
//        To make the connection permanent, set env vars in .env

import { NextRequest } from 'next/server';
import { requireSession } from '@/lib/auth';
import { ok, handleError } from '@/lib/api-response';

// GET /api/odoo/config — current status
export async function GET(_req: NextRequest) {
  try {
    await requireSession();

    const mode = process.env.ODOO_MODE ?? 'mock';
    const configured = !!(
      process.env.ODOO_URL &&
      process.env.ODOO_DB &&
      process.env.ODOO_USER &&
      process.env.ODOO_PASSWORD
    );

    if (mode !== 'live' || !configured) {
      return ok({
        mode,
        configured: false,
        status: mode === 'mock' ? 'mock' : 'not_configured',
        message: mode === 'mock'
          ? 'Modo demo activo. Configure ODOO_MODE=live y credenciales en .env para conectar.'
          : 'Faltan credenciales. Configure ODOO_URL, ODOO_DB, ODOO_USER, ODOO_PASSWORD en .env',
      });
    }

    // Check live connection
    const { OdooXmlRpcClient } = await import('@/lib/odoo/xmlrpc-client');
    const client = new OdooXmlRpcClient({
      url:      process.env.ODOO_URL!,
      db:       process.env.ODOO_DB!,
      user:     process.env.ODOO_USER!,
      password: process.env.ODOO_PASSWORD!,
    });

    const result = await client.testConnection();

    return ok({
      mode: 'live',
      configured: true,
      status: result.success ? 'connected' : 'error',
      url: maskUrl(process.env.ODOO_URL!),
      db: process.env.ODOO_DB,
      user: process.env.ODOO_USER,
      version: result.version,
      error: result.error,
    });
  } catch (error) {
    return handleError(error);
  }
}

// POST /api/odoo/config — test arbitrary credentials (no save)
export async function POST(req: NextRequest) {
  try {
    await requireSession();

    const body = await req.json();
    const { url, db, user, password } = body as {
      url: string;
      db: string;
      user: string;
      password: string;
    };

    if (!url || !db || !user || !password) {
      return handleError(new Error('Todos los campos son requeridos: url, db, user, password'));
    }

    const { OdooXmlRpcClient } = await import('@/lib/odoo/xmlrpc-client');
    const client = new OdooXmlRpcClient({ url, db, user, password });
    const result = await client.testConnection();

    if (result.success) {
      const serverVersion = (result.version as any)?.server_version ?? 'desconocida';
      return ok({
        success: true,
        uid: result.uid,
        serverVersion,
        message: `Conexión exitosa. Odoo versión ${serverVersion}. UID de usuario: ${result.uid}`,
        instructions: [
          'Para hacer esta conexión permanente, agregue en su archivo .env:',
          `ODOO_MODE=live`,
          `ODOO_URL=${url}`,
          `ODOO_DB=${db}`,
          `ODOO_USER=${user}`,
          `ODOO_PASSWORD=<su_api_key_o_contraseña>`,
          'Luego reinicie el servidor con: npm run dev',
        ],
      });
    } else {
      return ok({
        success: false,
        error: result.error,
        message: `Error de conexión: ${result.error}`,
      });
    }
  } catch (error) {
    return handleError(error);
  }
}

function maskUrl(url: string): string {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.hostname}`;
  } catch {
    return url.substring(0, 30) + '...';
  }
}
