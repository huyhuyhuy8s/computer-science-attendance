import Image from "next/image";

export function Brand({ onStage = false }: { onStage?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <Image src="/hcmute-emblem.png" alt="" width={36} height={36} priority />
      <span className="leading-tight">
        <span className={`block text-xs font-medium ${onStage ? "text-stage-muted" : "text-muted-foreground"}`}>
          HCMUTE
        </span>
        <span className="block font-semibold">Điểm danh</span>
      </span>
    </span>
  );
}
