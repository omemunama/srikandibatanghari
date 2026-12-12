import { and, asc, eq, getTableColumns, sql, type Column, type SQL } from 'drizzle-orm'
import { alias, type AnySQLiteColumn, type SQLiteTable } from 'drizzle-orm/sqlite-core'
import { localize, type Locale } from '@sbi/shared'
import type { Db } from './db'
import * as t from './schema'
import type { LegalDoc, SocialLinks } from './schema'

export type MediaRef = {
  id: number
  key: string
  mime: string
  width: number | null
  height: number | null
}

type Localized<Tr> = Omit<Tr, 'entityId' | 'locale'> & { fellBack: boolean }
type Base = { id: number; status: 'draft' | 'published'; sortOrder: number }

export type ServiceView = Base & {
  slug: string
  photo: MediaRef | null
} & Localized<{
    title: string | null
    summary: string | null
    descriptionHtml: string | null
    photoAlt: string | null
    metaTitle: string | null
    metaDescription: string | null
  }>

export type FleetView = Base & {
  category: (typeof t.fleetItem.$inferSelect)['category']
  name: string
  quantity: number | null
  photo: MediaRef | null
} & Localized<{ specs: string | null }>

export type AreaView = Base & {
  name: string
  province: string | null
  kind: (typeof t.serviceArea.$inferSelect)['kind']
}

export type IndustryView = Base & {
  icon: string | null
} & Localized<{ name: string | null; description: string | null }>

export type ClientView = Base & { name: string; logo: MediaRef | null }

export type GalleryView = Base & {
  category: (typeof t.galleryItem.$inferSelect)['category']
  media: MediaRef
} & Localized<{ caption: string | null; alt: string | null }>

export type SettingsView = {
  companyName: string | null
  phone: string | null
  whatsapp: string | null
  email: string | null
  address: string | null
  socialLinks: SocialLinks | null
  logo: MediaRef | null
  og: MediaRef | null
} & Localized<{ tagline: string | null; seoTitle: string | null; seoDescription: string | null }>

export type AboutView = {
  foundedYear: number | null
  photo: MediaRef | null
  legalDocs: LegalDoc[] | null
} & Localized<{
    title: string | null
    bodyHtml: string | null
    vision: string | null
    mission: string | null
    metaTitle: string | null
    metaDescription: string | null
  }>

export type HomeData = {
  settings: SettingsView | null
  services: ServiceView[]
  industries: IndustryView[]
  fleet: FleetView[]
  areas: AreaView[]
  clients: ClientView[]
}

export type PublicServiceOptions = {
  /** Admin preview only. Public rendering must leave this off. */
  includeDrafts?: boolean
}

/**
 * Select columns under unique SQL aliases (`<prefix>__<column>`).
 *
 * Drizzle maps `D1Database.batch()` results from objects keyed by column name,
 * so two joined tables that both have an `id` or `locale` column would overwrite
 * each other there. Unique aliases keep getHome's single batch correct.
 */
function pick<T extends SQLiteTable, K extends keyof T['_']['columns'] & string>(
  prefix: string,
  table: T,
  only?: readonly K[],
) {
  const columns = getTableColumns(table) as Record<string, Column>
  const entries = Object.entries(columns)
    .filter(([key]) => !only || (only as readonly string[]).includes(key))
    .map(([key, column]) => [key, sql`${column}`.mapWith(column).as(`${prefix}__${key}`)])
  return Object.fromEntries(entries) as {
    [P in K]: SQL.Aliased<T['_']['columns'][P]['_']['data']>
  }
}

const mediaFields = ['id', 'key', 'mime', 'width', 'height'] as const

/** A left join that found nothing comes back as an object of nulls. */
function presence<T extends Record<string, unknown>>(row: T, key: keyof T): T | null {
  return row[key] === null ? null : row
}

const toMedia = (row: MediaRef): MediaRef | null => presence(row, 'id')

type TranslationRow = { entityId: number; locale: Locale }

/**
 * Merge the Indonesian and English translation rows that a query joined onto an
 * entity. A missing row behaves like a row with all fields empty.
 */
function localizeJoined<Tr extends TranslationRow>(
  table: SQLiteTable,
  idRow: Tr,
  enRow: Tr,
  locale: Locale,
): Localized<Tr> {
  const blank: Record<string, unknown> = {}
  for (const key of Object.keys(getTableColumns(table))) {
    if (key !== 'entityId' && key !== 'locale') blank[key] = null
  }
  const strip = (row: Tr | null, rowLocale: Locale) => {
    const { entityId: _entityId, locale: _locale, ...fields } = (row ?? blank) as Record<string, unknown>
    return { ...blank, ...fields, locale: rowLocale }
  }
  const rows = [strip(presence(idRow, 'entityId'), 'id')]
  const en = presence(enRow, 'entityId')
  if (en) rows.push(strip(en, 'en'))
  return localize(rows, locale) as unknown as Localized<Tr>
}

function listBase(row: { id: number; status: 'draft' | 'published'; sortOrder: number }): Base {
  return { id: row.id, status: row.status, sortOrder: row.sortOrder }
}

export function createPublicService(db: Db, opts: PublicServiceOptions = {}) {
  const includeDrafts = opts.includeDrafts === true
  const visible = (status: AnySQLiteColumn) => (includeDrafts ? undefined : eq(status, 'published'))

  // Each query is built but not run, so getHome can send them in one db.batch.
  const servicesQuery = (extra?: SQL) => {
    const trId = alias(t.serviceTranslation, 'service_tr_id')
    const trEn = alias(t.serviceTranslation, 'service_tr_en')
    return db
      .select({ row: pick('r', t.service), photo: pick('p', t.media, mediaFields), id: pick('ti', trId), en: pick('te', trEn) })
      .from(t.service)
      .leftJoin(t.media, eq(t.media.id, t.service.photoMediaId))
      .leftJoin(trId, and(eq(trId.entityId, t.service.id), eq(trId.locale, 'id')))
      .leftJoin(trEn, and(eq(trEn.entityId, t.service.id), eq(trEn.locale, 'en')))
      .where(and(visible(t.service.status), extra))
      .orderBy(asc(t.service.sortOrder), asc(t.service.id))
  }
  type ServiceRows = Awaited<ReturnType<ReturnType<typeof servicesQuery>['execute']>>
  const toService = (r: ServiceRows[number], locale: Locale): ServiceView => ({
    ...listBase(r.row),
    slug: r.row.slug,
    photo: toMedia(r.photo),
    ...localizeJoined(t.serviceTranslation, r.id, r.en, locale),
  })

  const fleetQuery = () => {
    const trId = alias(t.fleetItemTranslation, 'fleet_tr_id')
    const trEn = alias(t.fleetItemTranslation, 'fleet_tr_en')
    return db
      .select({ row: pick('r', t.fleetItem), photo: pick('p', t.media, mediaFields), id: pick('ti', trId), en: pick('te', trEn) })
      .from(t.fleetItem)
      .leftJoin(t.media, eq(t.media.id, t.fleetItem.photoMediaId))
      .leftJoin(trId, and(eq(trId.entityId, t.fleetItem.id), eq(trId.locale, 'id')))
      .leftJoin(trEn, and(eq(trEn.entityId, t.fleetItem.id), eq(trEn.locale, 'en')))
      .where(visible(t.fleetItem.status))
      .orderBy(asc(t.fleetItem.sortOrder), asc(t.fleetItem.id))
  }
  const toFleet = (r: Awaited<ReturnType<ReturnType<typeof fleetQuery>['execute']>>[number], locale: Locale): FleetView => ({
    ...listBase(r.row),
    category: r.row.category,
    name: r.row.name,
    quantity: r.row.quantity,
    photo: toMedia(r.photo),
    ...localizeJoined(t.fleetItemTranslation, r.id, r.en, locale),
  })

  const areasQuery = () =>
    db
      .select()
      .from(t.serviceArea)
      .where(visible(t.serviceArea.status))
      .orderBy(asc(t.serviceArea.sortOrder), asc(t.serviceArea.id))
  const toArea = (r: typeof t.serviceArea.$inferSelect): AreaView => ({
    ...listBase(r),
    name: r.name,
    province: r.province,
    kind: r.kind,
  })

  const industriesQuery = () => {
    const trId = alias(t.industryTranslation, 'industry_tr_id')
    const trEn = alias(t.industryTranslation, 'industry_tr_en')
    return db
      .select({ row: pick('r', t.industry), id: pick('ti', trId), en: pick('te', trEn) })
      .from(t.industry)
      .leftJoin(trId, and(eq(trId.entityId, t.industry.id), eq(trId.locale, 'id')))
      .leftJoin(trEn, and(eq(trEn.entityId, t.industry.id), eq(trEn.locale, 'en')))
      .where(visible(t.industry.status))
      .orderBy(asc(t.industry.sortOrder), asc(t.industry.id))
  }
  const toIndustry = (r: Awaited<ReturnType<ReturnType<typeof industriesQuery>['execute']>>[number], locale: Locale): IndustryView => ({
    ...listBase(r.row),
    icon: r.row.icon,
    ...localizeJoined(t.industryTranslation, r.id, r.en, locale),
  })

  const clientsQuery = () =>
    db
      .select({ row: pick('r', t.client), logo: pick('p', t.media, mediaFields) })
      .from(t.client)
      .leftJoin(t.media, eq(t.media.id, t.client.logoMediaId))
      .where(visible(t.client.status))
      .orderBy(asc(t.client.sortOrder), asc(t.client.id))
  const toClient = (r: Awaited<ReturnType<ReturnType<typeof clientsQuery>['execute']>>[number]): ClientView => ({
    ...listBase(r.row),
    name: r.row.name,
    logo: toMedia(r.logo),
  })

  const galleryQuery = () => {
    const trId = alias(t.galleryItemTranslation, 'gallery_tr_id')
    const trEn = alias(t.galleryItemTranslation, 'gallery_tr_en')
    return db
      .select({ row: pick('r', t.galleryItem), media: pick('p', t.media, mediaFields), id: pick('ti', trId), en: pick('te', trEn) })
      .from(t.galleryItem)
      .innerJoin(t.media, eq(t.media.id, t.galleryItem.mediaId))
      .leftJoin(trId, and(eq(trId.entityId, t.galleryItem.id), eq(trId.locale, 'id')))
      .leftJoin(trEn, and(eq(trEn.entityId, t.galleryItem.id), eq(trEn.locale, 'en')))
      .where(visible(t.galleryItem.status))
      .orderBy(asc(t.galleryItem.sortOrder), asc(t.galleryItem.id))
  }
  const toGallery = (r: Awaited<ReturnType<ReturnType<typeof galleryQuery>['execute']>>[number], locale: Locale): GalleryView => ({
    ...listBase(r.row),
    category: r.row.category,
    media: r.media,
    ...localizeJoined(t.galleryItemTranslation, r.id, r.en, locale),
  })

  const settingsQuery = () => {
    const trId = alias(t.settingsTranslation, 'settings_tr_id')
    const trEn = alias(t.settingsTranslation, 'settings_tr_en')
    const logo = alias(t.media, 'settings_logo')
    const og = alias(t.media, 'settings_og')
    return db
      .select({
        row: pick('r', t.settings),
        logo: pick('l', logo, mediaFields),
        og: pick('o', og, mediaFields),
        id: pick('ti', trId),
        en: pick('te', trEn),
      })
      .from(t.settings)
      .leftJoin(logo, eq(logo.id, t.settings.logoMediaId))
      .leftJoin(og, eq(og.id, t.settings.ogMediaId))
      .leftJoin(trId, and(eq(trId.entityId, t.settings.id), eq(trId.locale, 'id')))
      .leftJoin(trEn, and(eq(trEn.entityId, t.settings.id), eq(trEn.locale, 'en')))
      .where(eq(t.settings.id, 1))
      .limit(1)
  }
  const toSettings = (r: Awaited<ReturnType<ReturnType<typeof settingsQuery>['execute']>>[number] | undefined, locale: Locale): SettingsView | null =>
    r
      ? {
          companyName: r.row.companyName,
          phone: r.row.phone,
          whatsapp: r.row.whatsapp,
          email: r.row.email,
          address: r.row.address,
          socialLinks: r.row.socialLinks,
          logo: toMedia(r.logo),
          og: toMedia(r.og),
          ...localizeJoined(t.settingsTranslation, r.id, r.en, locale),
        }
      : null

  const aboutQuery = () => {
    const trId = alias(t.aboutTranslation, 'about_tr_id')
    const trEn = alias(t.aboutTranslation, 'about_tr_en')
    return db
      .select({ row: pick('r', t.about), photo: pick('p', t.media, mediaFields), id: pick('ti', trId), en: pick('te', trEn) })
      .from(t.about)
      .leftJoin(t.media, eq(t.media.id, t.about.photoMediaId))
      .leftJoin(trId, and(eq(trId.entityId, t.about.id), eq(trId.locale, 'id')))
      .leftJoin(trEn, and(eq(trEn.entityId, t.about.id), eq(trEn.locale, 'en')))
      .where(eq(t.about.id, 1))
      .limit(1)
  }

  return {
    async getHome(locale: Locale): Promise<HomeData> {
      // One round trip to D1 for the whole page (spec 4.2).
      const [settingsRows, services, industries, fleet, areas, clients] = await db.batch([
        settingsQuery(),
        servicesQuery(),
        industriesQuery(),
        fleetQuery(),
        areasQuery(),
        clientsQuery(),
      ])
      return {
        settings: toSettings(settingsRows[0], locale),
        services: services.map((r) => toService(r, locale)),
        industries: industries.map((r) => toIndustry(r, locale)),
        fleet: fleet.map((r) => toFleet(r, locale)),
        areas: areas.map(toArea),
        clients: clients.map(toClient),
      }
    },

    async listServices(locale: Locale): Promise<ServiceView[]> {
      return (await servicesQuery()).map((r) => toService(r, locale))
    },

    async getService(slug: string, locale: Locale): Promise<ServiceView | null> {
      const [row] = await servicesQuery(eq(t.service.slug, slug)).limit(1)
      return row ? toService(row, locale) : null
    },

    async listFleet(locale: Locale): Promise<FleetView[]> {
      return (await fleetQuery()).map((r) => toFleet(r, locale))
    },

    async listGallery(locale: Locale): Promise<GalleryView[]> {
      return (await galleryQuery()).map((r) => toGallery(r, locale))
    },

    async getAbout(locale: Locale): Promise<AboutView | null> {
      const [r] = await aboutQuery()
      if (!r) return null
      return {
        foundedYear: r.row.foundedYear,
        photo: toMedia(r.photo),
        legalDocs: r.row.legalDocs,
        ...localizeJoined(t.aboutTranslation, r.id, r.en, locale),
      }
    },

    async getSettings(locale: Locale): Promise<SettingsView | null> {
      const [r] = await settingsQuery()
      return toSettings(r, locale)
    },

    /** Slugs of published services only, even in preview mode: feeds the sitemap. */
    async listPublishedSlugs(): Promise<string[]> {
      const rows = await db
        .select({ slug: t.service.slug })
        .from(t.service)
        .where(eq(t.service.status, 'published'))
        .orderBy(asc(t.service.sortOrder), asc(t.service.id))
      return rows.map((r) => r.slug)
    },
  }
}

export type PublicService = ReturnType<typeof createPublicService>
