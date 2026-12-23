"use client";

import { Alert, AlertDescription } from "@cone-labs/design/alert";
import { Button } from "@cone-labs/design/button";
import { toast } from "@cone-labs/design/sonner";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { giveConsentAction } from "@app/(app)/student/actions";
import { CameraScreen } from "@components/camera-screen";
import { BIG_BUTTON } from "@components/link-button";
import { upload } from "@lib/camera";
import { SCAN_STEPS, type ScanStep } from "@lib/face";

/** Consent, camera and saving in one go. */
export function FaceScan({ consented, again = false }: { consented: boolean; again?: boolean }) {
  const router = useRouter();
  const [scanning, setScanning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setError(null);
    setStarting(true);
    try {
      if (!consented) await giveConsentAction();
      setScanning(true);
    } catch {
      setError("Mất kết nối mạng, vui lòng thử lại");
    }
    setStarting(false);
  }

  async function save(photos: Partial<Record<ScanStep, Blob>>) {
    try {
      await upload("/api/face/scan", photos as Record<ScanStep, Blob>);
      toast({ type: "success", title: "Đã đăng ký khuôn mặt" });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
    setScanning(false);
  }

  if (scanning)
    return (
      <CameraScreen steps={SCAN_STEPS} onDone={(photos) => void save(photos)} onCancel={() => setScanning(false)} />
    );
  return (
    <div className="space-y-4">
      {!consented && (
        <ul className="list-disc space-y-2 pl-5">
          <li>Khuôn mặt chỉ dùng để điểm danh, kể cả khi bạn không đăng nhập.</li>
          <li>Lưu dãy số mô tả khuôn mặt, và một ảnh tối đa 14 ngày để giảng viên đối chiếu.</li>
          <li>Vị trí chỉ để kiểm tra bạn ở trường. Toạ độ không được lưu.</li>
          <li>Xoá được bất cứ lúc nào.</li>
        </ul>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Button
        size="lg"
        variant={again ? "outline" : "default"}
        className={again ? "h-12" : BIG_BUTTON}
        loading={starting}
        onClick={() => void start()}
      >
        {again || error ? "Quét lại" : consented ? "Quét khuôn mặt" : "Đồng ý và quét"}
      </Button>
      {!consented && <p className="text-muted-foreground">Không đồng ý? Báo giảng viên điểm danh tay.</p>}
    </div>
  );
}
