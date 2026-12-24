import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vite-plus/test";
import { db } from "@db";
import { auditLogs, type User, users } from "@db/schema";
import { createAccount, ensureAdmin, listAccounts, setAccountActive } from "@server/accounts";

let boss: User;
beforeEach(async () => {
  await ensureAdmin("boss@gmail.com");
  boss = (await db().query.users.findFirst())!;
});

test("each role needs its own kind of address", async () => {
  const name = "Ai đó";
  await expect(createAccount(boss, { role: "lecturer", name, email: "gv@gmail.com" })).rejects.toThrow("@school.edu");
  await expect(createAccount(boss, { role: "lecturer", name, email: "gv@student.school.edu" })).rejects.toThrow();
  await expect(createAccount(boss, { role: "admin", name, email: "nope" })).rejects.toThrow("Email");
  await expect(createAccount(boss, { role: "student", name, studentCode: "a b" })).rejects.toThrow("Mã số");
  await expect(createAccount(boss, { role: "root" as "admin", name, email: "a@school.edu" })).rejects.toThrow();
  await expect(
    createAccount(boss, { role: "student", name, studentCode: "sv01", email: "sv01@gmail.com" }),
  ).rejects.toThrow("@student.school.edu");
  // The form sends an empty address when the code is the address.
  expect(await createAccount(boss, { role: "student", name, studentCode: "sv01", email: "" })).toMatchObject({
    studentCode: "SV01",
    email: "sv01@student.school.edu",
  });
  expect(
    await createAccount(boss, { role: "student", name, studentCode: "sv02", email: "Binh.Tran@student.school.edu" }),
  ).toMatchObject({ studentCode: "SV02", email: "binh.tran@student.school.edu" });
});

test("an address or code is used once, and the refusal is not logged as a change", async () => {
  await createAccount(boss, { role: "student", name: "Ai đó", studentCode: "SV01" });
  await expect(createAccount(boss, { role: "student", name: "Ai đó", studentCode: "sv01" })).rejects.toThrow("đã có");
  expect(await db().$count(auditLogs, eq(auditLogs.action, "create"))).toBe(1);
});

test("an admin can't lock themselves out", async () => {
  await expect(setAccountActive(boss, boss.id, false)).rejects.toThrow();
});

test("the bootstrap admin is made once, and never from a student", async () => {
  await ensureAdmin("boss@gmail.com");
  expect(await db().$count(users)).toBe(1);
  const { email } = await createAccount(boss, { role: "student", name: "Ai đó", studentCode: "SV01" });
  await ensureAdmin(email);
  expect((await db().query.users.findFirst({ where: eq(users.email, email) }))?.role).toBe("student");
});

test("search treats wildcards as plain text", async () => {
  await createAccount(boss, { role: "student", name: "Trần Thị Bình", studentCode: "SV01" });
  expect(await listAccounts("bình")).toHaveLength(1);
  expect(await listAccounts("sv01")).toHaveLength(1);
  expect(await listAccounts("%")).toHaveLength(0);
  expect(await listAccounts("")).toHaveLength(2);
});
