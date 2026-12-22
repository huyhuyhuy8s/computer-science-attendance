import type { Metadata, Viewport } from "next";
import { Providers } from "@components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Điểm danh | HCMUTE", template: "%s | Điểm danh HCMUTE" },
  description: "Điểm danh lớp học bằng khuôn mặt",
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0c0c" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <body className="min-h-dvh">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
