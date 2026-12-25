/** Names an admin (or a word of an industry name) may use for each icon of components/Icon.astro. */
const aliases: Record<string, string> = {
  whatsapp: "chat",
  chat: "chat",
  email: "mail",
  mail: "mail",
  menu: "menu",
  close: "close",
  tutup: "close",
  prev: "prev",
  next: "next",
  tambang: "tambang",
  pertambangan: "tambang",
  mining: "tambang",
  kebun: "kebun",
  perkebunan: "kebun",
  plantation: "kebun",
  dagang: "dagang",
  perdagangan: "dagang",
  distribusi: "dagang",
  trade: "dagang",
  distribution: "dagang",
  truk: "truk",
  truck: "truk",
  tongkang: "tongkang",
  barge: "tongkang",
};

export function iconKey(name: string | null | undefined): string | undefined {
  return name ? aliases[name.trim().toLowerCase()] : undefined;
}

/** The icon field when it names an icon, else the first word of the item's name that does. */
export function iconFor(icon: string | null | undefined, name: string | null | undefined): string | undefined {
  return [icon, ...(name ?? "").split(/\s+/)].map(iconKey).find(Boolean);
}
