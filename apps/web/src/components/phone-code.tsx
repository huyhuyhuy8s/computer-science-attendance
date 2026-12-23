"use client";

import { Button } from "@cone-labs/design/button";
import { toast } from "@cone-labs/design/sonner";
import { useState, useTransition } from "react";
import { phoneCodeAction } from "@app/(app)/student/phone/actions";

export function PhoneCode({ address }: { address: string }) {
  const [made, setMade] = useState<{ code: string; until: string } | null>(null);
  const [pending, start] = useTransition();
  const shown = made && `${made.code.slice(0, 4)}-${made.code.slice(4)}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(shown!);
      toast({ type: "success", title: "Đã sao chép mã" });
    } catch {
      toast({ type: "error", title: "Không sao chép được, hãy nhập mã bằng tay." });
    }
  }

  return (
    <div className="space-y-6">
      <ol className="list-decimal space-y-3 pl-5">
        <li>
          Trên điện thoại, mở Chrome hoặc Safari và vào <strong className="break-all">{address}</strong>
        </li>
        <li>Nhập mã dưới đây. Đừng gửi mã cho người khác.</li>
      </ol>
      <div aria-live="polite">
        {made && (
          <div className="space-y-1 rounded-2xl bg-card p-6 text-center">
            <p className="text-4xl font-semibold tracking-widest tabular-nums">{shown}</p>
            <p className="text-muted-foreground">Dùng một lần, hết hạn lúc {made.until}</p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {made && (
          <Button size="lg" className="h-12" onClick={() => void copy()}>
            Sao chép mã
          </Button>
        )}
        <Button
          size="lg"
          className="h-12"
          variant={made ? "outline" : "default"}
          loading={pending}
          onClick={() => start(async () => setMade(await phoneCodeAction()))}
        >
          {made ? "Lấy mã mới" : "Lấy mã"}
        </Button>
      </div>
    </div>
  );
}
