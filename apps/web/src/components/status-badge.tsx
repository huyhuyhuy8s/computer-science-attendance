import { Badge } from "@cone-labs/design/badge";
import type { AttendanceStatus } from "@lib/attendance";
import { STATUS_LABEL } from "@lib/labels";

const COLOR: Record<AttendanceStatus, string> = {
  present: "text-success",
  late: "text-warning",
  absent: "text-destructive",
  excused: "text-info",
  flagged: "text-warning",
  pending: "text-muted-foreground",
};

export function StatusBadge({ status }: { status: AttendanceStatus }) {
  return (
    <Badge variant="outline" className={`shrink-0 ${COLOR[status]}`}>
      {STATUS_LABEL[status]}
    </Badge>
  );
}
