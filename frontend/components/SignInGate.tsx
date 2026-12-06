"use client";

import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { useSession } from "@/lib/session";

type Props = {
  icon: LucideIcon;
  title: string; // "Sign in to see your saved movies"
  reason: string; // why it's worth it
  next: string; // where to come back to after signing in
  children: React.ReactNode; // the real page, shown once signed in
};

// Wraps a signed-in-only page. Guests see a pitch to sign up instead of the content.
export function SignInGate({ icon: Icon, title, reason, next, children }: Props) {
  const { ready, user } = useSession();

  if (!ready) return null;
  if (user) return <>{children}</>;

  const q = `?next=${encodeURIComponent(next)}`;
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 py-24 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/5">
        <Icon size={26} className="text-muted" />
      </div>
      <h1 className="mt-5 text-xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-muted">{reason}</p>
      <Link
        href={`/signup${q}`}
        className="mt-6 rounded-md bg-foreground px-5 py-2 text-sm font-medium text-background hover:bg-white/85"
      >
        Sign up
      </Link>
      <p className="mt-4 text-sm text-muted">
        Have an account?{" "}
        <Link href={`/login${q}`} className="text-foreground underline-offset-4 hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
