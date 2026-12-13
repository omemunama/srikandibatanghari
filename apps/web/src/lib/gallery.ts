import type { GalleryView } from "@sbi/core";
import { galleryCategories, type GalleryCategory } from "@sbi/shared";

export type GalleryCell = { item: GalleryView; alt: string; hidden: boolean };
export type GalleryModel = {
  /** Categories that have at least one photo, in a fixed order (fleet, office). */
  categories: GalleryCategory[];
  /** Filter chips only when more than one category has photos (direction.md 5.5). */
  showFilter: boolean;
  /** The `?kategori=` filter when it names a category on offer, else null ("all"). */
  active: GalleryCategory | null;
  cells: GalleryCell[];
};

/**
 * Gallery page model. Every photo stays in the HTML; a filter only marks the others `hidden`, so
 * the client-side filter and the lightbox can work without reloading and `?kategori=` links can be
 * shared. Alt text: the item's alt (already falling back from English to Indonesian per field),
 * then its caption; a photo with neither is left out (direction.md 3.4 rule 6).
 */
export function galleryModel(items: readonly GalleryView[], kategori: string | null): GalleryModel {
  const usable = items
    .map((item) => ({ item, alt: item.alt?.trim() || item.caption?.trim() || "" }))
    .filter((c) => c.alt !== "" && Boolean(c.item.media?.key));
  const categories = galleryCategories.filter((cat) => usable.some((c) => c.item.category === cat));
  const showFilter = categories.length > 1;
  const active = showFilter && categories.includes(kategori as GalleryCategory) ? (kategori as GalleryCategory) : null;
  return {
    categories,
    showFilter,
    active,
    cells: usable.map((c) => ({ ...c, hidden: active !== null && c.item.category !== active })),
  };
}
