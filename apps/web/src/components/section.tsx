/** A titled part of a page, with an action next to its title. */
export function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold text-balance">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function PageTitle({ title, detail, children }: { title: string; detail?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight text-balance">{title}</h1>
        {detail && <p className="max-w-prose text-muted-foreground">{detail}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

/** An empty list: what will be here, and what to do about it. */
export function Nothing({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-card px-4 py-6 text-center text-muted-foreground">{children}</p>;
}
