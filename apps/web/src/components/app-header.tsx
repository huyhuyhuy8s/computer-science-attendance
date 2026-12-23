"use client";

import { Button } from "@cone-labs/design/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@cone-labs/design/dropdown-menu";
import { ThemeSwitcher, type ThemeSwitcherValue } from "@cone-labs/design/theme-switcher";
import { ChartLineIcon, CircleUserRoundIcon, LogOutIcon, UserCogIcon } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Brand } from "@components/brand";
import type { Role } from "@db/schema";
import { authClient } from "@lib/auth-client";
import { ROLE_LABEL } from "@lib/labels";

/** Lecturers and students have everything on one page. */
const NAV: Partial<Record<Role, { href: string; label: string }[]>> = {
  admin: [
    { href: "/admin", label: "Tài khoản" },
    { href: "/lecturer", label: "Lớp học" },
  ],
};

type Props = { user: { name: string; email: string; role: Role } };

export function AppHeader({ user }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const nav = NAV[user.role] ?? [];

  async function signOut() {
    await authClient.signOut();
    router.replace("/");
    router.refresh(); // drop pages cached for the previous account
  }

  return (
    <>
      <a
        href="#main"
        className="sr-only z-30 rounded-lg bg-primary px-4 py-3 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Đến nội dung chính
      </a>
      <header className="sticky top-0 z-20 border-b bg-background">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:gap-8 sm:px-6">
          <Link href="/" aria-label="Điểm danh, về trang chính" className="shrink-0">
            <Brand short={nav.length > 0} />
          </Link>
          {nav.length > 0 && (
            <nav className="flex gap-1" aria-label="Chính">
              {nav.map(({ href, label }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={pathname.startsWith(href) ? "page" : undefined}
                  className="flex min-h-11 items-center rounded-lg px-3 text-muted-foreground hover:text-foreground aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-foreground max-sm:px-2"
                >
                  {label}
                </Link>
              ))}
            </nav>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="ghost" size="icon-lg" className="ml-auto" aria-label="Menu" />}
            >
              <CircleUserRoundIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <div className="space-y-0.5 px-2 py-1.5">
                <p className="font-medium break-words">{user.name}</p>
                <p className="text-sm break-all text-muted-foreground">{user.email}</p>
                <p className="text-sm text-muted-foreground">{ROLE_LABEL[user.role]}</p>
              </div>
              <DropdownMenuSeparator />
              {user.role === "student" && (
                <DropdownMenuItem className="min-h-11 pl-2" render={<Link href="/student/account" />}>
                  <UserCogIcon /> Tài khoản
                </DropdownMenuItem>
              )}
              <DropdownMenuItem className="min-h-11 pl-2" render={<Link href="/evaluation" />}>
                <ChartLineIcon /> Đánh giá kỹ thuật
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <div className="flex items-center justify-between gap-3 px-2 py-1.5 text-sm">
                Giao diện
                <ThemeSwitcher aria-label="Giao diện" value={theme as ThemeSwitcherValue} onChange={setTheme} />
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="min-h-11 pl-2" onClick={() => void signOut()}>
                <LogOutIcon /> Đăng xuất
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
    </>
  );
}
