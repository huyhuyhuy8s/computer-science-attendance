/** `short`: only the mark on phones, where the header also has links. Same drawing as app/icon.svg. */
export function Brand({ short = false }: { short?: boolean }) {
  return (
    <span className="flex items-center gap-2.5 font-semibold">
      <svg viewBox="0 0 36 36" className="size-9 shrink-0" fill="none" strokeLinecap="round" aria-hidden>
        <rect width="36" height="36" rx="10" className="fill-primary" />
        <g className="stroke-primary-foreground" strokeWidth="2.75" strokeLinejoin="round">
          <path d="M8 13V11a3 3 0 0 1 3-3h2M23 8h2a3 3 0 0 1 3 3v2M28 23v2a3 3 0 0 1-3 3h-2M13 28h-2a3 3 0 0 1-3-3v-2" />
          <path d="m13 18.5 3.5 3.5 6.5-7.5" />
        </g>
      </svg>
      <span className={short ? "max-sm:hidden" : ""}>Điểm danh</span>
    </span>
  );
}
