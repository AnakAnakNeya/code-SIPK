import {
  LayoutDashboard,
  Building2,
  Package,
  FileCheck,
  ShoppingBag,
  Users,
  ShieldCheck,
  KeyRound,
} from 'lucide-react';

// Grup menu mengikuti desain UI: MENU UTAMA dan TATA KELOLA.
export const GROUPS = {
  UTAMA: 'Menu Utama',
  LAYANAN: 'Layanan & Komunitas',
  TATA_KELOLA: 'Tata Kelola',
};

export const MENUS_BY_ROLE = {
  // =====================================================
  // PELAKU UMKM
  // =====================================================
  umkm: [
    {
      label: 'Dasbor',
      path: '/umkm/dasbor',
      icon: LayoutDashboard,
      enabled: true,
      group: GROUPS.UTAMA,
    },
    {
      label: 'Profil Usaha & Legalitas',
      path: '/umkm/profil',
      icon: Building2,
      enabled: true,
      group: GROUPS.UTAMA,
    },
    {
      label: 'Produk Saya',
      path: '/umkm/produk',
      icon: Package,
      enabled: true,
      group: GROUPS.UTAMA,
    },
    {
      label: 'Katalog Publik',
      path: '/katalog',
      icon: ShoppingBag,
      enabled: true,
      group: GROUPS.UTAMA,
    },
  ],

  // =====================================================
  // STAF DINAS
  // =====================================================
  staf: [
    {
      label: 'Dasbor Dinas',
      path: '/dinas/dasbor',
      icon: LayoutDashboard,
      enabled: true,
      group: GROUPS.UTAMA,
    },
    {
      label: 'Antrean Kurasi',
      path: '/dinas/kurasi',
      icon: FileCheck,
      enabled: true,
      group: GROUPS.UTAMA,
    },
    {
      label: 'Direktori UMKM',
      path: '/dinas/umkm',
      icon: Users,
      enabled: true,
      group: GROUPS.UTAMA,
    },
    {
      label: 'Katalog Publik',
      path: '/katalog',
      icon: ShoppingBag,
      enabled: true,
      group: GROUPS.UTAMA,
    },
  ],

  // =====================================================
  // KEPALA BIDANG UMKM
  // =====================================================
  kabid: [
    {
      label: 'Dasbor Analitik',
      path: '/dinas/dasbor',
      icon: LayoutDashboard,
      enabled: true,
      group: GROUPS.UTAMA,
    },
    {
      label: 'Persetujuan Kurasi',
      path: '/dinas/kurasi',
      icon: ShieldCheck,
      enabled: true,
      group: GROUPS.UTAMA,
    },
    {
      label: 'Direktori UMKM',
      path: '/dinas/umkm',
      icon: Users,
      enabled: true,
      group: GROUPS.UTAMA,
    },
    {
      label: 'Katalog Publik',
      path: '/katalog',
      icon: ShoppingBag,
      enabled: true,
      group: GROUPS.UTAMA,
    },
    {
      label: 'Manajemen Akun & Audit',
      path: '/dinas/akun',
      icon: KeyRound,
      enabled: true,
      group: GROUPS.TATA_KELOLA,
    },
  ],
};
