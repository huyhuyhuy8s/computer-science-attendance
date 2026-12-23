import Image from "next/image";

export function Brand() {
  return (
    <span className="flex items-center gap-2.5 font-semibold">
      <Image src="/hcmute-emblem.png" alt="" width={36} height={36} priority />
      Điểm danh
    </span>
  );
}
