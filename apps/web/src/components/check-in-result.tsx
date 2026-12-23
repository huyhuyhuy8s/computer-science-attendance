import { CheckIcon, CircleAlertIcon } from "lucide-react";
import type { AttendanceStatus } from "@lib/attendance";
import { STATUS_LABEL } from "@lib/labels";
import { formatClock } from "@lib/time";

type Props = { status: AttendanceStatus; at?: Date; name?: string; className?: string };

export function CheckInResult({ status, at, name, className }: Props) {
  const flagged = status === "flagged";
  const Icon = flagged ? CircleAlertIcon : CheckIcon;
  return (
    <div className="space-y-1 text-center" aria-live="polite">
      <span
        className={`mx-auto mb-5 grid size-28 place-items-center rounded-full ${status === "present" ? "bg-primary text-primary-foreground" : "bg-stage-late text-signal-foreground"}`}
      >
        <Icon className="size-16" strokeWidth={2.5} aria-hidden />
      </span>
      {name && <p className="text-xl font-medium">{name}</p>}
      <p className="text-4xl font-semibold tracking-tight">{STATUS_LABEL[status]}</p>
      <p className="text-lg text-muted-foreground">{[className, at && formatClock(at)].filter(Boolean).join(", ")}</p>
      {flagged && <p className="pt-3">Giảng viên sẽ xem lại. Bạn không cần làm gì thêm.</p>}
    </div>
  );
}
