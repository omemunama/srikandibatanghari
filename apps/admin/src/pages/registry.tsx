import type { ReactElement } from 'react'
import { isListKind } from '@sbi/shared'
import { menuItems, type MenuKind } from '@/layout/menu'
import { ListPage } from './list/ListPage'
import { PlaceholderPage } from './Placeholder'

/**
 * Real pages by menu kind. The six list kinds share one ListPage; the singletons
 * (settings, about) keep the placeholder until Task 14.
 */
export function pageFor(kind: MenuKind): ReactElement {
  if (isListKind(kind)) return <ListPage kind={kind} />
  return <PlaceholderPage title={menuItems.find((m) => m.kind === kind)!.label} />
}
