# FacturaERP — Sistema de Conciliación de Facturas

Sistema empresarial para registro, conciliación multidimensional, OCR, integración Odoo y conciliación de tarjetas corporativas.

---

## Requisitos

- Node.js 18+
- Docker Desktop
- npm 9+

---

## Arranque en 5 pasos

```bash
# 1. Instalar dependencias
npm install

# 2. Levantar PostgreSQL
docker-compose up -d
# Esperar ~10 segundos hasta que postgres esté healthy

# 3. Crear tablas y generar cliente Prisma
npm run db:push

# 4. Poblar datos iniciales
npm run db:seed

# 5. Correr la app
npm run dev
```

Abrir: **http://localhost:3000**

---

## Credenciales demo

| Usuario | Email | Contraseña | Rol |
|---------|-------|------------|-----|
| Admin Demo | admin@demo.com | Admin1234! | ADMIN |
| Ana Vargas | contador@demo.com | Conta1234! | ACCOUNTANT |

---

## Flujos para probar

### 1. Factura manual
1. Login → Nueva Factura → Seleccionar "Ingreso Manual"
2. Completar datos (proveedor, fecha, monto)
3. Asignar distribución analítica (debe sumar 100%)
4. Guardar como borrador → Enviar a aprobación → Aprobar

### 2. OCR (lectura automática)
1. Nueva Factura → Seleccionar "Leer Archivo"
2. Arrastrar un XML de Hacienda CR o PDF de factura
3. Verificar campos extraídos (confianza en %)
4. Confirmar → continúa al wizard con datos pre-llenados

### 3. Importar desde Odoo (modo demo)
1. Sidebar → "Importar de Odoo"
2. Buscar por fecha, proveedor o monto
3. Click "Importar" en cualquier factura
4. Asignar dimensiones analíticas

### 4. Tarjetas corporativas
1. Sidebar → "Tarjetas Corporativas"
2. Descargar el Excel de prueba (ver abajo)
3. Arrastrar el archivo
4. Revisar coincidencias sugeridas (EXACT / PROBABLE / DOUBTFUL)
5. Confirmar matches y asignar proyecto, línea, zona, vendedor

---

## Excel de prueba para tarjetas

Cree un archivo `movimientos.xlsx` con estas columnas:

| Fecha Transaccion | Comercio | Monto | Moneda | Tarjeta | Titular |
|-------------------|----------|-------|--------|---------|---------|
| 08/01/2024 | Constructora Hernandez | 2450000 | CRC | 1234 | Juan Robles |
| 12/01/2024 | Importaciones Tech | 18500 | USD | 5678 | Ana Vargas |
| 18/01/2024 | Materiales Constructor | 3200000 | CRC | 1234 | Juan Robles |

---

## Pruebas unitarias

```bash
npm test
```

Cubre:
- Validador financiero (suma 100%, total = subtotal + IVA, montos positivos)
- Motor de matching (scoring EXACT/PROBABLE/DOUBTFUL, orden de resultados)

---

## Variables de entorno

Ver `.env.example`. Los valores del `.env` por defecto funcionan con Docker local.

Para conectar Odoo real: cambiar `ODOO_MODE=live` y completar `ODOO_URL`, `ODOO_DB`, `ODOO_USER`, `ODOO_PASSWORD`.

Para OCR real: cambiar `OCR_ENGINE=textract` y configurar credenciales AWS.

---

## Estructura del proyecto

```
src/
├── app/
│   ├── api/                  # API Routes (Next.js)
│   │   ├── auth/             # login, logout
│   │   ├── invoices/         # CRUD + status + audit
│   │   ├── ocr/              # process + confirm
│   │   ├── odoo/             # search + import
│   │   ├── cards/            # upload + matches
│   │   ├── catalogs/         # suppliers, vendors, etc.
│   │   └── reports/          # dashboard analytics
│   └── dashboard/            # Pages (Next.js App Router)
│       ├── invoices/         # list + detail + new wizard
│       ├── ocr/              # standalone OCR reader
│       ├── odoo/             # odoo import panel
│       ├── cards/            # card reconciliation
│       ├── catalogs/         # CRUD catalogs
│       └── reports/          # analytics
├── components/
│   ├── ui/                   # shared UI components
│   └── invoices/             # DistributionPanel
└── lib/
    ├── prisma.ts             # DB singleton
    ├── auth.ts               # JWT utils
    ├── audit.ts              # audit logger
    ├── api-response.ts       # response helpers
    ├── validators/           # financial rules
    ├── ocr/                  # OCR engine + XML parser
    ├── odoo/                 # Odoo adapter (mock + real)
    └── matching/             # scoring engine + Excel parser
```

---

## Comandos útiles

```bash
npm run db:studio      # Prisma Studio — explorar BD visualmente
npm run db:seed        # Re-poblar datos de prueba
docker-compose down -v # Borrar BD y empezar limpio
npm run build          # Verificar que compila sin errores
```

---

## Siguiente paso recomendado

1. **Conectar Odoo real**: configurar `ODOO_MODE=live` en `.env`
2. **OCR en producción**: integrar AWS Textract en `src/lib/ocr/engine.ts`
3. **Subida de archivos**: integrar MinIO o S3 en el endpoint de upload
4. **Export Excel**: instalar `exceljs` y crear `GET /api/reports/export`
5. **Deploy**: agregar `docker-compose.prod.yml` con Nginx + SSL
