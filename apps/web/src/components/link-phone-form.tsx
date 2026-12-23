"use client";

import { Alert, AlertDescription } from "@cone-labs/design/alert";
import { Button } from "@cone-labs/design/button";
import { Field, FieldLabel } from "@cone-labs/design/field";
import { Input } from "@cone-labs/design/input";
import { useState, useSyncExternalStore } from "react";
import { BIG_BUTTON } from "@components/link-button";
import { authClient } from "@lib/auth-client";

/**
 * Arriving from the QR code there is nothing to type, only to confirm: opening a link alone never
 * signs anyone in.
 */
export function LinkPhoneForm() {
  const scanned = useSyncExternalStore(
    () => () => {},
    () => window.location.hash.slice(1),
    () => "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function link(code: string) {
    setBusy(true);
    setError(null);
    const { data, error } = await authClient.$fetch<{ registered: boolean }>("/phone-link", {
      method: "POST",
      body: { code },
    });
    // Straight to the one thing left to do.
    if (data) return window.location.assign(data.registered ? "/student" : "/student/face");
    setBusy(false);
    if (error.status !== 400) return setError("Chưa kết nối được. Hãy kiểm tra mạng rồi thử lại.");
    setError(
      scanned
        ? "Mã này đã dùng rồi hoặc đã hết hạn. Hãy bấm “Tạo mã mới” trên máy tính rồi quét lại."
        : "Mã không đúng hoặc đã hết hạn. Hãy tạo mã mới trên máy tính.",
    );
  }

  return (
    <>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void link(scanned || (new FormData(e.currentTarget).get("code") as string));
        }}
      >
        {!scanned && (
          <Field>
            <FieldLabel htmlFor="code">Mã 8 ký tự</FieldLabel>
            <Input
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
        )}
        <div aria-live="polite">
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </div>
        <Button type="submit" size="lg" className={BIG_BUTTON} loading={busy}>
          Kết nối
        </Button>
      </form>
      {!scanned && (
        <p className="text-muted-foreground">
          Lấy mã: đăng nhập trang này trên máy tính, mở menu tài khoản, chọn “Kết nối điện thoại”.
        </p>
      )}
    </>
  );
}
