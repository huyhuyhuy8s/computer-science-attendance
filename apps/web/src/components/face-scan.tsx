"use client";

import { Alert, AlertDescription } from "@cone-labs/design/alert";
import { Button } from "@cone-labs/design/button";
import { ScanFaceIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FaceCapture } from "@components/face-capture";
import { ON_STAGE } from "@components/stage";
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

  if (scanning)
    return (
      <div className="fixed inset-0 z-40 m-0! flex flex-col overflow-y-auto overscroll-contain bg-stage p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-stage-foreground">
        <Button size="lg" className={`self-end ${ON_STAGE.quiet}`} onClick={() => setScanning(false)}>
          Dừng quét
        </Button>
        <div className="my-auto">
          <FaceCapture steps={SCAN_STEPS} onDone={(photos) => void save(photos)} />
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
          setScanning(true);
        }}
      >
        <ScanFaceIcon className="size-6" /> {again || error ? "Quét lại" : "Bắt đầu quét"}
      </Button>
    </div>
  );
}
