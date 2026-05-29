// prisma/seed.ts
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Company
  const company = await prisma.company.upsert({
    where: { taxId: '3-101-000001' },
    update: {},
    create: {
      name: 'Empresa Demo CR S.A.',
      taxId: '3-101-000001',
      currency: 'CRC',
    },
  });

  // Roles
  const adminRole = await prisma.role.upsert({
    where: { name: 'ADMIN' },
    update: {},
    create: {
      name: 'ADMIN',
      description: 'Administrador del sistema',
      permissions: {
        invoices: ['create', 'read', 'update', 'delete', 'approve', 'post'],
        catalogs: ['create', 'read', 'update', 'delete'],
        reports: ['read', 'export'],
        users: ['create', 'read', 'update', 'delete'],
        ocr: ['process', 'read', 'confirm'],
        odoo_sync: ['read', 'import', 'configure'],
        card_import: ['upload', 'read', 'confirm', 'export'],
      },
    },
  });

  const accountantRole = await prisma.role.upsert({
    where: { name: 'ACCOUNTANT' },
    update: {},
    create: {
      name: 'ACCOUNTANT',
      description: 'Contador / Registrador',
      permissions: {
        invoices: ['create', 'read', 'update'],
        catalogs: ['read'],
        reports: ['read', 'export'],
        ocr: ['process', 'read', 'confirm'],
        odoo_sync: ['read', 'import'],
        card_import: ['upload', 'read', 'confirm', 'export'],
      },
    },
  });

  // Users
  const hash = await bcrypt.hash('Admin1234!', 10);
  await prisma.user.upsert({
    where: { email: 'admin@demo.com' },
    update: {},
    create: {
      companyId: company.id,
      roleId: adminRole.id,
      name: 'Admin Demo',
      email: 'admin@demo.com',
      passwordHash: hash,
    },
  });

  await prisma.user.upsert({
    where: { email: 'contador@demo.com' },
    update: {},
    create: {
      companyId: company.id,
      roleId: accountantRole.id,
      name: 'Ana Vargas',
      email: 'contador@demo.com',
      passwordHash: await bcrypt.hash('Conta1234!', 10),
    },
  });

  // Suppliers
  const suppliers = [
    { code: 'P001', name: 'Constructora Hernández S.A.', taxId: '3-101-100001' },
    { code: 'P002', name: 'Importaciones Tech CR', taxId: '3-101-100002' },
    { code: 'P003', name: 'Servicios Legales Mora & Asociados', taxId: '3-101-100003' },
    { code: 'P004', name: 'Materiales El Constructor', taxId: '3-101-100004' },
    { code: 'P005', name: 'AWS Cloud Services', taxId: '3-101-100005' },
  ];
  for (const s of suppliers) {
    await prisma.supplier.upsert({
      where: { id: s.code },
      update: {},
      create: { ...s, companyId: company.id, id: s.code },
    });
  }

  // Vendors
  const vendors = ['Juan Robles', 'Ana Vargas', 'Pedro Jiménez', 'María Solano', 'Carlos Méndez'];
  for (let i = 0; i < vendors.length; i++) {
    await prisma.vendor.upsert({
      where: { id: `V00${i + 1}` },
      update: {},
      create: { id: `V00${i + 1}`, companyId: company.id, code: `V00${i + 1}`, name: vendors[i] },
    });
  }

  // Business Lines
  const lines = ['Construcción', 'Retail', 'Tecnología', 'Legal', 'Administración'];
  for (let i = 0; i < lines.length; i++) {
    await prisma.businessLine.upsert({
      where: { id: `BL0${i + 1}` },
      update: {},
      create: { id: `BL0${i + 1}`, companyId: company.id, code: `BL0${i + 1}`, name: lines[i] },
    });
  }

  // Projects
  const projects = [
    { id: 'PRY001', code: 'PRY-001', name: 'Centro Comercial GAM', budget: 50000000 },
    { id: 'PRY002', code: 'PRY-002', name: 'Plataforma Digital', budget: 20000000 },
    { id: 'PRY003', code: 'PRY-003', name: 'Zona Norte Hub', budget: 15000000 },
    { id: 'PRY004', code: 'PRY-004', name: 'Retail Liberia', budget: 10000000 },
  ];
  for (const p of projects) {
    await prisma.project.upsert({
      where: { id: p.id },
      update: {},
      create: { ...p, companyId: company.id },
    });
  }

  // Zones
  const zones = ['GAM', 'Zona Norte', 'Zona Pacífico', 'Zona Sur', 'San José'];
  for (let i = 0; i < zones.length; i++) {
    await prisma.zone.upsert({
      where: { id: `Z00${i + 1}` },
      update: {},
      create: { id: `Z00${i + 1}`, companyId: company.id, code: `Z00${i + 1}`, name: zones[i] },
    });
  }

  // Sample invoices
  const admin = await prisma.user.findUnique({ where: { email: 'admin@demo.com' } });
  const sampleInvoice = await prisma.invoice.upsert({
    where: { id: 'INV-DEMO-001' },
    update: {},
    create: {
      id: 'INV-DEMO-001',
      companyId: company.id,
      invoiceNumber: 'FE-001-0001234',
      supplierId: 'P001',
      invoiceDate: new Date('2024-01-08'),
      currency: 'CRC',
      exchangeRate: 1,
      subtotal: 2168141.59,
      taxAmount: 281858.41,
      total: 2450000,
      status: 'APPROVED',
      sourceSystem: 'MANUAL',
      createdById: admin!.id,
      approvedById: admin!.id,
      approvedAt: new Date('2024-01-09'),
    },
  });

  await prisma.invoiceDistribution.deleteMany({ where: { invoiceId: 'INV-DEMO-001' } });
  await prisma.invoiceDistribution.createMany({
    data: [
      {
        invoiceId: 'INV-DEMO-001',
        vendorId: 'V001',
        businessLineId: 'BL01',
        projectId: 'PRY001',
        zoneId: 'Z001',
        percentage: 40,
        amount: 980000,
        amountUsd: 980000,
        assignmentSource: 'MANUAL',
      },
      {
        invoiceId: 'INV-DEMO-001',
        vendorId: 'V003',
        businessLineId: 'BL02',
        projectId: 'PRY004',
        zoneId: 'Z002',
        percentage: 60,
        amount: 1470000,
        amountUsd: 1470000,
        assignmentSource: 'MANUAL',
      },
    ],
  });

  console.log('✅ Seed complete');
  console.log('');
  console.log('📧 Login: admin@demo.com / Admin1234!');
  console.log('📧 Login: contador@demo.com / Conta1234!');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
