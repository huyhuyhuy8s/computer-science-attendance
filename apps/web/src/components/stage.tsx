/** The dark panel at the top of the evaluation page. */
export function Stage({ children }: { children: React.ReactNode }) {
  return (
    <section className="bg-stage p-5 text-stage-foreground max-sm:-mx-4 max-sm:-mt-6 max-sm:rounded-b-3xl sm:rounded-3xl sm:p-8">
      {children}
    </section>
  );
}
