const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();

/** "Nguyễn Hoài Nam" -> "Hoài Nam": what people in the room call each other. */
export function shortName(name: string): string {
  return name.trim().split(/\s+/).slice(-2).join(" ");
}

/** Finds people without typing diacritics. */
export function matches(query: string, ...texts: string[]): boolean {
  const q = plain(query.trim());
  return !q || texts.some((t) => plain(t).includes(q));
}
