import { CalendarOffIcon, CheckIcon, CircleAlertIcon, ClockIcon, MinusIcon, XIcon } from "lucide-react";
import type { AttendanceStatus } from "@lib/attendance";
import { STATUS_LABEL } from "@lib/labels";

/** Shape and word carry the meaning; colour only helps. */
export const STATUS_STYLE: Record<AttendanceStatus, { Icon: typeof CheckIcon; text: string; soft: string }> = {
  present: { Icon: CheckIcon, text: "text-success", soft: "bg-success/12" },
  late: { Icon: ClockIcon, text: "text-warning", soft: "bg-warning/12" },
  absent: { Icon: XIcon, text: "text-destructive", soft: "bg-destructive/10" },
  excused: { Icon: CalendarOffIcon, text: "text-info", soft: "bg-info/10" },
  flagged: { Icon: CircleAlertIcon, text: "text-review", soft: "bg-review/10" },
  pending: { Icon: MinusIcon, text: "text-muted-foreground", soft: "bg-muted" },
};

export function StatusBadge({ status }: { status: AttendanceStatus }) {
  const { Icon, text, soft } = STATUS_STYLE[status];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-sm font-medium whitespace-nowrap ${text} ${soft}`}
    >
      <Icon className="size-4" aria-hidden /> {STATUS_LABEL[status]}
    </span>
  );
}

/** Only the mark, for tables and strips. */
export function StatusMark({ status, label }: { status: AttendanceStatus; label?: string }) {
  const { Icon, text, soft } = STATUS_STYLE[status];
  return (
    <span className={`inline-grid size-7 shrink-0 place-items-center rounded-md ${text} ${soft}`} title={label}>
      <Icon className="size-4" aria-hidden />
      <span className="sr-only">{label ?? STATUS_LABEL[status]}</span>
    </span>
  );
}
