"use client";

import { Alert, AlertDescription } from "@cone-labs/design/alert";
import { Button } from "@cone-labs/design/button";
import { Card, CardContent, CardHeader, CardTitle } from "@cone-labs/design/card";
import { Field, FieldDescription, FieldLabel } from "@cone-labs/design/field";
import { Input } from "@cone-labs/design/input";
import { NativeSelect, NativeSelectOption } from "@cone-labs/design/native-select";
import { startTransition, useActionState, useState } from "react";
import { createAccountAction } from "@app/(app)/admin/actions";
import type { Role } from "@db/schema";
import { ROLE_LABEL } from "@lib/labels";
import type { SchoolDomains } from "@lib/school-accounts";

export function CreateAccountForm({ domains }: { domains: SchoolDomains }) {
  const [result, submit, pending] = useActionState(createAccountAction, null);
  const [role, setRole] = useState<Role>("lecturer");
  const [name, setName] = useState("");
  const [login, setLogin] = useState("");
  const [email, setEmail] = useState("");

  // Clear the form after a success only: a mistake keeps what was typed.
  const [seen, setSeen] = useState(result);
  if (result !== seen) {
    setSeen(result);
    if (result?.ok) {
      setName("");
      setLogin("");
      setEmail("");
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle render={<h2 />}>Thêm tài khoản</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          // Not `action={submit}`: React then resets the form, and the role shown stops matching `role`.
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            startTransition(() => submit(data));
          }}
        >
          <Field>
            <FieldLabel htmlFor="role">Vai trò</FieldLabel>
            <NativeSelect
              id="role"
              name="role"
              value={role}
              onChange={(e) => {
                setRole(e.target.value as Role);
                setEmail("");
              }}
            >
              {(["lecturer", "student", "admin"] as const).map((r) => (
                <NativeSelectOption key={r} value={r}>
                  {ROLE_LABEL[r]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="name">Họ và tên</FieldLabel>
            <Input
              id="name"
              name="name"
              required
              minLength={2}
              maxLength={255}
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          {role === "student" && (
            <Field>
              <FieldLabel htmlFor="studentCode">Mã số sinh viên</FieldLabel>
              <Input
                id="studentCode"
                name="studentCode"
                required
                maxLength={50}
                autoComplete="off"
                value={login}
                onChange={(e) => setLogin(e.target.value)}
              />
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="email">Email Google</FieldLabel>
            <Input
              id="email"
              name="email"
              type="email"
              required={role !== "student"}
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <FieldDescription>
              {role === "admin"
                ? "Tài khoản Google bất kỳ"
                : role === "lecturer"
                  ? `Phải có đuôi @${domains.lecturer}`
                  : `Để trống nếu là MSSV@${domains.student}`}
            </FieldDescription>
          </Field>
          <div aria-live="polite">
            {result && (
              <Alert variant={result.ok ? "default" : "destructive"}>
                <AlertDescription>{result.message}</AlertDescription>
              </Alert>
            )}
          </div>
          <Button type="submit" className="w-full" loading={pending}>
            Thêm tài khoản
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
