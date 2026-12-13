import type { AreaView } from "@sbi/core";
import type { Locale } from "@sbi/shared";
import { t, type UiKey } from "../i18n/ui";
import { hasContent } from "./visibility";

const kindKey: Record<AreaView["kind"], UiKey> = {
  city: "area.city",
  port: "area.port",
  island: "area.island",
};

/**
 * Secondary line of a service-area card: the kind label (Kota / Pelabuhan / Pulau, City / Port /
 * Island), preceded by the province when there is one ("Jambi, kota"). Pure, no DOM.
 */
export function areaDetail(locale: Locale, area: AreaView): string {
  const kind = t(locale, kindKey[area.kind] ?? "area.city");
  return hasContent(area.province) ? `${area.province!.trim()}, ${kind.toLowerCase()}` : kind;
}
