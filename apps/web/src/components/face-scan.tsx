"use client";

import { Alert, AlertDescription } from "@cone-labs/design/alert";
import { Button } from "@cone-labs/design/button";
import { toast } from "@cone-labs/design/sonner";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CameraScreen } from "@components/camera-screen";
import { BIG_BUTTON } from "@components/link-button";
import { upload } from "@lib/camera";
import { SCAN_STEPS, type ScanStep } from "@lib/face";

/** `startNow`: straight after agreeing, the button there already said the scan starts. */
export function FaceScan({ again, startNow }: { again: boolean; startNow: boolean }) {
  const router = useRouter();
  const [scanning, setScanning] = useState(startNow);
  const [error, setError] = useState<string | null>(null);

  async function save(photos: Partial<Record<ScanStep, Blob>>) {
    try {
      await upload("/api/face/scan", photos as Record<ScanStep, Blob>);
      toast({ type: "success", title: "Đã đăng ký khuôn mặt" });
      router.replace("/student"); // where the check-in button is, if class is on
    } catch (e) {
      setError((e as Error).message);
      setScanning(false);
    }
  }

  if (scanning)
    return (
      <CameraScreen steps={SCAN_STEPS} onDone={(photos) => void save(photos)} onCancel={() => setScanning(false)} />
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
        className={BIG_BUTTON}
        onClick={() => {
          setError(null);
          setScanning(true);
        }}
      >
        {again || error ? "Quét lại" : "Bắt đầu quét"}
      </Button>
    </div>
  );
}
