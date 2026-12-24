import { z } from "zod";

const domain = z
  .string()
  .transform((d) => d.trim().replace(/^@/, "").toLowerCase())
  .pipe(z.string().min(1));

/** Compose passes an unset variable as "". */
const optional = z
  .string()
  .optional()
  .transform((v) => v?.trim() || undefined);

const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
const area = z
  .tuple([latitude, longitude, latitude, longitude], "use south,west,north,east")
  .transform(([south, west, north, east]) => ({ south, west, north, east }))
  .refine((a) => a.south < a.north && a.west < a.east, "use south,west,north,east");

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  /** Public address of the app; Google sends people back here. */
  APP_URL: z.url(),
  AUTH_SECRET: z.string().min(32, "use a random string of 32+ characters"),
  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,
  /** This Google account becomes the first admin when the server starts. */
  ADMIN_EMAIL: optional.pipe(z.email().toLowerCase().optional()),
  /** The school's Google Workspace domains. May be the same one (ADR 0014). */
  STUDENT_EMAIL_DOMAIN: domain,
  LECTURER_EMAIL_DOMAIN: domain,
  FACE_SERVICE_URL: z.url().default("http://localhost:8000"),
  /** Same person at or above HIGH; below LOW a different one; in between the lecturer decides.
   *  Chosen on Vietnamese faces, see docs/evaluation. */
  MATCH_THRESHOLD_HIGH: z.coerce.number().min(0).max(1).default(0.45),
  MATCH_THRESHOLD_LOW: z.coerce.number().min(0).max(1).default(0.35),
  /** Without an account, the best match must beat the second best by this much. */
  MATCH_MARGIN: z.coerce.number().min(0).max(1).default(0.1),
  /** Where check-in is allowed: south,west,north,east, with ";" between campuses. */
  CAMPUS_BOUNDS: z
    .string()
    .transform((v) => v.split(";").map((box) => box.split(",").map((n) => (n.trim() ? Number(n) : NaN))))
    .pipe(z.array(area)),
});

let cached: z.infer<typeof schema> | undefined;

/** Read on first use, not on import: `next build` runs without these variables. */
export function env() {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  return (cached = parsed.data);
}

export function googleConfigured(): boolean {
  return Boolean(env().GOOGLE_CLIENT_ID && env().GOOGLE_CLIENT_SECRET);
}
