import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterEach, beforeAll } from "vite-plus/test";
import { db } from "@db";

Object.assign(process.env, {
  // A database only for tests: every table is emptied after each one.
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/attendance_test",
  APP_URL: "http://localhost:3000",
  AUTH_SECRET: "test-secret-that-is-long-enough-to-pass",
  GOOGLE_CLIENT_ID: "test-client",
  GOOGLE_CLIENT_SECRET: "test-google-secret",
  STUDENT_EMAIL_DOMAIN: "@Student.School.edu",
  LECTURER_EMAIL_DOMAIN: "school.edu",
  CAMPUS_BOUNDS: "10.84979,106.76911,10.85436,106.77432; 16.07,108.14,16.08,108.16",
});

beforeAll(() => migrate(db(), { migrationsFolder: "drizzle" }));

afterEach(async () => {
  await db().execute(
    sql`truncate users, classes, auth_verifications, audit_logs, check_in_refusals restart identity cascade`,
  );
});
