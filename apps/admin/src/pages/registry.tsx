import type { ReactElement } from 'react'
import { isListKind } from '@sbi/shared'
import type { MenuKind } from '@/layout/menu'
import { ListPage } from './list/ListPage'
import { AboutPage } from './about/AboutPage'
import { SettingsPage } from './settings/SettingsPage'

/**
 * Real pages by menu kind. The six list kinds share one ListPage; the two singletons
 * (settings, about) each have their own screen.
 */
export function pageFor(kind: MenuKind): ReactElement {
  if (isListKind(kind)) return <ListPage kind={kind} />
  return kind === 'settings' ? <SettingsPage /> : <AboutPage />
}
