import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { eq } from "drizzle-orm";
import { db } from "@db";
import * as schema from "@db/schema";
import { env } from "@lib/env";
import { phoneLink } from "@lib/phone-link";
import { type SchoolDomains, signInError, studentCodeOf } from "@lib/school-accounts";

export function schoolDomains(): SchoolDomains {
  return { student: env().STUDENT_EMAIL_DOMAIN, lecturer: env().LECTURER_EMAIL_DOMAIN };
}

function createAuth() {
  const e = env();
  return betterAuth({
    baseURL: e.APP_URL,
    secret: e.AUTH_SECRET,
    database: drizzleAdapter(db(), {
      provider: "pg",
      transaction: true,
      schema: {
        user: schema.users,
        session: schema.authSessions,
        account: schema.authAccounts,
        verification: schema.authVerifications,
      },
    }),
    socialProviders: {
      google: {
        clientId: e.GOOGLE_CLIENT_ID ?? "",
        clientSecret: e.GOOGLE_CLIENT_SECRET ?? "",
        prompt: "select_account",
      },
    },
    user: {
      additionalFields: {
        role: { type: "string", input: false },
        studentCode: { type: "string", required: false, input: false },
        isActive: { type: "boolean", required: false, defaultValue: true, input: false },
      },
      /** Runs on every Google sign-in, first or later, with a fresh Google profile. */
      async validateUserInfo({ user, source }) {
        if (source.oauth?.providerId !== "google" || !user.email) return { error: "not_a_school_account" };
        const account = user.id
          ? await db().query.users.findFirst({
              columns: { role: true, isActive: true },
              where: eq(schema.users.id, user.id),
            })
          : undefined;
        if (!account && source.action !== "create-user") return { error: "not_a_school_account" };
        const hd = source.oauth.profile?.hd;
        const error = signInError(
          {
            email: user.email.toLowerCase(),
            emailVerified: user.emailVerified === true,
            hostedDomain: typeof hd === "string" ? hd.toLowerCase() : undefined,
          },
          account ?? null,
          schoolDomains(),
        );
        if (error) return { error };
      },
    },
    // A semester: signing in again every week is a real burden on phones (ADR 0012).
    session: { expiresIn: 180 * 24 * 60 * 60 },
    plugins: [phoneLink()],
    databaseHooks: {
      user: {
        create: {
          // Only students get an account by signing in; everybody else is added by an admin.
          before: async (user) => ({
            data: { ...user, role: "student", studentCode: studentCodeOf(user.email), isActive: true },
          }),
        },
      },
    },
    // Names and roles belong to the school's records, and an account has exactly one Google login.
    disabledPaths: ["/update-user", "/link-social", "/unlink-account", "/delete-user", "/change-email"],
    onAPIError: { errorURL: "/login" },
    rateLimit: {
      // A whole class shares the school Wi-Fi's address, so the default (3 per 10 s) locks it out.
      customRules: {
        "/sign-in/social": { window: 60, max: 200 },
        "/callback/*": { window: 60, max: 200 },
        "/phone-link": { window: 60, max: 200 },
      },
    },
    telemetry: { enabled: false },
  });
}

let instance: ReturnType<typeof createAuth> | undefined;

export function auth() {
  return (instance ??= createAuth());
}
