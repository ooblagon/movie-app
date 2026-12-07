import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { Suspense } from "react";
import { DevAuthToggle } from "@/components/DevAuthToggle";
import { Navbar } from "@/components/Navbar";
import { SignInPromptProvider } from "@/components/SignInPrompt";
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
        <SignInPromptProvider>
          <Suspense fallback={<div className="h-14 border-b border-white/5" />}>
            <Navbar />
          </Suspense>
          {/* Touch devices: room at the bottom for the tab bar */}
          <main className="flex-1 pb-[calc(52px+env(safe-area-inset-bottom))] mouse:pb-0">{children}</main>
          {process.env.NODE_ENV === "development" && <DevAuthToggle />}
        </SignInPromptProvider>
      </body>
    </html>
  );
}
