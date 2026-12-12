/**
 * DEV-ONLY FIXTURE. Minimal but representative content so the public site has
 * something to render during development. Not production data: the real content
 * is entered through the CMS. Task 21 replaces this file with the real seed.
 *
 * Every item is `published`. `applySeed` is idempotent: rows are matched by a
 * natural key (slug, or name) and left alone when they already exist, so edits
 * made afterwards in the CMS survive a re-run.
 */
import { eq, inArray } from 'drizzle-orm'
import type { Db } from '../db'
import * as t from '../schema'

const TAGLINE = 'YOUR TRUSTED PARTNER IN MINING, TRANSPORTATION & LOGISTICS'

const services = [
  {
    slug: 'ekspedisi-dan-pengangkutan',
    id: {
      title: 'Ekspedisi dan Pengangkutan',
      summary: 'Pengiriman dan pengangkutan barang untuk kebutuhan pertambangan dan industri.',
    },
    en: {
      title: 'Expedition and Transportation',
      summary: 'Freight forwarding and cargo transportation for mining and industry.',
    },
  },
  {
    slug: 'sewa-truk-dan-armada-angkutan',
    id: {
      title: 'Sewa Truk dan Armada Angkutan',
      summary: 'Sewa dump truck dan armada angkutan darat lengkap dengan operator.',
    },
    en: {
      title: 'Truck and Transport Fleet Rental',
      summary: 'Dump truck and land transport fleet rental, operators included.',
    },
  },
  {
    slug: 'sewa-tongkang-dan-transportasi-sungai',
    id: {
      title: 'Sewa Tongkang dan Transportasi Sungai',
      summary: 'Sewa tongkang dan angkutan sungai untuk muatan curah dan alat berat.',
    },
    en: {
      title: 'Barge Rental and River Transportation',
      summary: 'Barge rental and river transport for bulk cargo and heavy equipment.',
    },
  },
] as const

const fleet = [
  {
    name: 'Dump Truck LGMG MT50',
    category: 'dump_truck',
    quantity: 4,
    specs: { id: 'Dump truck tambang LGMG MT50.', en: 'LGMG MT50 mining dump truck.' },
  },
  {
    name: 'Tongkang',
    category: 'barge',
    quantity: 1,
    specs: { id: 'Tongkang untuk muatan curah.', en: 'Barge for bulk cargo.' },
  },
] as const

const clients = ['PT Contoh Tambang Sejahtera', 'PT Contoh Logistik Nusantara'] as const

export async function applySeed(db: Db): Promise<void> {
  await db
    .insert(t.settings)
    .values({
      id: 1,
      companyName: 'PT Srikandi Batanghari Indonesia',
      whatsapp: '087872611698',
    })
    .onConflictDoNothing()
  await db
    .insert(t.settingsTranslation)
    .values([
      { entityId: 1, locale: 'id', tagline: TAGLINE },
      { entityId: 1, locale: 'en', tagline: TAGLINE },
    ])
    .onConflictDoNothing()

  for (const [index, svc] of services.entries()) {
    await db
      .insert(t.service)
      .values({ slug: svc.slug, status: 'published', sortOrder: index + 1 })
      .onConflictDoNothing()
    const row = await db.select({ id: t.service.id }).from(t.service).where(eq(t.service.slug, svc.slug)).get()
    if (!row) throw new Error(`seed: service ${svc.slug} missing after insert`)
    await db
      .insert(t.serviceTranslation)
      .values([
        { entityId: row.id, locale: 'id', ...svc.id },
        { entityId: row.id, locale: 'en', ...svc.en },
      ])
      .onConflictDoNothing()
  }

  const knownFleet = await db
    .select({ name: t.fleetItem.name })
    .from(t.fleetItem)
    .where(inArray(t.fleetItem.name, fleet.map((f) => f.name)))
  for (const [index, item] of fleet.entries()) {
    if (knownFleet.some((k) => k.name === item.name)) continue
    const [row] = await db
      .insert(t.fleetItem)
      .values({
        name: item.name,
        category: item.category,
        quantity: item.quantity,
        status: 'published',
        sortOrder: index + 1,
      })
      .returning({ id: t.fleetItem.id })
    await db.insert(t.fleetItemTranslation).values([
      { entityId: row!.id, locale: 'id', specs: item.specs.id },
      { entityId: row!.id, locale: 'en', specs: item.specs.en },
    ])
  }

  const knownClients = await db
    .select({ name: t.client.name })
    .from(t.client)
    .where(inArray(t.client.name, [...clients]))
  for (const [index, name] of clients.entries()) {
    if (knownClients.some((k) => k.name === name)) continue
    await db.insert(t.client).values({ name, status: 'published', sortOrder: index + 1 })
  }
}
