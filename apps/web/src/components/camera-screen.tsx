"use client";

import { Button } from "@cone-labs/design/button";
import { FaceCapture } from "@components/face-capture";

/** The camera over the whole screen, with one way out. */
export function CameraScreen({
  onCancel,
  ...capture
}: { onCancel: () => void } & React.ComponentProps<typeof FaceCapture>) {
  return (
    <div className="fixed inset-0 z-40 m-0! flex flex-col overflow-y-auto overscroll-contain bg-stage p-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] text-stage-foreground">
      <Button
        size="lg"
        className="min-h-11 self-end border border-stage-muted/60 bg-transparent text-stage-foreground hover:bg-white/10 focus-visible:ring-white"
        onClick={onCancel}
      >
        Huỷ
      </Button>
      <div className="my-auto">
        <FaceCapture {...capture} />
      </div>
    </div>
  );
}
