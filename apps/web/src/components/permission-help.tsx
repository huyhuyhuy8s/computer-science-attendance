"use client";

import { Button } from "@cone-labs/design/button";
import { BIG_BUTTON } from "@components/link-button";

export type Permission = "location" | "camera";

export class PermissionDenied extends Error {
  constructor(readonly permission: Permission) {
    super(`${permission} is blocked`);
  }
}

const NAME: Record<Permission, string> = { location: "Vị trí", camera: "Camera" };

/**
 * Where the switch is, with the labels each phone uses, the likeliest fix first. The iPhone steps are
 * walked through on a real Safari by scripts/iphone.mjs.
 */
function stepsFor(permission: Permission, agent: string): string[] {
  const name = NAME[permission];
  const again = `Bấm “Tải lại trang”, làm lại và chọn Cho phép.`;
  if (/iPhone|iPad/.test(agent)) {
    const chrome = /CriOS/.test(agent);
    const phone =
      permission === "location" &&
      `Vẫn bị chặn: mở Cài đặt của iPhone → Quyền riêng tư & Bảo mật → Dịch vụ định vị. Bật lên, rồi chọn ${chrome ? "Chrome" : "Trang web Safari"} → Khi dùng Ứng dụng.`;
    const app = chrome
      ? permission === "camera" && "Vẫn bị chặn: mở Cài đặt của iPhone → Ứng dụng → Chrome, bật Camera."
      : `Vẫn bị chặn: mở Cài đặt của iPhone → Ứng dụng → Safari → ${name} → Hỏi.`;
    return [again, phone, app].filter((step) => step !== false);
  }
  const site = `Vẫn bị chặn: chạm biểu tượng bên trái thanh địa chỉ → Quyền → ${name} → Cho phép.`;
  return permission === "location" ? ["Bật Vị trí của điện thoại.", again, site] : [again, site];
}

/**
 * A blocked permission is refused at once, without a prompt, and only the person can change that.
 * Reloads instead of retrying: after a refusal Safari only asks again on a fresh page.
 */
export function PermissionHelp({ permission }: { permission: Permission }) {
  return (
    <div className="space-y-4 text-left">
      <div role="alert" className="space-y-2 rounded-xl bg-stage-late p-4 text-signal-foreground">
        {/* One string: VoiceOver reads two pieces of text as two items. */}
        <p className="font-semibold">{`${NAME[permission]} đang bị chặn`}</p>
        <ol className="list-decimal space-y-2 pl-5">
          {stepsFor(permission, navigator.userAgent).map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>
      <Button size="lg" className={BIG_BUTTON} onClick={() => window.location.reload()}>
        Tải lại trang
      </Button>
    </div>
  );
}
