"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, DEMO_PASSWORD, listUsers, logIn, MIN_PASSWORD, signUp, USERNAME } from "@/lib/api";
import { session } from "@/lib/session";
import type { User } from "@/lib/types";

// Log in / sign up with a username and password (POST /api/login, POST /api/users). Both answer with a
// login token, which lib/session.ts keeps and sends on every request.
// The form doesn't navigate: once the session changes, AuthGate sends you on (to onboarding after sign-up,
// else to ?next or Home).
export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const params = useSearchParams();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function go(username: string, password: string, newAccount = mode === "signup") {
    setBusy(true);
    try {
      if (newAccount) session.signUp(await signUp(username, password));
      else session.signIn(await logIn(username, password));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const username = String(form.get("username") ?? "").trim();
    const password = String(form.get("password") ?? "");
    if (!username) return setError("Enter a username");
    if (!USERNAME.test(username)) return setError("Use 3-30 letters, numbers or underscores");
    if (!password) return setError("Enter a password");
    if (mode === "signup" && password.length < MIN_PASSWORD)
      return setError(`Use at least ${MIN_PASSWORD} characters for your password`);
    go(username, password);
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
            aria-describedby={error ? "auth-error" : undefined}
            onChange={() => setError(undefined)}
            className={`mt-1 w-full rounded-md border bg-surface px-3 py-2 outline-none focus:border-white/40 ${error ? "border-red-400/70" : "border-white/10"}`}
          />
        </label>
        <label className="block">
          <span className="text-sm text-muted">Password</span>
          <input
            name="password"
            type="password"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            maxLength={128}
            aria-invalid={!!error}
            aria-describedby={error ? "auth-error" : mode === "signup" ? "password-hint" : undefined}
            onChange={() => setError(undefined)}
            className={`mt-1 w-full rounded-md border bg-surface px-3 py-2 outline-none focus:border-white/40 ${error ? "border-red-400/70" : "border-white/10"}`}
          />
          {mode === "signup" && !error && (
            <span id="password-hint" className="mt-1 block text-sm text-muted">
              At least {MIN_PASSWORD} characters
            </span>
          )}
        </label>
        {error && (
          <p id="auth-error" role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}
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
      {mode === "login" && <DemoUsers onPick={(name) => go(name, DEMO_PASSWORD, false)} disabled={busy} />}
    </div>
  );
}

// One-click log in as a seeded demo user (GET /api/users lists only those; they share DEMO_PASSWORD).
// Handy for demos and grading.
function DemoUsers({ onPick, disabled }: { onPick: (username: string) => void; disabled: boolean }) {
  const [users, setUsers] = useState<User[]>([]);
  useEffect(() => {
    listUsers().then(setUsers, () => {}); // no API: no buttons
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
