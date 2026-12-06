"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { session } from "@/lib/session";

// Mock log-in / sign-up. Any username and password works until the backend's
// POST /api/login and POST /api/users exist.
export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") ?? "/";
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const username = String(data.get("username") ?? "").trim();
    const password = String(data.get("password") ?? "");
    const found: Record<string, string> = {};
    if (!username) found.username = "Enter a username";
    if (password.length < (mode === "signup" ? 8 : 1))
      found.password = mode === "signup" ? "Use at least 8 characters" : "Enter your password";
    setErrors(found);
    if (Object.keys(found).length) return;

    session.signIn(username);
    // TODO: new users go to /onboarding once it exists
    router.push(next.startsWith("/") ? next : "/");
  }

  const other = mode === "login" ? "/signup" : "/login";
  const keepNext = params.get("next") ? `?next=${encodeURIComponent(next)}` : "";

  return (
    <div className="mx-auto w-full max-w-sm px-6 py-20">
      <h1 className="text-center text-2xl font-semibold">
        {mode === "login" ? "Log in" : "Create your account"}
      </h1>
      <form onSubmit={submit} noValidate className="mt-8 space-y-4">
        <Field label={mode === "login" ? "Username or email" : "Username"} name="username" error={errors.username} autoComplete="username" />
        {mode === "signup" && <Field label="Email" name="email" type="email" autoComplete="email" />}
        <Field
          label="Password"
          name="password"
          type={showPassword ? "text" : "password"}
          error={errors.password}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          trailing={
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              title={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((s) => !s)}
              className="p-1 text-muted hover:text-foreground"
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          }
        />
        <button className="w-full rounded-md bg-foreground py-2.5 font-medium text-background hover:bg-white/85">
          {mode === "login" ? "Log in" : "Create account"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {mode === "login" ? "New here? " : "Have an account? "}
        <Link href={other + keepNext} className="text-foreground underline-offset-4 hover:underline">
          {mode === "login" ? "Sign up" : "Log in"}
        </Link>
      </p>
    </div>
  );
}

type FieldProps = {
  label: string;
  name: string;
  type?: string;
  error?: string;
  autoComplete?: string;
  trailing?: React.ReactNode;
};

function Field({ label, name, type = "text", error, autoComplete, trailing }: FieldProps) {
  return (
    <label className="block">
      <span className="text-sm text-muted">{label}</span>
      <div
        className={`mt-1 flex items-center rounded-md border bg-surface pr-2 focus-within:border-white/40 ${error ? "border-red-400/70" : "border-white/10"}`}
      >
        <input
          name={name}
          type={type}
          autoComplete={autoComplete}
          aria-invalid={!!error}
          className="w-full bg-transparent px-3 py-2 outline-none"
        />
        {trailing}
      </div>
      {error && <span className="mt-1 block text-sm text-red-400">{error}</span>}
    </label>
  );
}
