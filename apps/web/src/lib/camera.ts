"use client";

import { type RefObject, useEffect, useRef, useState } from "react";

const LONGEST_SIDE = 960;

/** The front camera in a <video>. It stops when the component goes away. */
export function useFrontCamera(active: boolean): {
  video: RefObject<HTMLVideoElement | null>;
  ready: boolean;
  error: string | null;
} {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!active) return;
    let stream: MediaStream | undefined;
    let gone = false;
    const element = video.current;
    async function open() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } },
        });
        if (gone || !element) return stream.getTracks().forEach((t) => t.stop());
        element.srcObject = stream;
        await element.play();
        setReady(true);
      } catch (e) {
        if (gone) return;
        const denied = e instanceof DOMException && e.name === "NotAllowedError";
        setError(
          denied
            ? "Bạn chưa cho phép dùng camera. Hãy bật quyền camera cho trang này rồi tải lại."
            : "Không mở được camera. Hãy đóng ứng dụng khác đang dùng camera rồi tải lại.",
        );
      }
    }
    void open();
    return () => {
      gone = true;
      stream?.getTracks().forEach((t) => t.stop());
      setReady(false);
    };
  }, [active]);
  return { video, ready, error };
}

/** The current frame as a JPEG, as the camera sees it (the preview is mirrored, this is not). */
export async function captureFrame(video: HTMLVideoElement): Promise<Blob | null> {
  const scale = Math.min(1, LONGEST_SIDE / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  if (!canvas.width) return null;
  canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
}

export async function upload<T>(url: string, fields: Record<string, string | Blob>): Promise<T> {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  let response: Response;
  try {
    response = await fetch(url, { method: "POST", body: form });
  } catch {
    throw new Error("Mất kết nối mạng, vui lòng thử lại");
  }
  const body = (await response.json().catch(() => ({}))) as T & { message?: string };
  if (!response.ok) throw new Error(body.message ?? "Có lỗi xảy ra, vui lòng thử lại");
  return body;
}
