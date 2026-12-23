import { CircleAlertIcon } from "lucide-react";

export function InAppNotice() {
  return (
    <div role="note" className="flex gap-3 rounded-xl bg-stage-late p-4 text-signal-foreground">
      <CircleAlertIcon className="size-6 shrink-0" aria-hidden />
      <p>
        Bạn đang mở trang trong một ứng dụng khác, camera có thể không chạy. Hãy mở menu của ứng dụng và chọn mở bằng
        Chrome hoặc Safari.
      </p>
    </div>
  );
}
