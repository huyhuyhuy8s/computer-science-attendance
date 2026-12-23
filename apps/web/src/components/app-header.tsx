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
import {
  BookOpenIcon,
  CalendarOffIcon,
  ChartLineIcon,
  CircleUserRoundIcon,
  HistoryIcon,
  HouseIcon,
  InboxIcon,
  LogOutIcon,
  ScanFaceIcon,
  SmartphoneIcon,
  UsersIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Brand } from "@components/brand";
import type { Role } from "@db/schema";
import { authClient } from "@lib/auth-client";
import { ROLE_LABEL } from "@lib/labels";

const CLASSES = { href: "/lecturer", label: "Lớp học", Icon: BookOpenIcon };
const REVIEW = { href: "/lecturer/review", label: "Cần duyệt", Icon: InboxIcon };
const NAV: Record<Role, { href: string; label: string; Icon: typeof HouseIcon }[]> = {
  admin: [{ href: "/admin", label: "Tài khoản", Icon: UsersIcon }, CLASSES, REVIEW],
  lecturer: [CLASSES, REVIEW],
  student: [
    { href: "/student", label: "Hôm nay", Icon: HouseIcon },
    { href: "/student/history", label: "Lịch sử", Icon: HistoryIcon },
    { href: "/student/leave", label: "Xin nghỉ", Icon: CalendarOffIcon },
  ],
};
/** Set up once, then rarely needed. */
const ACCOUNT_LINKS = [
  { href: "/student/face", label: "Khuôn mặt của bạn", Icon: ScanFaceIcon },
  { href: "/student/phone", label: "Kết nối điện thoại", Icon: SmartphoneIcon },
  { href: "/student/join", label: "Lớp học", Icon: BookOpenIcon },
];

type Props = { user: { name: string; email: string; role: Role }; waiting: number };

/** Links in the header on large screens, a bar within thumb's reach on phones. */
export function AppHeader({ user, waiting }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const nav = NAV[user.role];
  // The most specific link: "/lecturer/review" is not also "/lecturer".
  const active = nav
    .filter(({ href }) => pathname === href || pathname.startsWith(`${href}/`))
    .toSorted((a, b) => b.href.length - a.href.length)[0]?.href;
  const badge = (href: string) =>
    href === REVIEW.href && waiting > 0 ? (
      <span className="rounded-full bg-primary px-1.5 text-xs font-medium text-primary-foreground tabular-nums">
        {waiting}
      </span>
    ) : null;

  async function signOut() {
    await authClient.signOut();
    router.replace("/login");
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
          <Link href={nav[0].href} aria-label="Điểm danh HCMUTE, về trang chính">
            <Brand />
          </Link>
          <nav className="flex gap-1 max-md:hidden" aria-label="Chính">
            {nav.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={active === href ? "page" : undefined}
                className="flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-muted-foreground hover:text-foreground aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-foreground"
              >
                {label}
                {badge(href)}
              </Link>
            ))}
          </nav>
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
              {user.role === "student" &&
                ACCOUNT_LINKS.map(({ href, label, Icon }) => (
                  <DropdownMenuItem key={href} className="min-h-11 pl-2" render={<Link href={href} />}>
                    <Icon /> {label}
                  </DropdownMenuItem>
                ))}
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
      <nav
        className="fixed inset-x-0 bottom-0 z-20 flex border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label="Chính"
      >
        {nav.map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={active === href ? "page" : undefined}
            className="relative flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-xs text-muted-foreground aria-[current=page]:font-medium aria-[current=page]:text-primary"
          >
            <Icon className="size-5" aria-hidden />
            {label}
            <span className="absolute top-1 left-1/2 ml-2">{badge(href)}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
