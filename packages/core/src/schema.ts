import { sql } from 'drizzle-orm'
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core'
import {
  areaKinds,
  fleetCategories,
  galleryCategories,
  type Locale,
  type Status,
} from '@sbi/shared'

const statuses = ['draft', 'published'] as const satisfies readonly Status[]
const locales = ['id', 'en'] as const satisfies readonly Locale[]

export type SocialLinks = Partial<
  Record<'instagram' | 'facebook' | 'linkedin' | 'youtube' | 'tiktok' | 'x', string>
>
export type LegalDoc = { name: string; number?: string }

/** Columns every list entity shares. Timestamps are epoch milliseconds. */
const listColumns = () => ({
  id: integer('id').primaryKey({ autoIncrement: true }),
  status: text('status', { enum: statuses }).notNull().default('draft'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: integer('created_at').notNull().default(sql`(unixepoch() * 1000)`),
  updatedAt: integer('updated_at').notNull().default(sql`(unixepoch() * 1000)`),
})

const localeColumn = () => text('locale', { enum: locales }).notNull()

// ---------------------------------------------------------------- media

export const media = sqliteTable('media', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  key: text('key').notNull().unique(),
  mime: text('mime').notNull(),
  size: integer('size').notNull(),
  width: integer('width'),
  height: integer('height'),
  createdAt: integer('created_at').notNull().default(sql`(unixepoch() * 1000)`),
})

const mediaRef = (name: string) =>
  integer(name).references((): AnySQLiteColumn => media.id, { onDelete: 'set null' })

// -------------------------------------------------------------- services

export const service = sqliteTable(
  'service',
  {
    ...listColumns(),
    slug: text('slug').notNull().unique(),
    photoMediaId: mediaRef('photo_media_id'),
  },
  (t) => [index('service_status_sort_idx').on(t.status, t.sortOrder)],
)

export const serviceTranslation = sqliteTable(
  'service_translation',
  {
    entityId: integer('entity_id')
      .notNull()
      .references(() => service.id, { onDelete: 'cascade' }),
    locale: localeColumn(),
    title: text('title'),
    summary: text('summary'),
    descriptionHtml: text('description_html'),
    photoAlt: text('photo_alt'),
    metaTitle: text('meta_title'),
    metaDescription: text('meta_description'),
  },
  (t) => [primaryKey({ columns: [t.entityId, t.locale] })],
)

// ----------------------------------------------------------------- fleet

export const fleetItem = sqliteTable(
  'fleet_item',
  {
    ...listColumns(),
    category: text('category', { enum: fleetCategories }).notNull().default('other'),
    name: text('name').notNull(),
    quantity: integer('quantity'),
    photoMediaId: mediaRef('photo_media_id'),
  },
  (t) => [index('fleet_item_status_sort_idx').on(t.status, t.sortOrder)],
)

export const fleetItemTranslation = sqliteTable(
  'fleet_item_translation',
  {
    entityId: integer('entity_id')
      .notNull()
      .references(() => fleetItem.id, { onDelete: 'cascade' }),
    locale: localeColumn(),
    specs: text('specs'),
  },
  (t) => [primaryKey({ columns: [t.entityId, t.locale] })],
)

// ---------------------------------------------------------- service area

export const serviceArea = sqliteTable(
  'service_area',
  {
    ...listColumns(),
    name: text('name').notNull(),
    province: text('province'),
    kind: text('kind', { enum: areaKinds }).notNull().default('city'),
  },
  (t) => [index('service_area_status_sort_idx').on(t.status, t.sortOrder)],
)

// ------------------------------------------------------------- industries

export const industry = sqliteTable(
  'industry',
  {
    ...listColumns(),
    icon: text('icon'),
  },
  (t) => [index('industry_status_sort_idx').on(t.status, t.sortOrder)],
)

export const industryTranslation = sqliteTable(
  'industry_translation',
  {
    entityId: integer('entity_id')
      .notNull()
      .references(() => industry.id, { onDelete: 'cascade' }),
    locale: localeColumn(),
    name: text('name'),
    description: text('description'),
  },
  (t) => [primaryKey({ columns: [t.entityId, t.locale] })],
)

// --------------------------------------------------------------- clients

export const client = sqliteTable(
  'client',
  {
    ...listColumns(),
    name: text('name').notNull(),
    logoMediaId: mediaRef('logo_media_id'),
  },
  (t) => [index('client_status_sort_idx').on(t.status, t.sortOrder)],
)

// --------------------------------------------------------------- gallery

export const galleryItem = sqliteTable(
  'gallery_item',
  {
    ...listColumns(),
    mediaId: integer('media_id').references(() => media.id, { onDelete: 'cascade' }).notNull(),
    category: text('category', { enum: galleryCategories }).notNull().default('fleet'),
  },
  (t) => [index('gallery_item_status_sort_idx').on(t.status, t.sortOrder)],
)

export const galleryItemTranslation = sqliteTable(
  'gallery_item_translation',
  {
    entityId: integer('entity_id')
      .notNull()
      .references(() => galleryItem.id, { onDelete: 'cascade' }),
    locale: localeColumn(),
    caption: text('caption'),
    alt: text('alt'),
  },
  (t) => [primaryKey({ columns: [t.entityId, t.locale] })],
)

// ------------------------------------------------------------ singletons

export const settings = sqliteTable(
  'settings',
  {
    id: integer('id').primaryKey(),
    companyName: text('company_name'),
    phone: text('phone'),
    whatsapp: text('whatsapp'),
    email: text('email'),
    address: text('address'),
    socialLinks: text('social_links', { mode: 'json' }).$type<SocialLinks>(),
    logoMediaId: mediaRef('logo_media_id'),
    ogMediaId: mediaRef('og_media_id'),
    updatedAt: integer('updated_at').notNull().default(sql`(unixepoch() * 1000)`),
  },
  (t) => [check('settings_singleton', sql`${t.id} = 1`)],
)

export const settingsTranslation = sqliteTable(
  'settings_translation',
  {
    entityId: integer('entity_id')
      .notNull()
      .references(() => settings.id, { onDelete: 'cascade' }),
    locale: localeColumn(),
    tagline: text('tagline'),
    seoTitle: text('seo_title'),
    seoDescription: text('seo_description'),
  },
  (t) => [primaryKey({ columns: [t.entityId, t.locale] })],
)

export const about = sqliteTable(
  'about',
  {
    id: integer('id').primaryKey(),
    foundedYear: integer('founded_year'),
    photoMediaId: mediaRef('photo_media_id'),
    legalDocs: text('legal_docs', { mode: 'json' }).$type<LegalDoc[]>(),
    updatedAt: integer('updated_at').notNull().default(sql`(unixepoch() * 1000)`),
  },
  (t) => [check('about_singleton', sql`${t.id} = 1`)],
)

export const aboutTranslation = sqliteTable(
  'about_translation',
  {
    entityId: integer('entity_id')
      .notNull()
      .references(() => about.id, { onDelete: 'cascade' }),
    locale: localeColumn(),
    title: text('title'),
    bodyHtml: text('body_html'),
    vision: text('vision'),
    mission: text('mission'),
    metaTitle: text('meta_title'),
    metaDescription: text('meta_description'),
  },
  (t) => [primaryKey({ columns: [t.entityId, t.locale] })],
)

// ----------------------------------------------------------- operational

export const adminSession = sqliteTable('admin_session', {
  idHash: text('id_hash').primaryKey(),
  email: text('email').notNull(),
  expiresAt: integer('expires_at').notNull(),
})

export const auditLog = sqliteTable('audit_log', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  actorEmail: text('actor_email').notNull(),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: text('entity_id'),
  at: integer('at').notNull().default(sql`(unixepoch() * 1000)`),
})

export const rateLimit = sqliteTable('rate_limit', {
  key: text('key').primaryKey(),
  windowStart: integer('window_start').notNull(),
  count: integer('count').notNull().default(0),
})
