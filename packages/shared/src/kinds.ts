export const listKinds = ['services', 'fleet', 'areas', 'industries', 'clients', 'gallery'] as const
export type ListKind = (typeof listKinds)[number]

export function isListKind(value: string): value is ListKind {
  return (listKinds as readonly string[]).includes(value)
}

export const fleetCategories = ['dump_truck', 'excavator', 'barge', 'tugboat', 'other'] as const
export type FleetCategory = (typeof fleetCategories)[number]

export const areaKinds = ['city', 'port'] as const
export type AreaKind = (typeof areaKinds)[number]

export const galleryCategories = ['fleet', 'office'] as const
export type GalleryCategory = (typeof galleryCategories)[number]

/** Content with exactly one record and no Draft/Published status (spec 5.1). */
export const singletonKinds = ['settings', 'about'] as const
export type SingletonKind = (typeof singletonKinds)[number]
