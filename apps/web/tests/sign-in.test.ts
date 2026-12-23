import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import { db } from "@db";
import { auditLogs, users } from "@db/schema";
import { auth } from "@lib/auth";
import { codeIdentifier, newCode } from "@lib/phone-link";
import { createAccount, ensureAdmin, setAccountActive } from "@server/accounts";

/* The whole Google redirect flow against the real auth handler; only Google itself is faked. */

type Google = { sub: string; email: string; hd?: string; email_verified?: boolean; name?: string };
let google: Google;

const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");

beforeEach(() => {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!url.startsWith("https://oauth2.googleapis.com/token")) throw new Error(`unexpected request to ${url}`);
    const claims = { email_verified: true, name: "Nguyễn Văn A", ...google };
    return Response.json({
      access_token: "x",
      token_type: "Bearer",
      expires_in: 3600,
      id_token: `${b64({ alg: "RS256" })}.${b64(claims)}.sig`,
    });
  });
});
afterEach(() => vi.unstubAllGlobals());

const cookiesOf = (r: Response) =>
  r.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

/** Signs in as this Google account; returns where the browser lands and its cookies. */
async function signIn(who: Google): Promise<{ location: string; cookie: string }> {
  google = who;
  const start = await auth().handler(
    new Request("http://localhost:3000/api/auth/sign-in/social", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({ provider: "google", callbackURL: "/", errorCallbackURL: "/login" }),
    }),
  );
  expect(start.status).toBe(200);
  const state = new URL(((await start.json()) as { url: string }).url).searchParams.get("state");
  const back = await auth().handler(
    new Request(`http://localhost:3000/api/auth/callback/google?code=c&state=${state}`, {
      headers: { cookie: cookiesOf(start) },
    }),
  );
  return { location: back.headers.get("location") ?? "", cookie: cookiesOf(back) };
}

const errorOf = (location: string) => new URL(location, "http://localhost:3000").searchParams.get("error");
const sessionOf = (cookie: string) => auth().api.getSession({ headers: new Headers({ cookie }) });
const find = (email: string) => db().query.users.findFirst({ where: eq(users.email, email) });

const student = { sub: "s1", email: "2600001@student.school.edu", hd: "student.school.edu" };
const lecturer = { sub: "l1", email: "gv@school.edu", hd: "school.edu" };

async function admin() {
  await ensureAdmin("boss@gmail.com");
  return (await find("boss@gmail.com"))!;
}

test("a student's first sign-in creates the account with the code from the address", async () => {
  const { location, cookie } = await signIn(student);
  expect(location).toBe("/");
  expect((await sessionOf(cookie))?.user.email).toBe(student.email);
  expect(await find(student.email)).toMatchObject({ role: "student", studentCode: "2600001", name: "Nguyễn Văn A" });
  // Coming back uses the same account.
  expect((await signIn(student)).location).toBe("/");
  expect(await db().$count(users)).toBe(1);
});

test("the hosted domain may be the Workspace's primary domain", async () => {
  expect((await signIn({ ...student, hd: "school.edu" })).location).toBe("/");
});

test.each<[string, Google, string]>([
  ["a personal Gmail", { sub: "p", email: "me@gmail.com" }, "not_a_school_account"],
  ["a school-looking address without a Workspace", { ...student, hd: undefined }, "not_a_school_account"],
  ["a school-looking address from another Workspace", { ...student, hd: "evil.example" }, "not_a_school_account"],
  ["an unverified address", { ...student, email_verified: false }, "not_a_school_account"],
  ["a look-alike domain", { ...student, email: "1@fake-student.school.edu" }, "not_a_school_account"],
  ["a lecturer nobody added", lecturer, "lecturer_not_added"],
])("%s is refused", async (_, who, error) => {
  const { location, cookie } = await signIn(who);
  expect(errorOf(location)).toBe(error);
  expect(await sessionOf(cookie)).toBeNull();
  expect(await db().$count(users)).toBe(0);
});

test("a lecturer signs in once an admin added them, only with the school account", async () => {
  await createAccount(await admin(), { role: "lecturer", name: "Thầy A", email: "GV@school.edu" });
  expect(errorOf((await signIn({ ...lecturer, hd: undefined })).location)).toBe("not_a_school_account");
  const { cookie } = await signIn(lecturer);
  expect((await sessionOf(cookie))?.user).toMatchObject({ role: "lecturer", name: "Thầy A" });
});

test("a linked student can't come back after the Google account left the school", async () => {
  await signIn(student);
  const { location } = await signIn({ sub: student.sub, email: "me@gmail.com" });
  expect(errorOf(location)).toBe("not_a_school_account");
});

test("an admin may use any Google account", async () => {
  await admin();
  const { location, cookie } = await signIn({ sub: "b", email: "boss@gmail.com" });
  expect(location).toBe("/");
  expect((await sessionOf(cookie))?.user.role).toBe("admin");
});

test("locking ends the session and blocks sign-in until unlocked", async () => {
  const boss = await admin();
  const { cookie } = await signIn(student);
  const { id } = (await find(student.email))!;
  await setAccountActive(boss, id, false);
  expect(await sessionOf(cookie)).toBeNull();
  expect(errorOf((await signIn(student)).location)).toBe("account_locked");
  await setAccountActive(boss, id, true);
  expect((await signIn(student)).location).toBe("/");
});

test("people can't change their own name or role", async () => {
  const { cookie } = await signIn(student);
  const r = await auth().handler(
    new Request("http://localhost:3000/api/auth/update-user", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000", cookie },
      body: JSON.stringify({ name: "Người khác", role: "admin" }),
    }),
  );
  expect(r.status).toBe(404);
  expect(await find(student.email)).toMatchObject({ name: "Nguyễn Văn A", role: "student" });
});

/** What the "Kết nối điện thoại" page does. */
async function codeFor(userId: string, expiresAt = new Date(Date.now() + 60_000)) {
  const code = newCode();
  const { internalAdapter } = await auth().$context;
  await internalAdapter.createVerificationValue({ identifier: codeIdentifier(code), value: userId, expiresAt });
  return code;
}

const linkPhone = (code: string) =>
  auth().handler(
    new Request("http://localhost:3000/api/auth/phone-link", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({ code }),
    }),
  );

test("a code signs the phone in for a semester, once, and survives signing out on the laptop", async () => {
  const laptop = await signIn(student);
  const code = await codeFor((await find(student.email))!.id);
  const linked = await linkPhone(` ${code.slice(0, 4).toLowerCase()}-${code.slice(4)} `);
  expect(linked.status).toBe(200);
  expect(linked.headers.getSetCookie().join()).toContain(`Max-Age=${180 * 86_400}`);
  await auth().api.signOut({ headers: new Headers({ cookie: laptop.cookie }) });
  expect(await sessionOf(laptop.cookie)).toBeNull();
  expect((await sessionOf(cookiesOf(linked)))?.user.email).toBe(student.email);
  expect(await db().$count(auditLogs, eq(auditLogs.action, "link_phone"))).toBe(1);
  expect((await linkPhone(code)).status).toBe(400);
});

test("wrong, expired, locked and staff codes don't sign anyone in", async () => {
  const boss = await admin();
  await signIn(student);
  const { id } = (await find(student.email))!;
  const expired = await codeFor(id, new Date(Date.now() - 1000));
  const staff = await codeFor(boss.id);
  const locked = await codeFor(id);
  await setAccountActive(boss, id, false);
  for (const code of ["", "ABCD-2345", expired, staff, locked]) {
    const refused = await linkPhone(code);
    expect(refused.status).toBe(400);
    expect(refused.headers.getSetCookie()).toEqual([]);
  }
});

test("one of two phones racing for the same code gets it", async () => {
  await signIn(student);
  const code = await codeFor((await find(student.email))!.id);
  const statuses = (await Promise.all([linkPhone(code), linkPhone(code)])).map((r) => r.status);
  expect(statuses.toSorted((a, b) => a - b)).toEqual([200, 400]);
});
