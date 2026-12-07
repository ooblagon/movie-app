"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bookmark, CalendarDays, House, LogOut, Search, SlidersHorizontal, Star } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { session, useSession } from "@/lib/session";

const LINKS = [
  { href: "/", label: "Home", Icon: House },
  { href: "/upcoming", label: "Upcoming", Icon: CalendarDays },
  { href: "/saved", label: "Saved", Icon: Bookmark },
  { href: "/ratings", label: "Ratings", Icon: Star },
];

// Touch devices get Search as a tab too, like iPhone apps.
const TABS = [...LINKS.slice(0, 2), { href: "/search", label: "Search", Icon: Search }, ...LINKS.slice(2)];

// Icons that look right filled in when their tab is selected (iOS uses filled icons for the current tab).
const FILLABLE = new Set(["/", "/saved", "/ratings"]);

const isActive = (href: string, pathname: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

// Computers (mouse + wide screen): links and search in the top bar.
// Touch devices (phones, tablets): the top bar keeps only the logo and account, and the pages
// move to an iPhone-style tab bar at the bottom. See the "mouse:" variant in globals.css.
export function Navbar() {
  const pathname = usePathname();
  const { ready, user } = useSession();

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/5 bg-background/90 backdrop-blur">
        <nav className="page-x flex h-14 items-center gap-6">
          <Link href="/" className="text-lg font-bold tracking-tight">
            MovieRec
          </Link>

          <ul className="hidden items-center gap-5 text-sm mouse:flex">
            {LINKS.map(({ href, label }) => {
              const active = isActive(href, pathname);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={active ? "font-medium text-foreground" : "text-muted hover:text-foreground"}
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="ml-auto flex items-center gap-3 mouse:gap-4">
            <Link
              href="/search"
              aria-label="Search"
              title="Search"
              className="hidden rounded-md p-1.5 text-muted hover:bg-white/10 hover:text-foreground mouse:block"
            >
              <Search size={18} />
            </Link>

            {/* Reserve the space until the session is read, so the bar doesn't jump */}
            {!ready ? (
              <div className="h-8 w-32" />
            ) : user ? (
              <UserMenu username={user.username} />
            ) : (
              <>
                <Link href="/login" className="text-sm text-muted hover:text-foreground">
                  Log in
                </Link>
                <Link
                  href="/signup"
                  className="rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background hover:bg-white/85"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        </nav>
      </header>

      <TabBar pathname={pathname} />
    </>
  );
}

// iPhone-style tab bar: frosted, hairline top edge, icon over a small label, the current tab
// bright with a filled icon. Sits above the home indicator. Hidden on computers.
function TabBar({ pathname }: { pathname: string }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t-[0.5px] border-white/15 bg-[#121218]/75 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150 mouse:hidden"
    >
      {/* Phones: tabs share the full width. Tablets: grouped in the middle, like iPad apps. */}
      <ul className="mx-auto grid h-[52px] max-w-xl grid-cols-5">
        {TABS.map(({ href, label, Icon }) => {
          const active = isActive(href, pathname);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex h-full flex-col items-center justify-center gap-[3px] pt-1 text-[10px] font-medium tracking-tight transition-opacity active:opacity-60 ${
                  active ? "text-foreground" : "text-muted"
                }`}
              >
                <Icon
                  size={24}
                  strokeWidth={active ? 2.25 : 1.75}
                  className={active && FILLABLE.has(href) ? "fill-current" : ""}
                  aria-hidden
                />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function UserMenu({ username }: { username: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        aria-label="Account menu"
        title={username}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-500/20 text-xs font-semibold uppercase text-sky-300 hover:bg-sky-500/30"
      >
        {username.slice(0, 2)}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-44 overflow-hidden rounded-lg border border-white/10 bg-surface py-1 text-sm shadow-xl">
          <p className="truncate px-3 py-2 text-muted">{username}</p>
          <Link
            href="/preferences"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 px-3 py-2 hover:bg-white/5"
          >
            <SlidersHorizontal size={15} /> Preferences
          </Link>
          <button
            onClick={() => {
              session.signOut();
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-white/5"
          >
            <LogOut size={15} /> Log out
          </button>
        </div>
      )}
    </div>
  );
}
