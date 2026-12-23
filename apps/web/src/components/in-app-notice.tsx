import { CircleAlertIcon } from "lucide-react";

export function InAppNotice() {
  return (
    <div role="note" className="flex gap-3 rounded-xl bg-stage-late p-4 text-signal-foreground">
      <CircleAlertIcon className="size-6 shrink-0" aria-hidden />
      <p>Hãy mở trang này bằng Chrome hoặc Safari. Camera có thể không chạy trong ứng dụng chat.</p>
    </div>
  );
}
