"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { session, useSession, type Session } from "@/lib/session";

// The app is signed-in only (FRONTEND_PLAN.md §2). This one client-side gate sends everyone where they belong:
// - signed out, any page but /login and /signup -> /login?next=<that page>
// - signed in and just signed up (needsOnboarding) -> /onboarding?next=...
// - signed in, on /login or /signup -> next, or /
// It's a convenience, not security: there are no passwords, and any client can act as any user (backend contract).

const AUTH_PAGES = ["/login", "/signup"];
export const isAuthPage = (path: string) => AUTH_PAGES.includes(path);
export const hidesNavbar = (path: string) => isAuthPage(path) || path === "/onboarding";

// Only same-site paths that aren't part of the sign-in flow itself.
export function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/";
  const path = raw.split(/[?#]/)[0];
  return hidesNavbar(path) ? "/" : raw;
}

const withNext = (page: string, next: string) => (next === "/" ? page : `${page}?next=${encodeURIComponent(next)}`);

let loggingOut = false;

// Log out (avatar menu): straight to /login, without a ?next back to the page you were on.
export function logOut() {
  loggingOut = true;
  session.signOut();
}

// Where this page should send you, or null to show it.
function destination(s: Session, path: string, search: string): string | null {
  const auth = isAuthPage(path);
  const next = auth || path === "/onboarding" ? safeNext(new URLSearchParams(search).get("next")) : path + search;
  if (!s.user) {
    if (auth) return null;
    return loggingOut ? "/login" : withNext("/login", next);
  }
  if (s.needsOnboarding) return path === "/onboarding" ? null : withNext("/onboarding", next);
  if (auth) return next;
  return null;
}

// Whether the page has to wait for a redirect (same rules as destination(), without the search string).
function blocked(s: Session, path: string): boolean {
  if (!s.ready) return true;
  if (!s.user) return !isAuthPage(path);
  if (s.needsOnboarding) return path !== "/onboarding";
  return isAuthPage(path);
}

// Covers the page (blank) while the session loads or a redirect is on its way, so a signed-out page never
// flashes. Pages always render underneath: Next.js validates every route segment for instant navigation, and a
// gate that swapped out {children} would drop them from that check.
export function AuthCover() {
  return <div aria-busy className="fixed inset-0 z-[100] bg-background" />;
}

// In app/layout.tsx, inside <Suspense fallback={<AuthCover />}> (it reads the URL).
export function AuthGate() {
  const s = useSession();
  const path = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!s.ready) return;
    const to = destination(s, path, window.location.search);
    if (!s.user && isAuthPage(path)) loggingOut = false;
    if (to) router.replace(to);
  }, [s, path, router]);

  return blocked(s, path) ? <AuthCover /> : null;
}
