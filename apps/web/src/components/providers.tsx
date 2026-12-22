"use client";

import { Toaster } from "@cone-labs/design/sonner";
import { ThemeProvider } from "next-themes";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="light" disableTransitionOnChange>
      {children}
      <Toaster position="top-center" />
    </ThemeProvider>
  );
}
