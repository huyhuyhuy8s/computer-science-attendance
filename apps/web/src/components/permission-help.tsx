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

/** Where the switch is, with the labels each phone uses. iPhone: support.apple.com/vi-vn/guide/iphone/iphb01fc3c85 */
function stepsFor(permission: Permission, agent: string): string[] {
  const name = NAME[permission];
  if (/iPhone|iPad/.test(agent)) {
    const services = `Mở Cài đặt của iPhone → Quyền riêng tư & Bảo mật → Dịch vụ định vị. Bật lên, rồi chọn ${/CriOS/.test(agent) ? "Chrome" : "mục Safari"} → Khi dùng ứng dụng.`;
    if (/CriOS/.test(agent))
      return permission === "location" ? [services] : ["Mở Cài đặt của iPhone → Ứng dụng → Chrome, bật Camera."];
    const site = `Chạm nút ở cạnh trái thanh địa chỉ → Cài đặt trang web → ${name} → Cho phép.`;
    return permission === "location" ? [site, services] : [site];
  }
  const site = `Chạm biểu tượng bên trái thanh địa chỉ → Quyền → ${name} → Cho phép.`;
  return permission === "location" ? ["Bật Vị trí của điện thoại.", site] : [site];
}

/**
 * A blocked permission is refused at once, without a prompt, and only the person can change that.
 * Reloads instead of retrying: Safari keeps a refusal for as long as the page is open.
 */
export function PermissionHelp({ permission }: { permission: Permission }) {
  return (
    <div className="space-y-4 text-left">
      <div role="alert" className="space-y-2 rounded-xl bg-stage-late p-4 text-signal-foreground">
        <p className="font-semibold">{NAME[permission]} đang bị chặn</p>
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
