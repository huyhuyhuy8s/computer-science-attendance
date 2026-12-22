"use client";

import { Alert, AlertDescription } from "@cone-labs/design/alert";
import { useEffect, useRef, useState } from "react";
import { captureFrame, upload, useFrontCamera } from "@lib/camera";
import type { ScanStep } from "@lib/face";

const PROMPT: Record<ScanStep, string> = {
  front: "Nhìn thẳng vào camera",
  left: "Quay mặt từ từ sang trái",
  right: "Quay mặt từ từ sang phải",
  up: "Ngẩng mặt lên một chút",
  down: "Cúi mặt xuống một chút",
};

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Walks through the steps by itself: takes a frame, asks the server whether the pose is right, and
 * moves on when it is. One request at a time, so a slow server slows the loop instead of piling up.
 */
export function FaceCapture({
  steps,
  onDone,
}: {
  steps: readonly ScanStep[];
  onDone: (photos: Partial<Record<ScanStep, Blob>>) => void;
}) {
  const { video, ready, error } = useFrontCamera(true);
  const [index, setIndex] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    if (!ready) return;
    let stopped = false;
    async function run() {
      const photos: Partial<Record<ScanStep, Blob>> = {};
      let frontPitch = 0;
      for (const [i, step] of steps.entries()) {
        setIndex(i);
        setHint(null);
        await pause(700); // time to read the instruction and move
        while (!stopped) {
          const image = video.current && (await captureFrame(video.current));
          if (!image) {
            await pause(200);
            continue;
          }
          try {
            const { ok, pitch } = await upload<{ ok: boolean; pitch: number }>("/api/face/pose", {
              step,
              image,
              frontPitch: String(frontPitch),
            });
            if (ok) {
              photos[step] = image;
              if (step === "front") frontPitch = pitch;
              navigator.vibrate?.(40);
              break;
            }
            setHint(null);
          } catch (e) {
            setHint((e as Error).message);
            await pause(800);
          }
          await pause(150);
        }
        if (stopped) return;
      }
      setIndex(steps.length);
      done.current(photos);
    }
    void run();
    return () => {
      stopped = true;
    };
  }, [ready, steps, video]);

  if (error)
    return (
      <Alert variant="destructive">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  const step = steps[index];
  return (
    <div className="mx-auto w-full max-w-sm space-y-5 text-center">
      <div className="relative mx-auto aspect-[3/4] w-full max-w-72 overflow-hidden rounded-[50%] bg-muted ring-4 ring-primary">
        <video ref={video} muted playsInline className="size-full -scale-x-100 object-cover" />
      </div>
      <div className="space-y-1" aria-live="polite">
        <p className="text-xl font-semibold">{!ready ? "Đang mở camera…" : step ? PROMPT[step] : "Đang kiểm tra…"}</p>
        <p className="min-h-10 text-sm text-muted-foreground">{hint ?? "Giữ khuôn mặt trong khung, đủ ánh sáng"}</p>
      </div>
      <ol
        className="flex justify-center gap-2"
        aria-label={`Bước ${Math.min(index + 1, steps.length)} trên ${steps.length}`}
      >
        {steps.map((s, i) => (
          <li key={s} className={`h-1.5 w-8 rounded-full ${i < index ? "bg-primary" : "bg-border"}`} />
        ))}
      </ol>
    </div>
  );
}
