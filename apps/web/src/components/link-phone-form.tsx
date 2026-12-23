"use client";

import { Alert, AlertDescription } from "@cone-labs/design/alert";
import { Button } from "@cone-labs/design/button";
import { Field, FieldLabel } from "@cone-labs/design/field";
import { Input } from "@cone-labs/design/input";
import { useEffect, useRef, useState } from "react";
import { authClient } from "@lib/auth-client";

export function LinkPhoneForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  // From the QR code. Still needs a tap, so opening a link alone never signs anyone in.
  useEffect(() => {
    const code = window.location.hash.slice(1);
    if (!code || !input.current) return;
    input.current.value = code;
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  async function link(code: string) {
    setBusy(true);
    setError(null);
    const { error } = await authClient.$fetch("/phone-link", { method: "POST", body: { code } });
    if (!error) return window.location.assign("/student");
    setBusy(false);
    setError(
      error.status === 400
        ? "Mã không đúng hoặc đã hết hạn. Hãy lấy mã mới."
        : "Chưa kết nối được. Hãy đợi một phút rồi thử lại.",
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void link(new FormData(e.currentTarget).get("code") as string);
      }}
    >
      <Field>
        <FieldLabel htmlFor="code">Mã 8 ký tự</FieldLabel>
        <Input
          ref={input}
          id="code"
          name="code"
          required
          maxLength={20}
          autoComplete="one-time-code"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          placeholder="ABCD-2345"
          className="h-14 text-center text-2xl font-semibold tracking-widest uppercase"
        />
      </Field>
      <div aria-live="polite">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </div>
      <Button type="submit" size="lg" className="h-14 w-full text-lg" loading={busy}>
        Kết nối
      </Button>
    </form>
  );
}
