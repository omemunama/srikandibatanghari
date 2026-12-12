import type { ReactElement } from 'react'
import { menuItems, type MenuKind } from '@/layout/menu'
import { PlaceholderPage } from './Placeholder'

/**
 * Real pages by menu kind. Tasks 13-15 add entries here, e.g. `services: <ListPage kind="services" />`;
 * any kind without an entry renders the "Segera hadir" placeholder.
 */
const pages: Partial<Record<MenuKind, ReactElement>> = {}

export function pageFor(kind: MenuKind): ReactElement {
  return pages[kind] ?? <PlaceholderPage title={menuItems.find((m) => m.kind === kind)!.label} />
}
