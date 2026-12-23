"use client";

import { Button } from "@cone-labs/design/button";
import { useEffect, useState, useTransition } from "react";
import { encode } from "uqr";
import { phoneCodeAction } from "@app/(app)/student/phone/actions";

/** Made in the browser on arrival, not while rendering: loading a page must not create codes. */
export function PhoneCode({ page }: { page: string }) {
  const [made, setMade] = useState<{ code: string; until: string } | null>(null);
  const [pending, start] = useTransition();
  const make = () => start(async () => setMade(await phoneCodeAction()));
  useEffect(make, []);

  return (
    <div className="space-y-6">
      <ol className="list-decimal space-y-2 pl-5">
        <li>Mở camera của điện thoại và quét mã này.</li>
        <li>Bấm vào đường dẫn hiện ra, rồi bấm “Kết nối”.</li>
      </ol>
      <div className="w-full max-w-xs space-y-4" aria-live="polite">
        {/* After "#", so the code never reaches a server log. */}
        {made ? (
          <QrCode text={`${page}#${made.code}`} />
        ) : (
          <div className="aspect-square animate-pulse rounded-2xl bg-card motion-reduce:animate-none" />
        )}
        <p className="text-center text-muted-foreground">
          {made ? `Dùng một lần, hết hạn lúc ${made.until}. Đừng gửi cho người khác.` : "Đang tạo mã…"}
        </p>
      </div>
      {made && (
        <p>
          Không quét được? Vào <strong className="break-all">{page.replace("https://", "")}</strong> trên điện thoại và
          nhập{" "}
          <strong className="text-xl tracking-widest whitespace-nowrap">
            {made.code.slice(0, 4)}-{made.code.slice(4)}
          </strong>
        </p>
      )}
      <Button size="lg" variant="outline" className="h-12" loading={pending} onClick={make}>
        Tạo mã mới
      </Button>
    </div>
  );
}

/** Black on white in both themes: many phone cameras can't read an inverted code. */
function QrCode({ text }: { text: string }) {
  const { data, size } = encode(text, { ecc: "M", border: 3 });
  const dark = data.flatMap((row, y) => row.flatMap((on, x) => (on ? `M${x} ${y}h1v1h-1z` : []))).join("");
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label="Mã QR để đăng nhập trên điện thoại"
      shapeRendering="crispEdges"
      className="w-full rounded-2xl border bg-white"
    >
      <path d={dark} fill="#000" />
    </svg>
  );
}
