import { env } from "@lib/env";

export const thresholds = () => ({ high: env().MATCH_THRESHOLD_HIGH, low: env().MATCH_THRESHOLD_LOW });
export const MIN_FACE_QUALITY = 0.5;
