import type { ListKind, SingletonKind } from '@sbi/shared'

/**
 * Single registry of admin menus (spec 5.1), in sidebar order. `kind` is the content type
 * from @sbi/shared and doubles as the /api/admin/:kind segment. Tasks 13-15 attach real
 * pages in pages/registry.tsx; nothing else needs to change to add a route.
 * Slugs must not contain a dot: the Worker answers dotted /admin/* paths with 404, not the SPA.
 */
export type MenuKind = SingletonKind | ListKind

export type MenuItem = { kind: MenuKind; path: string; label: string }

export const menuItems: readonly MenuItem[] = [
  { kind: 'settings', path: 'pengaturan', label: 'Pengaturan Perusahaan' },
  { kind: 'services', path: 'layanan', label: 'Layanan' },
  { kind: 'fleet', path: 'armada', label: 'Armada' },
  { kind: 'areas', path: 'area-layanan', label: 'Area Layanan' },
  { kind: 'industries', path: 'industri', label: 'Industri yang Dilayani' },
  { kind: 'clients', path: 'klien', label: 'Klien' },
  { kind: 'gallery', path: 'galeri', label: 'Galeri' },
  { kind: 'about', path: 'tentang', label: 'Halaman Tentang Kami' },
]

export const defaultMenuPath = menuItems[0].path
