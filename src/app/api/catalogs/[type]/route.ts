// src/app/api/catalogs/[type]/route.ts
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession } from '@/lib/auth';
import { ok, created, handleError } from '@/lib/api-response';

const CATALOG_MAP: Record<string, {
  findMany: (cid: string) => Promise<any[]>;
  create: (cid: string, body: any) => Promise<any>;
}> = {
  suppliers: {
    findMany: (cid) => prisma.supplier.findMany({
      where: { companyId: cid, isActive: true },
      orderBy: { name: 'asc' },
    }),
    create: (cid, body) => prisma.supplier.create({
      data: { companyId: cid, name: body.name, taxId: body.taxId, code: body.code, email: body.email },
    }),
  },
  vendors: {
    findMany: (cid) => prisma.vendor.findMany({
      where: { companyId: cid, isActive: true }, orderBy: { name: 'asc' },
    }),
    create: (cid, body) => prisma.vendor.create({
      data: { companyId: cid, name: body.name, code: body.code, email: body.email },
    }),
  },
  projects: {
    findMany: (cid) => prisma.project.findMany({
      where: { companyId: cid, isActive: true }, orderBy: { name: 'asc' },
    }),
    create: (cid, body) => prisma.project.create({
      data: { companyId: cid, name: body.name, code: body.code, description: body.description, budget: body.budget },
    }),
  },
  lines: {
    findMany: (cid) => prisma.businessLine.findMany({
      where: { companyId: cid, isActive: true }, orderBy: { name: 'asc' },
    }),
    create: (cid, body) => prisma.businessLine.create({
      data: { companyId: cid, name: body.name, code: body.code, description: body.description },
    }),
  },
  zones: {
    findMany: (cid) => prisma.zone.findMany({
      where: { companyId: cid, isActive: true }, orderBy: { name: 'asc' },
    }),
    create: (cid, body) => prisma.zone.create({
      data: { companyId: cid, name: body.name, code: body.code, description: body.description },
    }),
  },
};

export async function GET(_req: NextRequest, { params }: { params: { type: string } }) {
  try {
    const session = await requireSession();
    const catalog = CATALOG_MAP[params.type];
    if (!catalog) return handleError(new Error(`Catálogo desconocido: ${params.type}`));
    const data = await catalog.findMany(session.companyId);
    return ok(data);
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(req: NextRequest, { params }: { params: { type: string } }) {
  try {
    const session = await requireSession();
    const catalog = CATALOG_MAP[params.type];
    if (!catalog) return handleError(new Error(`Catálogo desconocido: ${params.type}`));
    const body = await req.json();
    if (!body.name?.trim()) return handleError(new Error('Nombre requerido'));
    const data = await catalog.create(session.companyId, body);
    return created(data);
  } catch (error) {
    return handleError(error);
  }
}
