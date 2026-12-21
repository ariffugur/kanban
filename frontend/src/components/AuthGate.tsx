"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { KanbanBoard } from "@/components/KanbanBoard";
import { ApiError, getCurrentUser, login, logout } from "@/lib/api";
import { DEMO_PASSWORD, DEMO_USERNAME } from "@/lib/auth";

type AuthState = "checking" | "signed-out" | "signed-in";

export const AuthGate = () => {
  const [authState, setAuthState] = useState<AuthState>("checking");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    getCurrentUser()
      .then(() => setAuthState("signed-in"))
      .catch((requestError: unknown) => {
        setAuthState("signed-out");
        if (!(requestError instanceof ApiError && requestError.status === 401)) {
          setError("Could not connect to the server. Check that it is running.");
        }
      });
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError("");

    try {
      await login(username, password);
      setAuthState("signed-in");
    } catch (requestError) {
      setError(
        requestError instanceof ApiError && requestError.status === 401
          ? "Username or password is incorrect."
          : "Could not sign in. Check that the server is running and try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = async () => {
    setIsSubmitting(true);
    setError("");
    try {
      await logout();
      setAuthState("signed-out");
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 401) {
        setAuthState("signed-out");
      } else {
        setError("Could not sign out. Check your connection and try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSessionExpired = useCallback(() => {
    setAuthState("signed-out");
    setError("Your session has expired. Sign in again to continue.");
  }, []);

  if (authState === "checking") {
    return (
      <main
        className="flex min-h-screen items-center justify-center text-sm text-[var(--gray-text)]"
        role="status"
      >
        Checking session...
      </main>
    );
  }

  if (authState === "signed-in") {
    return (
      <>
        {error && (
          <p className="mx-auto mt-4 max-w-[1500px] px-6 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}
        <KanbanBoard
          onLogout={handleLogout}
          onSessionExpired={handleSessionExpired}
          isLoggingOut={isSubmitting}
        />
      </>
    );
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-6 py-12">
      <div className="pointer-events-none absolute left-0 top-0 h-[420px] w-[420px] -translate-x-1/3 -translate-y-1/3 rounded-full bg-[radial-gradient(circle,_rgba(32,157,215,0.25)_0%,_rgba(32,157,215,0.05)_55%,_transparent_70%)]" />
      <div className="pointer-events-none absolute bottom-0 right-0 h-[520px] w-[520px] translate-x-1/4 translate-y-1/4 rounded-full bg-[radial-gradient(circle,_rgba(117,57,145,0.18)_0%,_rgba(117,57,145,0.05)_55%,_transparent_75%)]" />

      <section className="relative w-full max-w-md rounded-[32px] border border-[var(--stroke)] bg-white/90 p-8 shadow-[var(--shadow)] backdrop-blur sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--gray-text)]">
          Project workspace
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold text-[var(--navy-dark)]">
          Sign in to Kanban Studio
        </h1>
        <p className="mt-3 text-sm leading-6 text-[var(--gray-text)]">
          Use the demo account to open your project board.
        </p>

        <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
          <div>
            <label
              htmlFor="username"
              className="mb-2 block text-sm font-semibold text-[var(--navy-dark)]"
            >
              Username
            </label>
            <input
              id="username"
              name="username"
              autoComplete="username"
              required
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="w-full rounded-xl border border-[var(--stroke)] bg-white px-4 py-3 text-sm text-[var(--navy-dark)] outline-none transition focus:border-[var(--primary-blue)]"
            />
          </div>
          <div>
            <label
              htmlFor="password"
              className="mb-2 block text-sm font-semibold text-[var(--navy-dark)]"
            >
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-xl border border-[var(--stroke)] bg-white px-4 py-3 text-sm text-[var(--navy-dark)] outline-none transition focus:border-[var(--primary-blue)]"
            />
          </div>
          {error && (
            <p className="text-sm font-medium text-red-700" role="alert">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-full bg-[var(--secondary-purple)] px-5 py-3 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary-blue)]"
          >
            {isSubmitting ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <div className="mt-6 rounded-2xl bg-[var(--surface)] p-4 text-sm leading-6 text-[var(--gray-text)]">
          <p className="font-semibold text-[var(--navy-dark)]">Demo credentials</p>
          <p>
            Username: <code className="text-[var(--navy-dark)]">{DEMO_USERNAME}</code>
          </p>
          <p>
            Password: <code className="text-[var(--navy-dark)]">{DEMO_PASSWORD}</code>
          </p>
          <p className="mt-2 text-xs">Local MVP demo account.</p>
        </div>
      </section>
    </main>
  );
};
