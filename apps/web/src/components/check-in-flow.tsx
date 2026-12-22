"use client";

import { Alert, AlertDescription } from "@cone-labs/design/alert";
import { Button } from "@cone-labs/design/button";
import { CheckIcon, ClockIcon, ScanFaceIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { beginCheckInAction } from "@app/(app)/student/check-in/[id]/actions";
import { FaceCapture } from "@components/face-capture";
import { LinkButton } from "@components/link-button";
import type { AttendanceStatus } from "@lib/attendance";
import { upload } from "@lib/camera";
import type { ScanStep, Turn } from "@lib/face";
import { FLAG_LABEL, STATUS_LABEL } from "@lib/labels";
import { formatClock } from "@lib/time";
import type { Flag } from "@db/schema";

type Result = { status: AttendanceStatus; flags: Flag[]; at: string };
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
    const Icon = flagged ? ClockIcon : CheckIcon;
    return (
      <div className="space-y-6 py-10 text-center" aria-live="polite">
        <Icon className={`mx-auto size-20 ${flagged ? "text-warning" : "text-success"}`} aria-hidden />
        <div className="space-y-2">
          <p className="text-3xl font-semibold">{STATUS_LABEL[result.status]}</p>
          <p className="text-muted-foreground">Điểm danh lúc {formatClock(new Date(result.at))}</p>
          {flagged && (
            <p>Giảng viên cần xem lại trước khi được tính: {result.flags.map((f) => FLAG_LABEL[f]).join(", ")}.</p>
          )}
        </div>
        <LinkButton href="/student" variant="outline" size="lg" className="w-full">
          Về trang chính
        </LinkButton>
      </div>
    );
  }
  if (scan) return <FaceCapture steps={steps} onDone={(photos) => void send(photos)} />;
  return (
    <div className="space-y-4">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Button size="lg" className="h-16 w-full text-lg" loading={starting} onClick={() => void start()}>
        <ScanFaceIcon /> {error ? "Thử lại" : "Bắt đầu"}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Điện thoại sẽ hỏi quyền vị trí và camera. Hãy chọn cho phép.
      </p>
    </div>
  );
}
