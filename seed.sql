-- ============================================================
-- SEED MANUAL - FacturaERP
-- Ejecutar en Prisma Studio o directamente en PostgreSQL
-- ============================================================

-- Empresa
INSERT INTO companies (id, name, "taxId", currency, "isActive", "createdAt", "updatedAt")
VALUES (
  'comp-demo-0001',
  'Empresa Demo CR S.A.',
  '3-101-000001',
  'CRC',
  true,
  NOW(), NOW()
) ON CONFLICT ("taxId") DO NOTHING;

-- Roles
INSERT INTO roles (id, name, description, permissions, "isActive", "createdAt")
VALUES
(
  'role-admin-001',
  'ADMIN',
  'Administrador del sistema',
  '{"invoices":["create","read","update","delete","approve","post"],"catalogs":["create","read","update","delete"],"reports":["read","export"],"users":["create","read","update","delete"],"ocr":["process","read","confirm"],"odoo_sync":["read","import","configure"],"card_import":["upload","read","confirm","export"]}',
  true,
  NOW()
),
(
  'role-accountant-001',
  'ACCOUNTANT',
  'Contador / Registrador',
  '{"invoices":["create","read","update"],"catalogs":["read"],"reports":["read","export"],"ocr":["process","read","confirm"],"odoo_sync":["read","import"],"card_import":["upload","read","confirm","export"]}',
  true,
  NOW()
),
(
  'role-approver-001',
  'APPROVER',
  'Aprobador de facturas',
  '{"invoices":["read","approve"],"catalogs":["read"],"reports":["read"]}',
  true,
  NOW()
)
ON CONFLICT (name) DO NOTHING;

-- Usuarios
-- Contraseña: Admin1234!  (hash bcrypt)
INSERT INTO users (id, "companyId", "roleId", name, email, "passwordHash", "isActive", "createdAt", "updatedAt")
VALUES
(
  'user-admin-0001',
  'comp-demo-0001',
  'role-admin-001',
  'Admin Demo',
  'admin@demo.com',
  '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
  true,
  NOW(), NOW()
),
(
  'user-conta-0001',
  'comp-demo-0001',
  'role-accountant-001',
  'Ana Vargas',
  'contador@demo.com',
  '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
  true,
  NOW(), NOW()
)
ON CONFLICT (email) DO NOTHING;

-- Proveedores
INSERT INTO suppliers (id, "companyId", code, name, "taxId", "isActive", "createdAt", "updatedAt")
VALUES
  ('P001','comp-demo-0001','P001','Constructora Hernández S.A.','3-101-100001',true,NOW(),NOW()),
  ('P002','comp-demo-0001','P002','Importaciones Tech CR','3-101-100002',true,NOW(),NOW()),
  ('P003','comp-demo-0001','P003','Servicios Legales Mora & Asociados','3-101-100003',true,NOW(),NOW()),
  ('P004','comp-demo-0001','P004','Materiales El Constructor','3-101-100004',true,NOW(),NOW()),
  ('P005','comp-demo-0001','P005','AWS Cloud Services','3-101-100005',true,NOW(),NOW())
ON CONFLICT (id) DO NOTHING;

-- Vendedores
INSERT INTO vendors (id, "companyId", code, name, "isActive", "createdAt")
VALUES
  ('V001','comp-demo-0001','V001','Juan Robles',true,NOW()),
  ('V002','comp-demo-0001','V002','Ana Vargas',true,NOW()),
  ('V003','comp-demo-0001','V003','Pedro Jiménez',true,NOW()),
  ('V004','comp-demo-0001','V004','María Solano',true,NOW()),
  ('V005','comp-demo-0001','V005','Carlos Méndez',true,NOW())
ON CONFLICT (id) DO NOTHING;

-- Líneas de negocio
INSERT INTO business_lines (id, "companyId", code, name, "isActive", "createdAt")
VALUES
  ('BL01','comp-demo-0001','BL01','Construcción',true,NOW()),
  ('BL02','comp-demo-0001','BL02','Retail',true,NOW()),
  ('BL03','comp-demo-0001','BL03','Tecnología',true,NOW()),
  ('BL04','comp-demo-0001','BL04','Legal',true,NOW()),
  ('BL05','comp-demo-0001','BL05','Administración',true,NOW())
ON CONFLICT (id) DO NOTHING;

-- Proyectos
INSERT INTO projects (id, "companyId", code, name, budget, "isActive", "createdAt")
VALUES
  ('PRY001','comp-demo-0001','PRY-001','Centro Comercial GAM',50000000,true,NOW()),
  ('PRY002','comp-demo-0001','PRY-002','Plataforma Digital',20000000,true,NOW()),
  ('PRY003','comp-demo-0001','PRY-003','Zona Norte Hub',15000000,true,NOW()),
  ('PRY004','comp-demo-0001','PRY-004','Retail Liberia',10000000,true,NOW())
ON CONFLICT (id) DO NOTHING;

-- Zonas
INSERT INTO zones (id, "companyId", code, name, "isActive", "createdAt")
VALUES
  ('Z001','comp-demo-0001','Z001','GAM',true,NOW()),
  ('Z002','comp-demo-0001','Z002','Zona Norte',true,NOW()),
  ('Z003','comp-demo-0001','Z003','Zona Pacífico',true,NOW()),
  ('Z004','comp-demo-0001','Z004','Zona Sur',true,NOW()),
  ('Z005','comp-demo-0001','Z005','San José',true,NOW())
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- FACTURAS DE EJEMPLO
-- ============================================================

INSERT INTO invoices (
  id, "companyId", "invoiceNumber", "supplierId",
  "invoiceDate", currency, "exchangeRate",
  subtotal, "taxAmount", total,
  status, "sourceSystem",
  "createdById", "createdAt", "updatedAt"
) VALUES
(
  'inv-demo-001','comp-demo-0001','FE-001-0001234','P001',
  '2024-01-08','CRC',1,
  2168141.59, 281858.41, 2450000,
  'APPROVED','MANUAL',
  'user-admin-0001',NOW(),NOW()
),
(
  'inv-demo-002','comp-demo-0001','TK-2024-0088','P002',
  '2024-01-12','USD',1,
  16372.57, 2127.43, 18500,
  'APPROVED','ODOO',
  'user-conta-0001',NOW(),NOW()
),
(
  'inv-demo-003','comp-demo-0001','FE-003-0000567','P003',
  '2024-01-15','CRC',1,
  752212.39, 97787.61, 850000,
  'PENDING_APPROVAL','MANUAL',
  'user-conta-0001',NOW(),NOW()
),
(
  'inv-demo-004','comp-demo-0001','MAT-20240118','P004',
  '2024-01-18','CRC',1,
  2832743.36, 367256.64, 3200000,
  'PENDING_APPROVAL','OCR',
  'user-conta-0001',NOW(),NOW()
),
(
  'inv-demo-005','comp-demo-0001','AWS-INV-2024-01','P005',
  '2024-01-20','USD',1,
  4867.26, 632.74, 5500,
  'DRAFT','ODOO',
  'user-conta-0001',NOW(),NOW()
),
(
  'inv-demo-006','comp-demo-0001','FE-001-0009999','P001',
  '2024-01-25','CRC',1,
  4513274.34, 586725.66, 5100000,
  'POSTED','MANUAL',
  'user-admin-0001',NOW(),NOW()
)
ON CONFLICT (id) DO NOTHING;

-- Distribuciones de facturas
INSERT INTO invoice_distributions (
  id, "invoiceId",
  "vendorId", "businessLineId", "projectId", "zoneId",
  percentage, amount, "amountUsd",
  "assignmentSource", "createdAt"
) VALUES
-- Factura 001 → 40% GAM Construcción / 60% Retail Liberia
('dist-001-a','inv-demo-001','V001','BL01','PRY001','Z001', 40, 980000,   980000,   'MANUAL', NOW()),
('dist-001-b','inv-demo-001','V003','BL02','PRY004','Z002', 60, 1470000,  1470000,  'MANUAL', NOW()),
-- Factura 002 → 100% Tecnología Plataforma Digital
('dist-002-a','inv-demo-002','V002','BL03','PRY002','Z005',100, 18500,    18500,    'MANUAL', NOW()),
-- Factura 003 → 100% Legal
('dist-003-a','inv-demo-003','V004','BL04','PRY001','Z001',100, 850000,   850000,   'MANUAL', NOW()),
-- Factura 004 → 50/50
('dist-004-a','inv-demo-004','V001','BL01','PRY001','Z001', 50, 1600000,  1600000,  'OCR_SUGGESTED', NOW()),
('dist-004-b','inv-demo-004','V003','BL01','PRY003','Z002', 50, 1600000,  1600000,  'OCR_SUGGESTED', NOW()),
-- Factura 005 → 100% Tecnología
('dist-005-a','inv-demo-005','V002','BL03','PRY002','Z005',100, 5500,     5500,     'MANUAL', NOW()),
-- Factura 006 → 3 líneas
('dist-006-a','inv-demo-006','V001','BL01','PRY001','Z001', 60, 3060000,  3060000,  'MANUAL', NOW()),
('dist-006-b','inv-demo-006','V003','BL02','PRY004','Z003', 25, 1275000,  1275000,  'MANUAL', NOW()),
('dist-006-c','inv-demo-006','V005','BL05','PRY003','Z002', 15,  765000,   765000,  'MANUAL', NOW())
ON CONFLICT (id) DO NOTHING;

-- Auditoría básica
INSERT INTO invoice_audit (id, "invoiceId", "userId", action, "newData", "createdAt")
VALUES
  (gen_random_uuid(),'inv-demo-001','user-admin-0001','CREATED', '{"status":"DRAFT"}', NOW() - INTERVAL '2 days'),
  (gen_random_uuid(),'inv-demo-001','user-conta-0001','STATUS_CHANGED','{"oldStatus":"DRAFT","newStatus":"PENDING_APPROVAL"}', NOW() - INTERVAL '1 day'),
  (gen_random_uuid(),'inv-demo-001','user-admin-0001','APPROVED','{"status":"APPROVED"}', NOW() - INTERVAL '12 hours'),
  (gen_random_uuid(),'inv-demo-002','user-conta-0001','ODOO_IMPORTED','{"odooName":"BILL/2024/0002"}', NOW() - INTERVAL '3 days'),
  (gen_random_uuid(),'inv-demo-004','user-conta-0001','OCR_CONFIRMED','{"engine":"mock","fields":4}', NOW() - INTERVAL '1 day'),
  (gen_random_uuid(),'inv-demo-006','user-admin-0001','POSTED','{"status":"POSTED"}', NOW() - INTERVAL '5 days')
ON CONFLICT DO NOTHING;

-- ============================================================
-- VERIFICACIÓN FINAL
-- ============================================================
SELECT 'companies' as tabla, COUNT(*) as registros FROM companies
UNION ALL SELECT 'roles',      COUNT(*) FROM roles
UNION ALL SELECT 'users',      COUNT(*) FROM users
UNION ALL SELECT 'suppliers',  COUNT(*) FROM suppliers
UNION ALL SELECT 'vendors',    COUNT(*) FROM vendors
UNION ALL SELECT 'projects',   COUNT(*) FROM projects
UNION ALL SELECT 'zones',      COUNT(*) FROM zones
UNION ALL SELECT 'business_lines', COUNT(*) FROM business_lines
UNION ALL SELECT 'invoices',   COUNT(*) FROM invoices
UNION ALL SELECT 'invoice_distributions', COUNT(*) FROM invoice_distributions
UNION ALL SELECT 'invoice_audit', COUNT(*) FROM invoice_audit;