import { AppHeader } from "@components/app-header";
import { requireRole } from "@lib/current-user";
import { ROLES } from "@db/schema";

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { name, email, role } = await requireRole(...ROLES);
  return (
    <>
      <AppHeader user={{ name, email, role }} />
      <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">{children}</main>
    </>
  );
}
