import { lazy, type ReactElement } from 'react'
import { isListKind } from '@sbi/shared/kinds'
import type { MenuKind } from '@/layout/menu'

const ListPage = lazy(() => import('./list/ListPage').then((m) => ({ default: m.ListPage })))
const AboutPage = lazy(() => import('./about/AboutPage').then((m) => ({ default: m.AboutPage })))
const SettingsPage = lazy(() => import('./settings/SettingsPage').then((m) => ({ default: m.SettingsPage })))

/**
 * Real pages by menu kind. The six list kinds share one ListPage; the two singletons
 * (settings, about) each have their own screen.
 */
export function pageFor(kind: MenuKind): ReactElement {
  if (isListKind(kind)) return <ListPage key={kind} kind={kind} />
  return kind === 'settings' ? <SettingsPage /> : <AboutPage />
}
