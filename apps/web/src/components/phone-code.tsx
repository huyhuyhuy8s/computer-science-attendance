"use client";

import { Button } from "@cone-labs/design/button";
import { CheckIcon } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { encode } from "uqr";
import { phoneCodeAction, phoneLinkedAction } from "@app/(app)/student/phone/actions";

type Made = Awaited<ReturnType<typeof phoneCodeAction>>;
type State = "waiting" | "linked" | "expired";

/** Made in the browser on arrival, not while rendering: loading a page must not create codes. */
export function PhoneCode() {
  const [made, setMade] = useState<Made | null>(null);
  const [state, setState] = useState<State>("waiting");
  const [pending, start] = useTransition();
  const make = () =>
    start(async () => {
      setMade(await phoneCodeAction());
      setState("waiting");
    });
  useEffect(make, []);

  useEffect(() => {
    if (!made || state !== "waiting") return;
    const timer = setInterval(() => {
      if (Date.now() >= made.expiresAt) return setState("expired");
      if (document.visibilityState === "visible")
        phoneLinkedAction(made.code).then(
          (linked) => linked && Date.now() < made.expiresAt && setState("linked"),
          () => {}, // offline for a moment: ask again next time
        );
    }, 2500);
    return () => clearInterval(timer);
  }, [made, state]);

  if (state === "linked")
    return (
      <p className="flex items-center gap-4 text-xl font-semibold" aria-live="polite">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
          <CheckIcon className="size-8" strokeWidth={2.5} aria-hidden />
        </span>
        Đã kết nối. Làm tiếp trên điện thoại.
      </p>
    );
  if (!made || state === "expired")
    return (
      <div className="grid aspect-square w-full max-w-xs place-items-center rounded-2xl bg-card" aria-live="polite">
        <Button size="lg" loading={pending} onClick={make}>
          Tạo mã mới
        </Button>
      </div>
    );
  const page = `${window.location.origin}/link-phone`;
  return (
    <div className="max-w-xs space-y-4">
      {/* After "#", so the code never reaches a server log. */}
      <QrCode text={`${page}#${made.code}`} />
      <p className="text-sm text-muted-foreground">
        Hoặc mở <span className="break-all text-foreground">{page.replace("https://", "")}</span> và nhập{" "}
        <strong className="tracking-widest whitespace-nowrap text-foreground">
          {made.code.slice(0, 4)}-{made.code.slice(4)}
        </strong>
        . Đừng gửi mã cho ai.
      </p>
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
