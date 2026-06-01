// src/app/dashboard/layout.tsx
'use client';
import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';

const NAV = [
  { section: 'PRINCIPAL' },
  { id: 'dashboard', href: '/dashboard', icon: '📊', label: 'Dashboard' },
  { id: 'invoices', href: '/dashboard/invoices', icon: '🧾', label: 'Facturas' },
  { id: 'ocr', href: '/dashboard/ocr', icon: '🔍', label: 'Leer Factura (OCR)' },
  { id: 'odoo', href: '/dashboard/odoo', icon: '🔗', label: 'Importar de Odoo' },
  { id: 'cards', href: '/dashboard/cards', icon: '💳', label: 'Tarjetas Corporativas' },
  { section: 'CATÁLOGOS' },
  { id: 'suppliers', href: '/dashboard/catalogs/suppliers', icon: '🏢', label: 'Proveedores' },
  { id: 'projects', href: '/dashboard/catalogs/projects', icon: '📁', label: 'Proyectos' },
  { id: 'vendors', href: '/dashboard/catalogs/vendors', icon: '👤', label: 'Vendedores' },
  { id: 'zones', href: '/dashboard/catalogs/zones', icon: '📍', label: 'Zonas' },
  { id: 'lines', href: '/dashboard/catalogs/lines', icon: '📌', label: 'Líneas de Negocio' },
  { section: 'ANÁLISIS' },
  { id: 'reports', href: '/dashboard/reports', icon: '📈', label: 'Reportes' },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<{ name: string; role: string; company: string } | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem('user');
    if (!stored) { router.push('/login'); return; }
    setUser(JSON.parse(stored));
  }, [router]);

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    localStorage.removeItem('user');
    router.push('/login');
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900">
        <div className="text-white/50 text-sm">Cargando...</div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#F4F6FA]">
      {/* Sidebar */}
      <aside className="w-56 min-w-56 bg-[#0D1117] flex flex-col overflow-y-auto">
        {/* Logo */}
        <div className="flex items-center gap-2.5 px-4 py-5 border-b border-white/8">
          <Image
  src="/logo-novisys.png"
  alt="NOVISYS"
  width={40}
  height={40}
  className="flex-shrink-0"
/>

<div>
  <div className="text-white font-bold text-sm leading-tight">
    NOVISYS
  </div>
  <div className="text-white/50 text-[10px]">
    Smart Systems. Better Business.
  </div>
</div>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-2" role="navigation" aria-label="Main navigation">
          {NAV.map((item, i) => {
            if ('section' in item) {
              return (
                <div key={i} className="px-4 pt-5 pb-1 text-[10px] font-bold text-white/25 tracking-widest uppercase">
                  {item.section}
                </div>
              );
            }
            const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));
            return (
              <Link key={item.id} href={item.href}
                className={`sidebar-item ${isActive ? 'active' : ''}`}
                aria-current={isActive ? 'page' : undefined}>
                <span className="text-base">{item.icon}</span>
                <span className="text-[13px]">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* User chip */}
        <div className="border-t border-white/8 p-3">
          <div className="flex items-center gap-2 px-2 py-2">
            <div className="w-7 h-7 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
              {user.name[0]}
            </div>
            <div className="flex-1 min-w-0">
            <div className="text-white text-xs font-medium truncate">{user.name}</div>
              <div className="text-white/40 text-[10px] truncate">{user.role}</div>
            </div>
            <button onClick={handleLogout} className="text-white/50 hover:text-white text-sm transition-colors" title="Cerrar sesión" aria-label="Sign out">
              ⬅
            </button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-y-auto">
        {children}
      </main>
    </div>
  );
}
