"use client";

import { Button } from "@cone-labs/design/button";
import { CheckIcon } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { encode } from "uqr";
import { phoneCodeAction, phoneLinkedAction } from "@app/(app)/student/phone/actions";
import { LinkButton } from "@components/link-button";

type Made = Awaited<ReturnType<typeof phoneCodeAction>>;
type State = "waiting" | "linked" | "expired";

/** Made in the browser on arrival, not while rendering: loading a page must not create codes. */
export function PhoneCode({ page }: { page: string }) {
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
      <div className="space-y-6" aria-live="polite">
        <div className="flex items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
            <CheckIcon className="size-8" strokeWidth={2.5} aria-hidden />
          </span>
          <div>
            <p className="text-2xl font-semibold">Đã kết nối điện thoại</p>
            <p className="text-muted-foreground">Làm tiếp trên điện thoại. Bạn có thể đóng trang này.</p>
          </div>
        </div>
        <LinkButton href="/student" size="lg" variant="outline" className="h-12">
          Về trang chính
        </LinkButton>
      </div>
    );
  return (
    <div className="space-y-6">
      <ol className="list-decimal space-y-2 pl-5">
        <li>Mở camera của điện thoại và quét mã này.</li>
        <li>Bấm vào đường dẫn hiện ra, rồi bấm “Kết nối”.</li>
      </ol>
      <div className="w-full max-w-xs space-y-4" aria-live="polite">
        {made && state === "waiting" ? (
          // After "#", so the code never reaches a server log.
          <QrCode text={`${page}#${made.code}`} />
        ) : (
          <div className="grid aspect-square place-items-center rounded-2xl bg-card p-6 text-center">
            {state === "expired" ? "Mã đã hết hạn. Hãy tạo mã mới." : "Đang tạo mã…"}
          </div>
        )}
        {made && state === "waiting" && (
          <p className="text-center text-muted-foreground">
            Dùng một lần, hết hạn lúc {made.until}. Đừng gửi cho người khác.
          </p>
        )}
      </div>
      {made && state === "waiting" && (
        <p>
          Không quét được? Vào <strong className="break-all">{page.replace("https://", "")}</strong> trên điện thoại và
          nhập{" "}
          <strong className="text-xl tracking-widest whitespace-nowrap">
            {made.code.slice(0, 4)}-{made.code.slice(4)}
          </strong>
        </p>
      )}
      <Button
        size="lg"
        variant={state === "expired" ? "default" : "outline"}
        className="h-12"
        loading={pending}
        onClick={make}
      >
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
