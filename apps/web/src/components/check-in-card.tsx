import { CheckIcon, CircleAlertIcon, ScanFaceIcon } from "lucide-react";
import { LinkButton } from "@components/link-button";
import { CheckInWindow, ON_STAGE, Stage } from "@components/stage";
import { FLAG_LABEL, STATUS_LABEL } from "@lib/labels";
import { formatClock, formatDay, localDate } from "@lib/time";
import type { studentHome } from "@server/student-home";

type Home = Awaited<ReturnType<typeof studentHome>>;

const BIG = `h-16 w-full rounded-2xl text-xl font-semibold ${ON_STAGE.primary}`;

/** The one thing to do now: check in, or why that isn't possible yet. */
export function CheckInCard({ home, now }: { home: Home; now: Date }) {
  const { current, scanned } = home;
  const next = home.upcoming[0];

  if (!scanned)
    return (
      <Panel
        title="Đăng ký khuôn mặt"
        detail={
          current
            ? `${current.cls.name} đang điểm danh. Đăng ký một lần, khoảng nửa phút, rồi điểm danh ngay.`
            : "Quét một lần, khoảng nửa phút. Sau đó bạn tự điểm danh ở mọi buổi học."
        }
      >
        <LinkButton href="/student/face" size="lg" className={BIG}>
          <ScanFaceIcon className="size-6" /> Quét khuôn mặt
        </LinkButton>
        <LinkButton
          href="/student/phone"
          size="lg"
          className={`mt-3 h-14 w-full text-lg max-md:hidden ${ON_STAGE.quiet}`}
        >
          Quét bằng điện thoại
        </LinkButton>
      </Panel>
    );

  if (current) {
    const { cls, session, row } = current;
    const detail = `Bắt đầu ${formatClock(session.startsAt)}${session.room ? `, phòng ${session.room}` : ""}`;
    if (row.checkIn || row.correction) {
      const flagged = row.status === "flagged";
      const Icon = flagged ? CircleAlertIcon : CheckIcon;
      return (
        <Panel title={cls.name} detail={detail}>
          <div className="flex items-center gap-4">
            <span
              className={`grid size-16 shrink-0 place-items-center rounded-full text-signal-foreground ${flagged || row.status === "late" ? "bg-stage-late" : "bg-signal"}`}
            >
              <Icon className="size-9" strokeWidth={2.5} aria-hidden />
            </span>
            <p>
              <span className="block text-2xl font-semibold">{STATUS_LABEL[row.status]}</span>
              <span className="text-stage-muted">
                {row.checkIn ? `Điểm danh lúc ${formatClock(row.checkIn.at)}` : "Giảng viên đã ghi nhận"}
              </span>
            </p>
          </div>
          {flagged && row.checkIn && (
            <p className="mt-4 text-stage-muted">
              Giảng viên sẽ xem lại: {row.checkIn.flags.map((f) => FLAG_LABEL[f].toLowerCase()).join(", ")}.
            </p>
          )}
        </Panel>
      );
    }
    const late = now > session.onTimeUntil;
    return (
      <Panel title={cls.name} detail={detail}>
        <CheckInWindow session={session} now={now} />
        <LinkButton href={`/student/check-in/${session.id}?start=1`} size="lg" className={`mt-4 md:hidden ${BIG}`}>
          <ScanFaceIcon className="size-6" /> Điểm danh
        </LinkButton>
        <div className="space-y-4 pt-4 max-md:hidden">
          <p className="text-lg font-medium">Hãy mở trang này trên điện thoại để điểm danh.</p>
          <LinkButton href="/student/phone" size="lg" className={ON_STAGE.quiet}>
            Kết nối điện thoại
          </LinkButton>
        </div>
        <p className="mt-3 text-center text-stage-muted md:text-left">
          {late ? "Đã quá giờ, điểm danh bây giờ tính là đi trễ." : "Điểm danh bây giờ tính là có mặt."}
        </p>
      </Panel>
    );
  }

  if (next) {
    const today = localDate(next.meeting.startsAt) === localDate(now);
    return (
      <Panel
        title={next.cls.name}
        detail={`${today ? "Hôm nay" : formatDay(next.meeting.startsAt)}, ${formatClock(next.meeting.startsAt)}${next.meeting.room ? `, phòng ${next.meeting.room}` : ""}`}
      >
        <p className="text-lg">
          Mở điểm danh lúc <span className="font-semibold tabular-nums">{formatClock(next.opensAt)}</span>
          {!today && `, ${formatDay(next.opensAt)}`}
        </p>
      </Panel>
    );
  }

  return home.classes.length ? (
    <Panel title="Chưa có buổi học sắp tới" detail="Lịch học trong hai tuần tới sẽ hiện ở đây." />
  ) : (
    <Panel title="Bạn chưa có lớp nào" detail="Giảng viên sẽ thêm bạn vào lớp, hoặc bạn tự xin tham gia.">
      <LinkButton href="/student/join" size="lg" className={BIG}>
        Tìm lớp
      </LinkButton>
    </Panel>
  );
}

function Panel({ title, detail, children }: { title: string; detail: string; children?: React.ReactNode }) {
  return (
    <Stage>
      <h1 className="text-2xl font-semibold text-balance">{title}</h1>
      <p className="mt-1 text-stage-muted">{detail}</p>
      {children && <div className="mt-6 md:max-w-xl">{children}</div>}
    </Stage>
  );
}
