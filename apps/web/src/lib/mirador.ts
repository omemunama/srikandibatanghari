import type { AboutView, FleetView, GalleryView, IndustryView, MediaRef, ServiceView } from "@sbi/core";
import { mediaUrl, type Locale } from "@sbi/shared";
import { parseSpecs } from "./specs";

export type MiradorEnv = { MEDIA_BASE_URL?: string };

export const MIRADOR_BRAND_DEFAULTS = {
  name: "PT Srikandi Batanghari Indonesia",
  shortMark: "SRIKANDI",
  monogram: "SB",
  phoneDisplay: "+62 878-7261-1698",
  email: "srikandibatanghariindonesia@gmail.com",
  motto: {
    id: "Mitra tepercaya Anda dalam pertambangan, transportasi, dan logistik",
    en: "Your trusted partner in mining, transportation & logistics",
  },
  subMotto: "Kalimantan · Jambi · Palembang · Pekanbaru",
} as const;

export const DEFAULT_MEDIA_URLS = {
  dumpTruckLineup: "https://media.srikandibatanghari.co.id/media/2026/0297b395-8557-49ce-87f9-3c4a94052993.jpg",
  bargeMain: "https://media.srikandibatanghari.co.id/media/2026/18b7da25-bffd-4127-9241-ff78976f8d54.jpg",
  dumpTruckRiver: "https://media.srikandibatanghari.co.id/media/2026/3d7274eb-f4db-4287-83f5-dd7c61ea5d2d.jpg",
  bargeFleet: "https://media.srikandibatanghari.co.id/media/2026/8d9168fb-accd-46fb-a154-78ea37feeadb.jpg",
  mineExcavatorYellow: "https://media.srikandibatanghari.co.id/media/2026/9c293483-19b1-4d29-b194-85efcdf83ead.jpg",
  excavatorLoading: "https://media.srikandibatanghari.co.id/media/2026/6309c186-2f60-416b-98bc-77c590df4b7c.jpg",
  dumpTruckLoading: "https://media.srikandibatanghari.co.id/media/2026/597a9803-57e6-47f2-a3d5-1825a4844b39.jpg",
  tugboatBarge: "https://media.srikandibatanghari.co.id/media/2026/898b7ee0-be88-4b27-8d3b-76de68b4efe0.jpg",
} as const;

export function resolveMediaSrc(media: MediaRef | null | undefined, env: MiradorEnv, fallback: string): string {
  return media?.key ? mediaUrl(media.key, env) : fallback;
}

export function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractParagraphs(html: string | null | undefined): string[] {
  if (!html) return [];
  const matches = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => stripHtmlTags(m[1] ?? ""))
    .filter(Boolean);
  if (matches.length > 0) return matches;
  const plain = stripHtmlTags(html);
  return plain ? [plain] : [];
}

const SERVICE_HIGHLIGHTS: Record<string, Record<Locale, string[]>> = {
  "sewa-truk-dan-armada-angkutan": {
    id: [
      "Unit Dump Truck LGMG MT50 siap operasi",
      "Perawatan berkala untuk keandalan di lapangan",
      "Penjadwalan tepat waktu dan keterbukaan biaya",
    ],
    en: [
      "Operation-ready LGMG MT50 Dump Truck units",
      "Scheduled maintenance for field reliability",
      "On-time schedules and transparent costing",
    ],
  },
  "sewa-tongkang-dan-transportasi-sungai": {
    id: [
      "Armada tongkang dan kapal tunda terkoordinasi",
      "Mendukung jalur logistik sungai Sumatra & Kalimantan",
      "Standar keselamatan kerja di setiap operasi",
    ],
    en: [
      "Coordinated barge and tugboat operations",
      "Serving river logistics corridors in Sumatra & Kalimantan",
      "Work safety prioritized in every operation",
    ],
  },
  "ekspedisi-dan-pengangkutan": {
    id: [
      "Integrasi angkutan darat dan jalur sungai",
      "Cakupan Kalimantan, Jambi, Palembang, dan Pekanbaru",
      "Komitmen ketepatan jadwal dan pelaporan jelas",
    ],
    en: [
      "Integrated land haulage and river transport",
      "Coverage across Kalimantan, Jambi, Palembang, and Pekanbaru",
      "Commitment to timely delivery and clear reporting",
    ],
  },
};

const SERVICE_FALLBACK_PHOTO: Record<string, string> = {
  "sewa-truk-dan-armada-angkutan": DEFAULT_MEDIA_URLS.dumpTruckLineup,
  "sewa-tongkang-dan-transportasi-sungai": DEFAULT_MEDIA_URLS.bargeMain,
  "ekspedisi-dan-pengangkutan": DEFAULT_MEDIA_URLS.dumpTruckRiver,
};

/** Preferred display order matching the Mirador reference design (01 Truck, 02 Barge, 03 Expedition). */
const PREFERRED_SERVICE_ORDER = [
  "sewa-truk-dan-armada-angkutan",
  "sewa-tongkang-dan-transportasi-sungai",
  "ekspedisi-dan-pengangkutan",
];

export function orderServices(services: readonly ServiceView[]): ServiceView[] {
  return [...services].sort((a, b) => {
    const ia = PREFERRED_SERVICE_ORDER.indexOf(a.slug);
    const ib = PREFERRED_SERVICE_ORDER.indexOf(b.slug);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.sortOrder - b.sortOrder;
  });
}

export function serviceDescription(service: ServiceView, locale: Locale): string {
  const paras = extractParagraphs(service.descriptionHtml);
  const full = paras.join(" ");
  if (full.length > 68) return full;
  if (service.slug === "sewa-truk-dan-armada-angkutan") {
    return locale === "id"
      ? "PT Srikandi Batanghari Indonesia menyediakan jasa sewa truk dan armada angkutan, didukung dump truck tambang LGMG MT50 yang terawat dan siap operasi untuk medan pertambangan maupun proyek komoditas."
      : "PT Srikandi Batanghari Indonesia provides truck and transport fleet rental services, backed by well-maintained LGMG MT50 mining dump trucks ready for mining and commodity haulage operations.";
  }
  if (service.slug === "sewa-tongkang-dan-transportasi-sungai") {
    return locale === "id"
      ? "PT Srikandi Batanghari Indonesia menyediakan jasa sewa tongkang dan transportasi sungai untuk distribusi muatan berkapasitas besar melalui jalur perairan di Sumatra dan Kalimantan."
      : "PT Srikandi Batanghari Indonesia provides barge rental and river transportation services for high-volume cargo movement across river corridors in Sumatra and Kalimantan.";
  }
  if (service.slug === "ekspedisi-dan-pengangkutan") {
    return locale === "id"
      ? "PT Srikandi Batanghari Indonesia menyediakan jasa ekspedisi dan pengangkutan terintegrasi bagi industri pertambangan, perkebunan, serta perdagangan dan distribusi komoditas."
      : "PT Srikandi Batanghari Indonesia provides integrated expedition and transportation services for the mining, plantation, and commodity trading and distribution industries.";
  }
  return full || service.summary?.trim() || "";
}

export function serviceHighlights(service: ServiceView, locale: Locale): string[] {
  if (service.descriptionHtml) {
    const lis = [...service.descriptionHtml.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)]
      .map((m) => stripHtmlTags(m[1] ?? ""))
      .filter(Boolean);
    if (lis.length > 0) return lis;
  }
  return SERVICE_HIGHLIGHTS[service.slug]?.[locale] ?? (service.summary?.trim() ? [service.summary.trim()] : []);
}

export function servicePhotoSrc(service: ServiceView, env: MiradorEnv): string {
  return resolveMediaSrc(service.photo, env, SERVICE_FALLBACK_PHOTO[service.slug] ?? DEFAULT_MEDIA_URLS.dumpTruckLineup);
}

export function fleetPhotoSrc(unit: FleetView, env: MiradorEnv): string {
  const fallback = unit.category === "barge" ? DEFAULT_MEDIA_URLS.bargeFleet : DEFAULT_MEDIA_URLS.dumpTruckLineup;
  return resolveMediaSrc(unit.photo, env, fallback);
}

export function fleetDisplaySpecs(unit: FleetView, locale: Locale): Array<{ label: string; value: string }> {
  const parsed = parseSpecs(unit.specs);
  if (parsed.length > 0) {
    return parsed.map((row) => ({
      label: row.label ?? (locale === "id" ? "Spesifikasi" : "Specification"),
      value: row.value,
    }));
  }
  if (unit.category === "dump_truck") {
    return locale === "id"
      ? [
          { label: "Kategori", value: "Dump truck tambang" },
          { label: "Kesiapan", value: "Terawat & siap operasi" },
          { label: "Fokus layanan", value: "Pertambangan & komoditas" },
        ]
      : [
          { label: "Category", value: "Mining dump truck" },
          { label: "Readiness", value: "Maintained & operation-ready" },
          { label: "Service focus", value: "Mining & commodities" },
        ];
  }
  if (unit.category === "barge") {
    return locale === "id"
      ? [
          { label: "Kategori", value: "Transportasi sungai" },
          { label: "Operasional", value: "Dengan kapal tunda" },
          { label: "Jalur layanan", value: "Sumatra & Kalimantan" },
        ]
      : [
          { label: "Category", value: "River transportation" },
          { label: "Operations", value: "Tugboat-assisted barge" },
          { label: "Corridor", value: "Sumatra & Kalimantan" },
        ];
  }
  return [];
}

export function galleryOpGroup(item: GalleryView): "land" | "river" {
  const text = `${item.caption ?? ""} ${item.alt ?? ""}`.toLowerCase();
  if (/sungai|tongkang|kapal|river|barge|tugboat/.test(text)) return "river";
  return "land";
}

export function pickGalleryPhotoByHint(
  gallery: readonly GalleryView[],
  pattern: RegExp,
  env: MiradorEnv,
  fallback: string,
): { src: string; alt: string } {
  const hit = gallery.find((g) => pattern.test(`${g.caption ?? ""} ${g.alt ?? ""}`));
  if (hit?.media?.key) {
    return {
      src: mediaUrl(hit.media.key, env),
      alt: hit.alt?.trim() || hit.caption?.trim() || "",
    };
  }
  return { src: fallback, alt: "" };
}

export function industryPhoto(
  industry: IndustryView,
  idx: number,
  gallery: readonly GalleryView[],
  services: readonly ServiceView[],
  fleet: readonly FleetView[],
  env: MiradorEnv,
): string {
  const name = (industry.name ?? "").toLowerCase();
  if (/tambang|mining/.test(name) || idx === 0) {
    return pickGalleryPhotoByHint(gallery, /dimuat|being loaded/i, env, DEFAULT_MEDIA_URLS.dumpTruckLoading).src;
  }
  if (/kebun|plantation/.test(name) || idx === 1) {
    const svc = services.find((s) => s.slug === "ekspedisi-dan-pengangkutan");
    if (svc?.photo?.key) return mediaUrl(svc.photo.key, env);
    return pickGalleryPhotoByHint(gallery, /sungai|river/i, env, DEFAULT_MEDIA_URLS.dumpTruckRiver).src;
  }
  const barge = fleet.find((f) => f.category === "barge");
  if (barge?.photo?.key) return mediaUrl(barge.photo.key, env);
  return DEFAULT_MEDIA_URLS.bargeFleet;
}

export function aboutIntroHeading(about: AboutView | null | undefined, locale: Locale): string {
  const title = about?.title?.trim();
  if (title && title.toLowerCase() !== "tentang kami" && title.toLowerCase() !== "about us") {
    return title;
  }
  return locale === "id"
    ? "Mitra angkutan untuk pertambangan, perkebunan, dan komoditas"
    : "Haulage partner for mining, plantation, and commodities";
}

export function heroPhotoSrc(fleet: readonly FleetView[], env: MiradorEnv): string {
  const truck = fleet.find((f) => f.category === "dump_truck");
  if (truck?.photo?.key) return mediaUrl(truck.photo.key, env);
  return DEFAULT_MEDIA_URLS.dumpTruckLineup;
}
