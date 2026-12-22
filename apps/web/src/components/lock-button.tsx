"use client";

import { Button } from "@cone-labs/design/button";
import { toast } from "@cone-labs/design/sonner";
import { useTransition } from "react";
import { setAccountActiveAction } from "@app/(app)/admin/actions";

export function LockButton({ userId, name, isActive }: { userId: string; name: string; isActive: boolean }) {
  const [pending, start] = useTransition();
  const label = isActive ? "Khoá" : "Mở khoá";
  return (
    <Button
      size="sm"
      variant="outline"
      loading={pending}
      aria-label={`${label} ${name}`}
      onClick={() =>
        start(async () => {
          const result = await setAccountActiveAction(userId, !isActive);
          toast({ type: result.ok ? "success" : "error", title: result.message });
        })
      }
    >
      {label}
    </Button>
  );
}
