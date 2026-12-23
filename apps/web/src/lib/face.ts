/** What the face service reports about one face. */
export type Face = {
  bbox: [number, number, number, number];
  quality: number;
  /** Nose position between the eyes, in eye distances: positive when turned to the person's left. */
  yaw: number;
  /** Nose height between eyes and mouth: smaller when looking up. */
  pitch: number;
  embedding: number[];
};

export const SCAN_STEPS = ["front", "left", "right", "up", "down"] as const;
export type ScanStep = (typeof SCAN_STEPS)[number];
export type Turn = Extract<ScanStep, "left" | "right">;

/** About 23 degrees. A smaller turn can be faked by tilting a printed photo (docs/evaluation). */
const TURNED = 0.25;

/**
 * How far the face is into the pose, 1 or more when it is there. up and down are judged against the
 * same person looking straight ahead.
 */
export function poseProgress(step: ScanStep, face: Pick<Face, "yaw" | "pitch">, frontPitch: number): number {
  switch (step) {
    case "front":
      return 0.1 / Math.max(0.01, Math.abs(face.yaw));
    case "left":
      return face.yaw / TURNED;
    case "right":
      return -face.yaw / TURNED;
    case "up":
      return (frontPitch - face.pitch) / 0.07;
    case "down":
      return (face.pitch - frontPitch) / 0.06;
  }
}

export const poseMatches = (...pose: Parameters<typeof poseProgress>): boolean => poseProgress(...pose) >= 1;

/** Embeddings are normalised, so this is the cosine similarity. */
export function similarity(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

/**
 * One embedding for all of a person's photos: their mean, normalised again. On Vietnamese faces it
 * sends a third fewer honest students to review than taking the best single match, at the same
 * false match rate (docs/evaluation).
 */
export function template(known: number[][]): number[] {
  const mean = known[0].map((_, i) => known.reduce((sum, k) => sum + k[i], 0));
  const length = Math.hypot(...mean);
  return mean.map((v) => v / length);
}

const area = ({ bbox: [x1, y1, x2, y2] }: Pick<Face, "bbox">) => (x2 - x1) * (y2 - y1);

/** The one face of a selfie; small faces in the background are fine, a second person isn't. */
export function selfieFace(faces: Face[]): Face | "none" | "several" {
  const [first, second] = faces.toSorted((a, b) => area(b) - area(a));
  if (!first) return "none";
  return second && area(second) > area(first) / 3 ? "several" : first;
}

/**
 * Whose face this is, or null when nobody fits well enough or two people fit about equally. The
 * second rule costs almost no honest student and removes nearly every mix-up (docs/evaluation).
 */
export function identify(
  face: number[],
  gallery: Map<string, number[]>,
  threshold: number,
  margin: number,
): { id: string; score: number; second: number | null } | null {
  const [best, next] = [...gallery]
    .map(([id, known]) => ({ id, score: similarity(face, known) }))
    .toSorted((a, b) => b.score - a.score);
  if (!best || best.score < threshold || (next && best.score - next.score < margin)) return null;
  return { ...best, second: next?.score ?? null };
}

/** Who appears in one photo: best scores first, each face and each student used once. */
export function matchFaces(faces: number[][], gallery: Map<string, number[]>, threshold: number): Map<string, number> {
  const pairs = faces
    .flatMap((face, i) => [...gallery].map(([id, known]) => ({ i, id, score: similarity(face, known) })))
    .filter((p) => p.score >= threshold)
    .toSorted((a, b) => b.score - a.score);
  const usedFaces = new Set<number>();
  const out = new Map<string, number>();
  for (const { i, id, score } of pairs) {
    if (usedFaces.has(i) || out.has(id)) continue;
    usedFaces.add(i);
    out.set(id, score);
  }
  return out;
}
