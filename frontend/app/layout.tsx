import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { Suspense } from "react";
import { AuthCover, AuthGate } from "@/components/AuthGate";
import { ErrorToast } from "@/components/ErrorToast";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MovieRec",
  description: "Movie recommendations based on what you like.",
};

// viewport-fit=cover lets the phone tab bar sit above the iPhone home indicator (safe-area insets).
export const viewport: Viewport = { viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        {/* Signed-in only: the gate sends signed-out visitors to /login (and new accounts to onboarding), covering
            the page until they're where they belong. Suspense: it reads the URL, known only at request time. */}
        <Suspense fallback={<AuthCover />}>
          <AuthGate />
        </Suspense>
        <Suspense fallback={<div className="h-14 border-b border-white/5" />}>
          <Navbar />
        </Suspense>
        {/* Touch devices: room at the bottom for the tab bar */}
        <main className="flex-1 pb-[calc(52px+env(safe-area-inset-bottom))] mouse:pb-0">{children}</main>
        <ErrorToast />
      </body>
    </html>
  );
}
