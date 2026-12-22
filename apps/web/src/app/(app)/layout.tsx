import { AppHeader } from "@components/app-header";
import { ROLES } from "@db/schema";
import { requireRole } from "@lib/current-user";
import { needsReview, reviewCount } from "@server/requests";

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await requireRole(...ROLES);
  const { name, email, role } = user;
  const waiting = role === "student" ? 0 : reviewCount(await needsReview(user));
  return (
    <>
      <AppHeader user={{ name, email, role }} waiting={waiting} />
      <main id="main" className="mx-auto w-full max-w-6xl space-y-8 px-4 py-6 max-md:pb-28 sm:px-6 sm:py-10">
        {children}
      </main>
    </>
  );
}
