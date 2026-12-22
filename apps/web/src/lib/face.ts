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

const TURNED = 0.14;

/** up and down are judged against the same person looking straight ahead. */
export function poseMatches(step: ScanStep, face: Pick<Face, "yaw" | "pitch">, frontPitch: number): boolean {
  switch (step) {
    case "front":
      return Math.abs(face.yaw) < 0.1;
    case "left":
      return face.yaw > TURNED;
    case "right":
      return face.yaw < -TURNED;
    case "up":
      return face.pitch < frontPitch - 0.07;
    case "down":
      return face.pitch > frontPitch + 0.06;
  }
}

/** Embeddings are normalised, so this is the cosine similarity. */
export function similarity(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

export function bestSimilarity(face: number[], known: number[][]): number {
  return known.reduce((best, k) => Math.max(best, similarity(face, k)), -1);
}

const area = ({ bbox: [x1, y1, x2, y2] }: Pick<Face, "bbox">) => (x2 - x1) * (y2 - y1);

/** The one face of a selfie; small faces in the background are fine, a second person isn't. */
export function selfieFace(faces: Face[]): Face | "none" | "several" {
  const [first, second] = faces.toSorted((a, b) => area(b) - area(a));
  if (!first) return "none";
  return second && area(second) > area(first) / 3 ? "several" : first;
}

/** Who appears in one photo: best scores first, each face and each student used once. */
export function matchFaces(
  faces: number[][],
  gallery: Map<string, number[][]>,
  threshold: number,
): Map<string, number> {
  const pairs = faces
    .flatMap((face, i) => [...gallery].map(([id, known]) => ({ i, id, score: bestSimilarity(face, known) })))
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
