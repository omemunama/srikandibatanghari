export type ListKind = 'services' | 'fleet' | 'areas' | 'industries' | 'clients' | 'gallery'

export const fleetCategories = ['dump_truck', 'excavator', 'barge', 'tugboat', 'other'] as const
export type FleetCategory = (typeof fleetCategories)[number]

export const areaKinds = ['city', 'port'] as const
export type AreaKind = (typeof areaKinds)[number]

export const galleryCategories = ['fleet', 'office'] as const
export type GalleryCategory = (typeof galleryCategories)[number]
