"use client";

import { Button } from "@cone-labs/design/button";
import { CheckIcon, CircleAlertIcon, MapPinIcon, ScanFaceIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { beginCheckInAction } from "@app/(app)/student/check-in/[id]/actions";
import { FaceCapture } from "@components/face-capture";
import { LinkButton } from "@components/link-button";
import { ON_STAGE } from "@components/stage";
import type { AttendanceStatus } from "@lib/attendance";
import { upload } from "@lib/camera";
import type { ScanStep, Turn } from "@lib/face";
import { FLAG_LABEL, STATUS_LABEL } from "@lib/labels";
import { formatClock } from "@lib/time";
import type { Flag } from "@db/schema";

type Result = { status: AttendanceStatus; flags: Flag[]; at: string; faceScore: number };
type Scan = { token: string; turn: Turn; position: GeolocationCoordinates };

function locate(): Promise<GeolocationCoordinates> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve(p.coords),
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

export function CheckInFlow({ sessionId }: { sessionId: string }) {
  const [starting, setStarting] = useState(false);
  const [scan, setScan] = useState<Scan | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const steps = useMemo<ScanStep[]>(() => (scan ? ["front", scan.turn] : []), [scan]);

  async function start() {
    setStarting(true);
    setError(null);
    try {
      const position = await locate();
      const challenge = await beginCheckInAction(sessionId);
      if ("message" in challenge) throw new Error(challenge.message);
      setScan({ ...challenge, position });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  }

  async function send(photos: Partial<Record<ScanStep, Blob>>) {
    if (!scan) return;
    const { latitude, longitude, accuracy } = scan.position;
    try {
      const saved = await upload<Result>("/api/check-in", {
        sessionId,
        token: scan.token,
        latitude: String(latitude),
        longitude: String(longitude),
        accuracy: String(accuracy),
        front: photos.front!,
        turned: photos[scan.turn]!,
      });
      setResult(saved);
    } catch (e) {
      setError((e as Error).message);
    }
    setScan(null);
  }

  if (result) {
    const flagged = result.status === "flagged";
    const good = result.status === "present";
    const Icon = flagged ? CircleAlertIcon : CheckIcon;
    return (
      <div className="space-y-8" aria-live="polite">
        <div className="text-center">
          <span
            className={`mx-auto grid size-28 place-items-center rounded-full text-signal-foreground ${good ? "bg-signal" : "bg-stage-late"}`}
          >
            <Icon className="size-16" strokeWidth={2.5} aria-hidden />
          </span>
          <p className="mt-5 text-4xl font-semibold tracking-tight">{STATUS_LABEL[result.status]}</p>
          <p className="mt-1 text-lg text-stage-muted">Điểm danh lúc {formatClock(new Date(result.at))}</p>
        </div>
        <ul className="space-y-3 border-t border-stage-line pt-6">
          <Checked ok={!result.flags.includes("location_uncertain")}>
            {result.flags.includes("location_uncertain") ? "Vị trí không rõ ràng" : "Đang ở trường"}
          </Checked>
          <Checked ok={!result.flags.includes("face_borderline")}>
            Khuôn mặt giống {result.faceScore.toFixed(2).replace(".", ",")} trên thang 1
          </Checked>
          <Checked ok>Quay đầu đúng hướng được yêu cầu</Checked>
          {result.flags
            .filter((f) => f !== "location_uncertain" && f !== "face_borderline")
            .map((f) => (
              <Checked key={f} ok={false}>
                {FLAG_LABEL[f]}
              </Checked>
            ))}
        </ul>
        {flagged && <p className="text-stage-muted">Giảng viên sẽ xem lại rồi mới tính. Bạn không cần làm gì thêm.</p>}
        <LinkButton href="/student" size="lg" className={`h-14 w-full text-lg ${ON_STAGE.quiet}`}>
          Xong
        </LinkButton>
      </div>
    );
  }
  if (scan) return <FaceCapture steps={steps} onDone={(photos) => void send(photos)} />;
  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="flex gap-3 rounded-xl bg-stage-late p-4 text-signal-foreground">
          <CircleAlertIcon className="size-6 shrink-0" aria-hidden />
          <p>{error}</p>
        </div>
      )}
      <ol className="space-y-4">
        {[
          { Icon: MapPinIcon, text: "Kiểm tra bạn đang ở trường. Toạ độ không được lưu." },
          { Icon: ScanFaceIcon, text: "Nhìn thẳng, rồi quay mặt theo mũi tên." },
        ].map(({ Icon, text }) => (
          <li key={text} className="flex items-center gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-stage-line">
              <Icon className="size-6" aria-hidden />
            </span>
            {text}
          </li>
        ))}
      </ol>
      <Button
        size="lg"
        className={`h-16 w-full rounded-2xl text-xl font-semibold ${ON_STAGE.primary}`}
        loading={starting}
        onClick={() => void start()}
      >
        {error ? "Thử lại" : "Bắt đầu"}
      </Button>
      <p className="text-center text-sm text-stage-muted">Khi được hỏi, hãy cho phép dùng vị trí và camera.</p>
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
