"use client";

import { Alert, AlertDescription } from "@cone-labs/design/alert";
import { ArrowDownIcon, ArrowLeftIcon, ArrowRightIcon, ArrowUpIcon, CheckIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PermissionHelp } from "@components/permission-help";
import { captureFrame, upload, useFrontCamera } from "@lib/camera";
import type { ScanStep } from "@lib/face";

// The preview is mirrored, so turning to your own left moves the face to the left of the screen.
const PROMPT: Record<ScanStep, { text: string; Icon?: typeof ArrowUpIcon; place: string }> = {
  front: { text: "Nhìn thẳng vào camera", place: "" },
  left: { text: "Quay mặt sang trái", Icon: ArrowLeftIcon, place: "left-0 top-1/2 -translate-y-1/2" },
  right: { text: "Quay mặt sang phải", Icon: ArrowRightIcon, place: "right-0 top-1/2 -translate-y-1/2" },
  up: { text: "Ngẩng mặt lên", Icon: ArrowUpIcon, place: "top-0 left-1/2 -translate-x-1/2" },
  down: { text: "Cúi mặt xuống", Icon: ArrowDownIcon, place: "bottom-0 left-1/2 -translate-x-1/2" },
};

/** The oval, drawn from the top clockwise so progress starts there. */
const RING = "M50 2 A48 63 0 0 1 50 128 A48 63 0 0 1 50 2";

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Walks through the steps by itself: takes a frame, asks the server how far the head has turned, and
 * moves on when it is far enough. One request at a time, so a slow server slows the loop instead of
 * piling up.
 */
export function FaceCapture({
  steps,
  walkUpToken,
  onDone,
}: {
  steps: readonly ScanStep[];
  /** Without an account: the challenge that allows using the pose check. */
  walkUpToken?: string;
  onDone: (photos: Partial<Record<ScanStep, Blob>>) => void;
}) {
  const { video, ready, problem } = useFrontCamera(true);
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);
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
        setProgress(0);
        setHint(null);
        await pause(700); // time to read the instruction and move
        while (!stopped) {
          const image = video.current && (await captureFrame(video.current));
          if (!image) {
            await pause(200);
            continue;
          }
          try {
            const pose = await upload<{ progress: number; pitch: number }>(
              walkUpToken ? "/api/walk-up/pose" : "/api/face/pose",
              {
                ...(walkUpToken && { token: walkUpToken }),
                step,
                image,
                frontPitch: String(frontPitch),
              },
            );
            setProgress(Math.min(1, Math.max(0, pose.progress)));
            setHint(null);
            if (pose.progress >= 1) {
              photos[step] = image;
              if (step === "front") frontPitch = pose.pitch;
              navigator.vibrate?.(40);
              break;
            }
          } catch (e) {
            setProgress(0);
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
  }, [ready, steps, video, walkUpToken]);

  if (problem === "denied") return <PermissionHelp permission="camera" />;
  if (problem === "failed")
    return (
      <Alert variant="destructive">
        <AlertDescription>
          Không mở được camera. Hãy đóng ứng dụng khác đang dùng camera rồi tải lại trang.
        </AlertDescription>
      </Alert>
    );
  const step = steps[index];
  const prompt = step && PROMPT[step];
  const Arrow = prompt?.Icon;
  return (
    <div className="mx-auto w-full max-w-sm text-center">
      <div className="relative mx-auto w-full max-w-68 px-7 py-7">
        <div className="relative aspect-[3/4] overflow-hidden rounded-[50%] bg-black">
          <video ref={video} muted playsInline className="size-full -scale-x-100 object-cover" />
        </div>
        <svg viewBox="0 0 100 130" className="absolute inset-3.5 size-[calc(100%-1.75rem)]" aria-hidden>
          <path d={RING} fill="none" strokeWidth="3" className="stroke-stage-line" />
          <path
            d={RING}
            fill="none"
            strokeWidth="3"
            pathLength={100}
            strokeDasharray={`${ready ? ((index + (step ? progress : 0)) / steps.length) * 100 : 0} 100`}
            className="stroke-signal transition-[stroke-dasharray] duration-200 ease-out"
          />
        </svg>
        {ready && Arrow && (
          <span
            className={`absolute grid size-12 place-items-center rounded-full bg-signal text-signal-foreground ${prompt.place}`}
          >
            <Arrow className="size-7" strokeWidth={2.5} aria-hidden />
          </span>
        )}
        {ready && !step && (
          <span className="absolute inset-0 m-auto grid size-20 place-items-center rounded-full bg-signal text-signal-foreground">
            <CheckIcon className="size-11" strokeWidth={2.5} aria-hidden />
          </span>
        )}
      </div>
      <div className="mt-2 space-y-1" aria-live="polite">
        <p className="text-2xl font-semibold">{!ready ? "Đang mở camera…" : (prompt?.text ?? "Đang kiểm tra…")}</p>
        <p className="min-h-12 text-stage-muted">{hint}</p>
      </div>
    </div>
  );
}
