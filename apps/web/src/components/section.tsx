import Link from "next/link";

type SectionProps = { id?: string; title: string; action?: React.ReactNode; children: React.ReactNode };

/** A titled part of a page, with an action next to its title. */
export function Section({ id, title, action, children }: SectionProps) {
  return (
    <section id={id} className="scroll-mt-20 space-y-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold text-balance">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

type PageTitleProps = {
  title: string;
  detail?: string;
  back?: { href: string; label: string };
  children?: React.ReactNode;
};

export function PageTitle({ title, detail, back, children }: PageTitleProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0 space-y-1">
        {back && (
          <Link href={back.href} className="inline-block py-1 font-medium text-primary underline">
            {back.label}
          </Link>
        )}
        <h1 className="text-3xl font-semibold tracking-tight text-balance">{title}</h1>
        {detail && <p className="max-w-prose text-muted-foreground">{detail}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

/** An empty list. */
export function Nothing({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-card px-4 py-6 text-center text-muted-foreground">{children}</p>;
}
