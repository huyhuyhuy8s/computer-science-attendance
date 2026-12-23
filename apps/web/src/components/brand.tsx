import Image from "next/image";

/** `short`: only the emblem on phones, where the header also has links. */
export function Brand({ short = false }: { short?: boolean }) {
  return (
    <span className="flex items-center gap-2.5 font-semibold">
      <Image src="/hcmute-emblem.png" alt="" width={36} height={36} priority />
      <span className={short ? "max-sm:hidden" : ""}>Điểm danh</span>
    </span>
  );
}
