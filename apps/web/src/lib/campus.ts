/** Is the phone on campus? Only the answer is stored, never the position. */

export type Campus = { south: number; west: number; north: number; east: number };
export type Position = { latitude: number; longitude: number; accuracy: number };

/** Allowed outside the campus edge: phones are often this far off indoors. */
const MARGIN_M = 100;
/** A fix less precise than this can't tell campus from the neighbourhood. */
const MAX_ACCURACY_M = 200;

export function metresOutside(campus: Campus, p: Position): number {
  const northSouth = Math.max(campus.south - p.latitude, 0, p.latitude - campus.north) * 111_320;
  const eastWest =
    Math.max(campus.west - p.longitude, 0, p.longitude - campus.east) *
    111_320 *
    Math.cos((campus.south * Math.PI) / 180);
  return Math.hypot(northSouth, eastWest);
}

/** Judged against the nearest campus. */
export function locationVerdict(campuses: Campus[], p: Position): "on_campus" | "uncertain" | "off_campus" {
  const outside = Math.min(...campuses.map((campus) => metresOutside(campus, p)));
  if (outside - p.accuracy > MARGIN_M) return "off_campus"; // even at best, not here
  return outside <= MARGIN_M && p.accuracy <= MAX_ACCURACY_M ? "on_campus" : "uncertain";
}
