"use client";

import { Button } from "@cone-labs/design/button";
import { CheckIcon, CircleAlertIcon, MapPinIcon, ScanFaceIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { beginWalkUpAction } from "@app/check-in/actions";
import { beginCheckInAction } from "@app/(app)/student/check-in/[id]/actions";
import { CameraScreen } from "@components/camera-screen";
import { LinkButton } from "@components/link-button";
import { ON_STAGE } from "@components/stage";
import type { AttendanceStatus } from "@lib/attendance";
import { upload } from "@lib/camera";
import type { ScanStep, Turn } from "@lib/face";
import { FLAG_LABEL, STATUS_LABEL } from "@lib/labels";
import { formatClock } from "@lib/time";
import type { Flag } from "@db/schema";

type Result = {
  status: AttendanceStatus;
  flags: Flag[];
  at: string;
  name?: string;
  className?: string;
};
type Where = { latitude: string; longitude: string; accuracy: string };
type Scan = { token: string; turn: Turn; where: Where };

function locate(): Promise<Where> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({
          latitude: String(coords.latitude),
          longitude: String(coords.longitude),
          accuracy: String(coords.accuracy),
        }),
      (e) =>
        reject(
          new Error(
            e.code === e.PERMISSION_DENIED
              ? "Cần cho phép truy cập vị trí để điểm danh. Hãy bật quyền vị trí cho trang này rồi thử lại."
              : "Không xác định được vị trí. Hãy bật GPS, lại gần cửa sổ rồi thử lại.",
          ),
        ),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 30_000 },
    );
  });
}

type Props = {
  /** The signed-in student's session. Without one: whoever it is, recognised by face (ADR 0013). */
  sessionId?: string;
  /** The student already pressed "Điểm danh" on the page before. */
  startNow?: boolean;
  /** No class is taking attendance; only known up front without an account. */
  noClass?: boolean;
  /** Above and below the start button; out of the way once there is a result. */
  before?: React.ReactNode;
  after?: React.ReactNode;
};

export function CheckInFlow({ sessionId, startNow = false, noClass = false, before, after }: Props) {
  const [starting, setStarting] = useState(startNow);
  const [scan, setScan] = useState<Scan | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const steps = useMemo<ScanStep[]>(() => (scan ? ["front", scan.turn] : []), [scan]);

  const start = useCallback(async () => {
    setStarting(true);
    setError(null);
    try {
      const where = await locate();
      const challenge = await (sessionId ? beginCheckInAction(sessionId) : beginWalkUpAction(where));
      if ("message" in challenge) throw new Error(challenge.message);
      setScan({ ...challenge, where });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  }, [sessionId]);

  const started = useRef(false);
  useEffect(() => {
    if (!startNow || started.current) return;
    started.current = true;
    window.history.replaceState(null, "", window.location.pathname); // a reload doesn't start again
    void start();
  }, [startNow, start]);

  async function send(photos: Partial<Record<ScanStep, Blob>>) {
    if (!scan) return;
    try {
      const saved = await upload<Result>(sessionId ? "/api/check-in" : "/api/walk-up/check-in", {
        ...(sessionId && { sessionId, ...scan.where }),
        token: scan.token,
        front: photos.front!,
        turned: photos[scan.turn]!,
      });
      navigator.vibrate?.([40, 60, 40]);
      setResult(saved);
    } catch (e) {
      setError((e as Error).message);
    }
    setScan(null);
  }

  if (scan)
    return (
      <CameraScreen
        steps={steps}
        walkUpToken={sessionId ? undefined : scan.token}
        onDone={(photos) => void send(photos)}
        onCancel={() => setScan(null)}
      />
    );
  if (result) return <Outcome result={result} onDone={sessionId ? undefined : () => setResult(null)} />;
  return (
    <div className="space-y-8">
      {before}
      {error && (
        <div role="alert" className="flex gap-3 rounded-xl bg-stage-late p-4 text-signal-foreground">
          <CircleAlertIcon className="size-6 shrink-0" aria-hidden />
          <div className="space-y-1">
            <p>{error}</p>
            <p>Vẫn không được? Báo giảng viên để được điểm danh tay.</p>
          </div>
        </div>
      )}
      {noClass && !error ? (
        <div className="space-y-1 rounded-2xl border border-stage-line p-5">
          <p className="text-xl font-semibold">Chưa có lớp nào mở điểm danh</p>
          <p className="text-stage-muted">
            Điểm danh mở trước giờ học 30 phút. Trang này tự cập nhật, bạn không cần tải lại.
          </p>
        </div>
      ) : (
        <>
          {!error && (
            <ul className="space-y-4">
              {[
                { Icon: MapPinIcon, text: "Cho phép vị trí để biết bạn đang ở trường. Toạ độ không được lưu." },
                { Icon: ScanFaceIcon, text: "Cho phép camera, nhìn thẳng, rồi quay mặt theo mũi tên." },
              ].map(({ Icon, text }) => (
                <li key={text} className="flex items-center gap-4">
                  <span className="grid size-12 shrink-0 place-items-center rounded-full bg-stage-line">
                    <Icon className="size-6" aria-hidden />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
          )}
          <Button
            size="lg"
            className={`h-16 w-full rounded-2xl text-xl font-semibold ${ON_STAGE.primary}`}
            loading={starting}
            onClick={() => void start()}
          >
            {starting ? "Đang kiểm tra vị trí" : error ? "Thử lại" : "Điểm danh"}
          </Button>
        </>
      )}
      {after}
    </div>
  );
}

function Outcome({ result, onDone }: { result: Result; onDone?: () => void }) {
  const { status, flags } = result;
  const flagged = status === "flagged";
  const Icon = flagged ? CircleAlertIcon : CheckIcon;
  return (
    <div className="space-y-8" aria-live="polite">
      <div className="text-center">
        <span
          className={`mx-auto grid size-28 place-items-center rounded-full text-signal-foreground ${status === "present" ? "bg-signal" : "bg-stage-late"}`}
        >
          <Icon className="size-16" strokeWidth={2.5} aria-hidden />
        </span>
        {result.name && <p className="mt-5 text-2xl font-semibold text-balance">{result.name}</p>}
        <p className={`${result.name ? "mt-1" : "mt-5"} text-4xl font-semibold tracking-tight`}>
          {STATUS_LABEL[status]}
        </p>
        {result.className && <p className="mt-2 text-lg">{result.className}</p>}
        <p className="mt-1 text-lg text-stage-muted">Điểm danh lúc {formatClock(new Date(result.at))}</p>
      </div>
      <ul className="space-y-3 border-t border-stage-line pt-6">
        <Checked ok={!flags.includes("location_uncertain")}>
          {flags.includes("location_uncertain") ? FLAG_LABEL.location_uncertain : "Đang ở trường"}
        </Checked>
        <Checked ok={!flags.includes("face_borderline")}>
          {flags.includes("face_borderline") ? FLAG_LABEL.face_borderline : "Đúng khuôn mặt đã đăng ký"}
        </Checked>
        {flags
          .filter((f) => f !== "location_uncertain" && f !== "face_borderline")
          .map((f) => (
            <Checked key={f} ok={false}>
              {FLAG_LABEL[f]}
            </Checked>
          ))}
      </ul>
      <p className="text-center text-stage-muted">
        {flagged
          ? "Đã ghi nhận. Giảng viên sẽ xem lại rồi mới tính, bạn không cần làm gì thêm."
          : "Xong rồi, bạn có thể đóng trang này."}
      </p>
      {onDone ? (
        <Button size="lg" className={`h-14 w-full text-lg ${ON_STAGE.quiet}`} onClick={onDone}>
          Xong
        </Button>
      ) : (
        <LinkButton href="/student" size="lg" className={`h-14 w-full text-lg ${ON_STAGE.quiet}`}>
          Về trang chính
        </LinkButton>
      )}
    </div>
  );
}

function Checked({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  const Icon = ok ? CheckIcon : CircleAlertIcon;
  return (
    <li className="flex items-center gap-3">
      <Icon className={`size-5 shrink-0 ${ok ? "text-signal" : "text-stage-late"}`} aria-hidden />
      <span>{children}</span>
    </li>
  );
}
