"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, listUsers, logIn, signUp, USERNAME } from "@/lib/api";
import type { User } from "@/lib/types";

// Log in / sign up with a username only: the backend has no passwords (POST /api/login, POST /api/users).
// The form doesn't navigate: once the session changes, AuthGate sends you on (to onboarding after sign-up,
// else to ?next or Home).
export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const params = useSearchParams();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function go(username: string) {
    setBusy(true);
    try {
      await (mode === "signup" ? signUp(username) : logIn(username));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const username = String(new FormData(e.currentTarget).get("username") ?? "").trim();
    if (!username) return setError("Enter a username");
    if (!USERNAME.test(username)) return setError("Use 3-30 letters, numbers or underscores");
    go(username);
  }

  const next = params.get("next");
  const other = (mode === "login" ? "/signup" : "/login") + (next ? `?next=${encodeURIComponent(next)}` : "");

  return (
    <div className="mx-auto w-full max-w-sm px-6 py-20">
      <p className="text-center text-lg font-bold tracking-tight">MovieRec</p>
      <h1 className="mt-6 text-center text-2xl font-semibold">{mode === "login" ? "Log in" : "Create your account"}</h1>
      <form onSubmit={submit} noValidate className="mt-8 space-y-4">
        <label className="block">
          <span className="text-sm text-muted">Username</span>
          <input
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={30}
            autoFocus
            aria-invalid={!!error}
            aria-describedby={error ? "username-error" : undefined}
            onChange={() => setError(undefined)}
            className={`mt-1 w-full rounded-md border bg-surface px-3 py-2 outline-none focus:border-white/40 ${error ? "border-red-400/70" : "border-white/10"}`}
          />
          {error && (
            <span id="username-error" role="alert" className="mt-1 block text-sm text-red-400">
              {error}
            </span>
          )}
        </label>
        <button
          disabled={busy}
          className="w-full rounded-md bg-foreground py-2.5 font-medium text-background hover:bg-white/85 disabled:opacity-60"
        >
          {mode === "login" ? "Log in" : "Create account"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {mode === "login" ? "New here? " : "Have an account? "}
        <Link href={other} className="text-foreground underline-offset-4 hover:underline">
          {mode === "login" ? "Sign up" : "Log in"}
        </Link>
      </p>
      {mode === "login" && <DemoUsers onPick={go} disabled={busy} />}
    </div>
  );
}

// One-click log in as a seeded user (GET /api/users). Handy for demos and grading.
function DemoUsers({ onPick, disabled }: { onPick: (username: string) => void; disabled: boolean }) {
  const [users, setUsers] = useState<User[]>([]);
  useEffect(() => {
    listUsers().then(setUsers);
  }, []);
  if (!users.length) return null;

  return (
    <section aria-labelledby="demo-users" className="mt-10 border-t border-white/10 pt-6">
      <h2 id="demo-users" className="text-center text-sm text-muted">
        Or pick an account
      </h2>
      <ul className="mt-3 flex flex-wrap justify-center gap-2">
        {users.map((u) => (
          <li key={u.user_id}>
            <button
              disabled={disabled}
              onClick={() => onPick(u.username)}
              className="rounded-full border border-white/10 bg-surface px-3 py-1.5 text-sm hover:border-white/30 hover:bg-surface-2 disabled:opacity-60"
            >
              {u.username}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
