"use client";

import { Alert, AlertDescription } from "@cone-labs/design/alert";
import { Button } from "@cone-labs/design/button";
import { CheckIcon, ScanFaceIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CameraScreen } from "@components/camera-screen";
import { LinkButton } from "@components/link-button";
import { ON_STAGE } from "@components/stage";
import { upload } from "@lib/camera";
import { SCAN_STEPS, type ScanStep } from "@lib/face";

type Props = {
  again: boolean;
  /** Straight after agreeing: the button there already said the scan starts. */
  startNow: boolean;
  /** The session the student can check in to now, on this device. */
  openSession: string | null;
};

export function FaceScan({ again, startNow, openSession }: Props) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "scanning" | "done">(startNow ? "scanning" : "idle");
  const [error, setError] = useState<string | null>(null);

  async function save(photos: Partial<Record<ScanStep, Blob>>) {
    try {
      await upload("/api/face/scan", photos as Record<ScanStep, Blob>);
      setState("done");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setState("idle");
    }
  }

  if (state === "scanning")
    return <CameraScreen steps={SCAN_STEPS} onDone={(photos) => void save(photos)} onCancel={() => setState("idle")} />;
  if (state === "done")
    return (
      <div
        aria-live="polite"
        className="fixed inset-0 z-40 m-0! flex flex-col justify-center overflow-y-auto bg-stage p-6 text-center text-stage-foreground"
      >
        <div className="mx-auto w-full max-w-sm space-y-8">
          <span className="mx-auto grid size-28 place-items-center rounded-full bg-signal text-signal-foreground">
            <CheckIcon className="size-16" strokeWidth={2.5} aria-hidden />
          </span>
          <div className="space-y-3">
            <p className="text-3xl font-semibold tracking-tight">Đã đăng ký khuôn mặt</p>
            <p className="text-lg text-stage-muted text-pretty">
              {openSession
                ? "Lớp của bạn đang điểm danh. Bạn điểm danh được ngay bây giờ."
                : "Đến giờ học, mở trang này trên điện thoại rồi bấm Điểm danh. Không cần đăng nhập lại."}
            </p>
          </div>
          <div className="space-y-3">
            {openSession && (
              <LinkButton
                href={`/student/check-in/${openSession}?start=1`}
                size="lg"
                className={`h-16 w-full rounded-2xl text-xl font-semibold ${ON_STAGE.primary}`}
              >
                Điểm danh ngay
              </LinkButton>
            )}
            <LinkButton href="/student" size="lg" className={`h-14 w-full text-lg ${ON_STAGE.quiet}`}>
              {openSession ? "Để sau" : "Xong"}
            </LinkButton>
          </div>
        </div>
      </div>
    );
  return (
    <div className="space-y-4">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Button
        size="lg"
        variant={again ? "outline" : "default"}
        className={`w-full sm:w-auto sm:px-8 ${again ? "h-12 text-base" : "h-16 rounded-2xl text-xl font-semibold"}`}
        onClick={() => {
          setError(null);
          setState("scanning");
        }}
      >
        <ScanFaceIcon className="size-6" /> {again || error ? "Quét lại" : "Bắt đầu quét"}
      </Button>
    </div>
  );
}
