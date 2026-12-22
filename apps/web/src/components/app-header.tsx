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
import { CircleUserRoundIcon, LogOutIcon } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { Role } from "@db/schema";
import { authClient } from "@lib/auth-client";
import { ROLE_LABEL } from "@lib/labels";
import { Brand } from "@components/brand";

const NAV: Record<Role, { href: string; label: string }[]> = {
  admin: [
    { href: "/admin", label: "Tài khoản" },
    { href: "/lecturer", label: "Lớp học" },
  ],
  lecturer: [{ href: "/lecturer", label: "Lớp học" }],
  student: [{ href: "/student", label: "Trang chính" }],
};

export function AppHeader({ user }: { user: { name: string; email: string; role: Role } }) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const nav = NAV[user.role];

  async function signOut() {
    await authClient.signOut();
    router.replace("/login");
    router.refresh(); // drop pages cached for the previous account
  }

  return (
    <header className="sticky top-0 z-20 border-b bg-background">
      <div className="mx-auto flex h-16 max-w-5xl items-center gap-4 px-4 sm:gap-8 sm:px-6">
        <Link href={nav[0].href} aria-label="Điểm danh HCMUTE, về trang chính">
          <Brand />
        </Link>
        {nav.length > 1 && (
          <nav className="flex gap-1" aria-label="Chính">
            {nav.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={pathname === href ? "page" : undefined}
                className="rounded-md px-2.5 py-1.5 text-sm text-muted-foreground hover:text-foreground aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-foreground"
              >
                {label}
              </Link>
            ))}
          </nav>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="ghost" size="icon-lg" className="ml-auto" aria-label="Tài khoản" />}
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
            <div className="flex items-center justify-between gap-3 px-2 py-1.5 text-sm">
              Giao diện
              <ThemeSwitcher aria-label="Giao diện" value={theme as ThemeSwitcherValue} onChange={setTheme} />
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="pl-2" onClick={() => void signOut()}>
              <LogOutIcon /> Đăng xuất
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
