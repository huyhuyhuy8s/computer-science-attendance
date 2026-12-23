"use client";

import { Alert, AlertDescription } from "@cone-labs/design/alert";
import { Button } from "@cone-labs/design/button";
import { Input } from "@cone-labs/design/input";
import { useState, useSyncExternalStore } from "react";
import { BIG_BUTTON } from "@components/link-button";
import { authClient } from "@lib/auth-client";

/**
 * Signs in with a code from the computer. From the QR code there is only something to confirm:
 * opening a link alone never signs anyone in. `children`: the page for everybody else.
 */
export function LinkPhone({ children }: { children: React.ReactNode }) {
  const scanned = useSyncExternalStore(
    (changed) => {
      window.addEventListener("hashchange", changed);
      return () => window.removeEventListener("hashchange", changed);
    },
    () => window.location.hash.slice(1),
    () => "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function link(code: string) {
    setBusy(true);
    setError(null);
    const { data, error } = await authClient.$fetch("/phone-link", { method: "POST", body: { code } });
    if (data) return window.location.assign("/student");
    setBusy(false);
    setError(
      error?.status === 400
        ? "Mã không đúng hoặc đã hết hạn. Hãy lấy mã mới trên máy tính."
        : "Chưa kết nối được. Hãy kiểm tra mạng rồi thử lại.",
    );
  }

  const alert = (
    <div aria-live="polite">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </div>
  );
  if (scanned)
    return (
      <div className="space-y-4">
        <Button size="lg" className={BIG_BUTTON} loading={busy} onClick={() => void link(scanned)}>
          Đăng nhập trên máy này
        </Button>
        {alert}
      </div>
    );
  return (
    <>
      {children}
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center justify-center font-medium text-primary">
          Nhập mã từ máy tính
        </summary>
        <form
          className="space-y-3 pt-2"
          onSubmit={(e) => {
            e.preventDefault();
            void link(new FormData(e.currentTarget).get("code") as string);
          }}
        >
          <div className="flex gap-2">
            <Input
              name="code"
              aria-label="Mã 8 ký tự"
              required
              maxLength={20}
              autoComplete="one-time-code"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              placeholder="ABCD-2345"
              className="h-12 text-center font-semibold tracking-widest uppercase"
            />
            <Button type="submit" size="lg" className="h-12" loading={busy}>
              Đăng nhập
            </Button>
          </div>
          {alert}
        </form>
      </details>
    </>
  );
}
