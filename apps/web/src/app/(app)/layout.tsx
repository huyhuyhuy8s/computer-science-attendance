import { AppHeader } from "@components/app-header";
import { ROLES } from "@db/schema";
import { requireRole } from "@lib/current-user";

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { name, email, role } = await requireRole(...ROLES);
  return (
    <>
      <AppHeader user={{ name, email, role }} />
      <main id="main" className="mx-auto w-full max-w-6xl space-y-8 px-4 py-6 sm:px-6 sm:py-10">
        {children}
      </main>
    </>
  );
}
