"use client";

import { Check, Heart } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Poster } from "@/components/Poster";
import { ApiError, getGenres, getOnboardingMovies } from "@/lib/api";
import { session, useSession } from "@/lib/session";
import { track } from "@/lib/track";
import type { Movie } from "@/lib/types";

// One static page, shown once, right after sign-up (FRONTEND_PLAN.md §6 "Onboarding").
// Pick genres (saved as favorite genres) and tap movies you love (saved as liked movies: the engine counts
// each like a 5-star rating until you rate it, and marks it watched). Both go in one PUT preferences.
// Nothing on the page changes as you pick; the engine turns the picks into the first recommendations.

const TARGET = 5; // soft goal: ~5 ratings already beat the non-personalized baseline (Kluver & Konstan)

export function OnboardingFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const raw = params.get("next") ?? "/";
  const next = raw.startsWith("/") && !raw.startsWith("/onboarding") ? raw : "/";
  const { ready, user, needsOnboarding } = useSession();

  const [genres, setGenres] = useState<string[]>([]);
  const [loved, setLoved] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const startedAt = useRef(0);

  // The genre chips and the poster wall: the same popular, released movies for everyone.
  const [genreNames, setGenreNames] = useState<string[]>([]);
  const [wall, setWall] = useState<Movie[]>([]);
  useEffect(() => {
    let live = true;
    Promise.all([getGenres(), getOnboardingMovies()]).then(
      ([g, wall]) => {
        if (!live) return;
        setGenreNames(g.map((x) => x.name));
        setWall(wall);
      },
      () => live && setError("Couldn't load movies. Check that the API is running, then reload."),
    );
    return () => {
      live = false;
    };
  }, []);

  // Only for someone who just signed up. AuthGate sends signed-out visitors to /login; anyone already
  // onboarded goes straight on.
  const allowed = ready && user && needsOnboarding;
  useEffect(() => {
    if (ready && user && !needsOnboarding) router.replace(next);
  }, [ready, user, needsOnboarding, next, router]);
  useEffect(() => {
    if (!allowed || startedAt.current) return;
    startedAt.current = Date.now();
    track("onboarding_started");
  }, [allowed]);

  if (!allowed) return null;

  const toggleGenre = (g: string) => {
    const on = !genres.includes(g);
    setGenres(on ? [...genres, g] : genres.filter((x) => x !== g));
    track("onboarding_genre_toggled", { genre: g, on });
  };

  const toggleLove = (movie: Movie) => {
    const id = movie.movie_id;
    const on = !loved.includes(id);
    setLoved(on ? [...loved, id] : loved.filter((x) => x !== id));
    if (on) track("onboarding_movie_loved", { movie_id: id, position: wall.indexOf(movie) });
  };

  const summary = () => ({
    genres: genres.length,
    loved: loved.length,
    seconds: Math.round((Date.now() - startedAt.current) / 1000),
  });
  const finish = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await session.finishOnboarding(genres, loved);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't save your picks. Try again.");
      setBusy(false);
      return;
    }
    track("onboarding_finished", summary());
    router.replace(next);
  };
  const skip = () => {
    track("onboarding_skipped", summary());
    session.skipOnboarding();
    router.replace(next);
  };

  return (
    <div className="page-x mx-auto max-w-5xl pb-8 pt-8 sm:pt-12">
      <h1 className="text-2xl font-semibold sm:text-3xl">What do you like to watch?</h1>

      <section aria-labelledby="genres-heading" className="mt-6">
        <h2 id="genres-heading" className="text-sm text-muted">
          Pick 3 or more genres
        </h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {genreNames.map((g) => {
            const on = genres.includes(g);
            return (
              <li key={g}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleGenre(g)}
                  className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
                    on
                      ? "border-foreground bg-foreground text-background"
                      : "border-white/15 text-foreground hover:border-white/40"
                  }`}
                >
                  {on && <Check size={14} strokeWidth={2.5} aria-hidden />}
                  {g}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="movies-heading" className="mt-10">
        <h2 id="movies-heading" className="text-lg font-semibold">
          Tap movies you love
        </h2>
        <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
          {wall.map((m) => (
            <PosterPick
              key={m.movie_id}
              movie={m}
              loved={loved.includes(m.movie_id)}
              onToggle={() => toggleLove(m)}
            />
          ))}
        </ul>
      </section>

      {/* Sits above the phone tab bar; at the bottom of the window on computers. */}
      <div className="sticky bottom-[calc(52px+env(safe-area-inset-bottom))] z-30 -mx-4 mt-8 border-t border-white/10 bg-background/90 px-4 py-3 backdrop-blur mouse:bottom-0 sm:-mx-6 sm:px-6">
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="flex items-center gap-2.5 whitespace-nowrap" aria-live="polite">
            <div className="flex gap-1" aria-hidden>
              {Array.from({ length: TARGET }, (_, i) => (
                <span
                  key={i}
                  className={`h-1.5 w-3 rounded-full sm:w-5 transition-colors ${i < loved.length ? "bg-rose-500" : "bg-white/15"}`}
                />
              ))}
            </div>
            <span className="text-sm text-muted">
              {loved.length >= TARGET ? `${loved.length} picked` : `${loved.length} of ${TARGET}`}
            </span>
          </div>
          {error && (
            <span role="alert" className="text-sm text-red-400">
              {error}
            </span>
          )}
          <button type="button" onClick={skip} className="ml-auto whitespace-nowrap text-sm text-muted hover:text-foreground">
            Skip for now
          </button>
          <button
            type="button"
            onClick={finish}
            disabled={busy || (!loved.length && !genres.length)}
            className="rounded-md bg-foreground px-5 py-2 text-sm font-medium text-background hover:bg-white/85 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Finish
          </button>
        </div>
      </div>
    </div>
  );
}

function PosterPick({
  movie,
  loved,
  onToggle,
}: {
  movie: Movie;
  loved: boolean;
  onToggle: () => void;
}) {
  const year = movie.release_date?.slice(0, 4);
  return (
    <li className="group relative motion-safe:animate-pop-in">
      <button
        type="button"
        aria-pressed={loved}
        aria-label={`${movie.title} (${year})${loved ? ", loved" : ""}`}
        onClick={onToggle}
        className={`relative block w-full overflow-hidden rounded-lg outline-offset-2 transition focus-visible:outline-2 focus-visible:outline-white ${
          loved ? "ring-2 ring-rose-500" : ""
        }`}
      >
        <Poster
          movie={movie}
          sizes="(min-width: 768px) 180px, 30vw"
          className={`transition duration-200 ${loved ? "brightness-75" : "group-hover:brightness-110"}`}
        />
        {loved && (
          <span className="absolute inset-0 flex items-center justify-center motion-safe:animate-pop-in" aria-hidden>
            <Heart size={36} className="fill-rose-500 text-rose-500 drop-shadow-lg" />
          </span>
        )}
      </button>
      <p className="mt-1.5 truncate text-xs text-muted">{movie.title}</p>
    </li>
  );
}
