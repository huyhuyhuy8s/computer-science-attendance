/** Check-in is for phones. A browser can lie about this; it only keeps people on the right screen. */
export function isPhone(userAgent: string | null): boolean {
  return /Android|iPhone|Mobile/i.test(userAgent ?? "");
}
