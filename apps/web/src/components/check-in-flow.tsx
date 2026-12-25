"use client";

import { Button } from "@cone-labs/design/button";
import { CircleAlertIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { beginWalkUpAction } from "@app/actions";
import { beginCheckInAction } from "@app/(app)/student/actions";
import { CameraScreen } from "@components/camera-screen";
import { CheckInResult } from "@components/check-in-result";
import { BIG_BUTTON } from "@components/link-button";
import { type Permission, PermissionDenied, PermissionHelp } from "@components/permission-help";
import type { AttendanceStatus } from "@lib/attendance";
import { upload } from "@lib/camera";
import type { ScanStep, Turn } from "@lib/face";

type Result = {
  status: AttendanceStatus;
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
      // "Unavailable" is what some phones answer when their location is switched off.
      (e) =>
        reject(
          e.code === e.TIMEOUT
            ? new Error("Không xác định được vị trí. Hãy lại gần cửa sổ rồi thử lại.")
            : new PermissionDenied("location"),
        ),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 30_000 },
    );
  });
}

/** One button. With a session: the signed-in student's. Without: whoever it is, by face (ADR 0013). */
export function CheckInFlow({ sessionId }: { sessionId?: string }) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const [scan, setScan] = useState<Scan | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<Permission | null>(null);
  const steps = useMemo<ScanStep[]>(() => (scan ? ["front", scan.turn] : []), [scan]);

  async function start() {
    setStarting(true);
    setError(null);
    try {
      const where = await locate();
      const begin = () => (sessionId ? beginCheckInAction(sessionId) : beginWalkUpAction(where));
      // A dropped connection is a TypeError. Common on a phone, and starting twice is harmless.
      const challenge = await begin().catch((e: unknown) => {
        if (e instanceof TypeError) return begin();
        throw e;
      });
      if ("message" in challenge) throw new Error(challenge.message);
      setScan({ ...challenge, where });
    } catch (e) {
      if (e instanceof PermissionDenied) setBlocked(e.permission);
      else setError(e instanceof TypeError ? "Mất kết nối mạng, vui lòng thử lại" : (e as Error).message);
    } finally {
      setStarting(false);
    }
  }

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
      if (sessionId) router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
    setScan(null);
  }

  if (blocked) return <PermissionHelp permission={blocked} />;
  if (scan)
    return (
      <CameraScreen
        steps={steps}
        walkUpToken={sessionId ? undefined : scan.token}
        onDone={(photos) => void send(photos)}
        onCancel={() => setScan(null)}
      />
    );
  if (result)
    return (
      <div className="space-y-8">
        <CheckInResult {...result} at={new Date(result.at)} />
        {!sessionId && (
          <Button size="lg" variant="outline" className="h-14 w-full text-lg" onClick={() => setResult(null)}>
            Xong
          </Button>
        )}
      </div>
    );
  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="flex gap-3 rounded-xl bg-stage-late p-4 text-signal-foreground">
          <CircleAlertIcon className="size-6 shrink-0" aria-hidden />
          <p>{error}</p>
        </div>
      )}
      <Button size="lg" className={BIG_BUTTON} loading={starting} onClick={() => void start()}>
        {error ? "Thử lại" : "Điểm danh"}
      </Button>
      {error && <p className="text-center text-muted-foreground">Vẫn không được? Báo giảng viên điểm danh tay.</p>}
    </div>
  );
}
