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

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  /** Public address of the app; Google sends people back here. */
  APP_URL: z.url(),
  AUTH_SECRET: z.string().min(32, "use a random string of 32+ characters"),
  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,
  /** This Google account becomes the first admin when the server starts. */
  ADMIN_EMAIL: optional.pipe(z.email().toLowerCase().optional()),
  STUDENT_EMAIL_DOMAIN: domain.default("student.hcmute.edu.vn"),
  LECTURER_EMAIL_DOMAIN: domain.default("hcmute.edu.vn"),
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
