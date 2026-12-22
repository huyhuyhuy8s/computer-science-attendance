"use client";

import { Alert, AlertDescription } from "@cone-labs/design/alert";
import { Button } from "@cone-labs/design/button";
import { ScanFaceIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FaceCapture } from "@components/face-capture";
import { upload } from "@lib/camera";
import { SCAN_STEPS, type ScanStep } from "@lib/face";

export function FaceScan({ again }: { again: boolean }) {
  const router = useRouter();
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(photos: Partial<Record<ScanStep, Blob>>) {
    try {
      await upload("/api/face/scan", photos as Record<ScanStep, Blob>);
      router.push("/student");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setScanning(false);
    }
  }

  if (scanning) return <FaceCapture steps={SCAN_STEPS} onDone={(photos) => void save(photos)} />;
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
        className="h-14 w-full text-base sm:w-auto"
        onClick={() => {
          setError(null);
          setScanning(true);
        }}
      >
        <ScanFaceIcon /> {again || error ? "Quét lại" : "Bắt đầu quét"}
      </Button>
    </div>
  );
}
