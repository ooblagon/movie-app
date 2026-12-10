"use client";

import { ChevronLeft } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApiError, getGenres, getProviders, getTrending } from "@/lib/api";
import { session, useSession } from "@/lib/session";
import { track } from "@/lib/track";
import type { Genre, Movie, Provider } from "@/lib/types";
import { GenresStep, MoviesStep, ServicesStep } from "./OnboardingSteps";

// Shown once, right after sign-up (FRONTEND_PLAN.md §6 "Onboarding"). Three steps on one page:
// 1. streaming services (skipped while the backend has no provider data), 2. genres, 3. movies you love.
// Back keeps every pick. Nothing is saved until Finish, which sends them all in one PUT preferences: services
// (recommendations stick to them), favorite genres, and loved movies (the engine counts each like a 5-star
// rating until it's rated, and the backend marks them watched). Skip for now saves nothing.

type Step = "services" | "genres" | "movies";

const MIN_GENRES = 3;
const TARGET = 5; // soft goal: ~5 ratings already beat the non-personalized baseline (Kluver & Konstan)
const CARD_POOL = 8; // movies per genre fetched to find each genre card's backdrop
const WALL_POOL = 40; // movies per picked genre for the poster wall
const WALL_FIRST = 20; // posters shown at first; Show more adds WALL_MORE
const WALL_MORE = 15;

export function OnboardingFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const raw = params.get("next") ?? "/";
  const next = raw.startsWith("/") && !raw.startsWith("/onboarding") ? raw : "/";
  const { ready, user, needsOnboarding } = useSession();

  // What the steps show
  const [providers, setProviders] = useState<Provider[] | null>(null); // null while loading
  const [genreList, setGenreList] = useState<Genre[]>([]);
  const [backdrops, setBackdrops] = useState<Record<string, string>>({});
  const [wall, setWall] = useState<{ key: string; movies: Movie[] } | null>(null);
  const [shown, setShown] = useState(WALL_FIRST);

  // The picks
  const [services, setServices] = useState<number[]>([]);
  const [noServices, setNoServices] = useState(false);
  const [genres, setGenres] = useState<string[]>([]);
  const [loved, setLoved] = useState<number[]>([]);

  const [stepNo, setStepNo] = useState(0);
  const [triedShort, setTriedShort] = useState(false); // Continue pressed with too few genres
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const startedAt = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  // Services, genres and each genre card's backdrop. A failed provider call just skips that step.
  useEffect(() => {
    let live = true;
    getProviders().then(
      (p) => live && setProviders(p),
      () => live && setProviders([]),
    );
    getGenres().then(
      async (gs) => {
        if (!live) return;
        setGenreList(gs);
        // Each genre gets the backdrop of its most popular movie not already on another card. One call for the
        // popular movies covers most genres; only the genres it misses get a call of their own.
        const used = new Set<number>();
        const pick: Record<string, string> = {};
        const take = (genre: string, movies: Movie[]) => {
          const m = movies.find((m) => m.backdrop_path && !used.has(m.movie_id) && m.genres.includes(genre));
          if (!m) return;
          used.add(m.movie_id);
          pick[genre] = m.backdrop_path!;
        };
        const popular = await getTrending(50).catch(() => [] as Movie[]);
        gs.forEach((g) => take(g.name, popular));
        if (!live) return;
        setBackdrops({ ...pick });
        const missing = gs.filter((g) => !pick[g.name]);
        const pools = await Promise.all(missing.map((g) => getTrending(CARD_POOL, g.name).catch(() => [] as Movie[])));
        missing.forEach((g, i) => take(g.name, pools[i]));
        if (live) setBackdrops({ ...pick });
      },
      () => live && setError("Couldn't load genres. Check that the API is running, then reload."),
    );
    return () => {
      live = false;
    };
  }, []);

  const steps: Step[] = providers?.length ? ["services", "genres", "movies"] : ["genres", "movies"];
  const step = steps[Math.min(stepNo, steps.length - 1)];

  // The poster wall: popular movies of each picked genre, taken in turn, then popular overall. Loaded on reaching
  // step 3, and again if the genres changed after going Back (loved movies are kept either way).
  const wallKey = [...genres].sort().join("|");
  useEffect(() => {
    if (step !== "movies" || wall?.key === wallKey) return;
    let live = true;
    const picked = wallKey ? wallKey.split("|") : [];
    Promise.all([
      Promise.all(picked.map((g) => getTrending(WALL_POOL, g).catch(() => [] as Movie[]))),
      getTrending(50).catch(() => [] as Movie[]),
    ]).then(([lists, popular]) => {
      if (!live) return;
      const seen = new Set<number>();
      const movies: Movie[] = [];
      const add = (m: Movie | undefined) => {
        if (!m || seen.has(m.movie_id)) return;
        seen.add(m.movie_id);
        movies.push(m);
      };
      for (let i = 0; i < WALL_POOL; i++) lists.forEach((l) => add(l[i]));
      popular.forEach(add);
      if (!movies.length) setError("Couldn't load movies. Check that the API is running, then reload.");
      setWall({ key: wallKey, movies });
      setShown(WALL_FIRST);
    });
    return () => {
      live = false;
    };
  }, [step, wallKey, wall?.key]);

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

  // Each new step: count it, and (after the first) move focus to its heading so screen readers announce it.
  const loaded = allowed && providers !== null;
  useEffect(() => {
    if (!loaded) return;
    track("onboarding_step_viewed", { step, number: steps.indexOf(step) + 1, of: steps.length });
    if (moved.current) heading.current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per step, not when the list of steps is rebuilt
  }, [loaded, step]);

  if (!allowed) return null;
  if (!loaded) return <div className="page-x mx-auto max-w-6xl pt-12 text-sm text-muted">Loading…</div>;

  const index = steps.indexOf(step);
  const go = (to: number) => {
    moved.current = true;
    setError(undefined);
    setStepNo(to);
    window.scrollTo({ top: 0 });
  };
  const back = () => {
    track("onboarding_back", { from: step });
    go(index - 1);
  };

  const toggleService = (p: Provider) => {
    const on = !services.includes(p.provider_id);
    setServices(on ? [...services, p.provider_id] : services.filter((x) => x !== p.provider_id));
    setNoServices(false);
    track("onboarding_service_toggled", { provider_id: p.provider_id, on });
  };
  const toggleNoServices = () => {
    setNoServices(!noServices);
    setServices([]);
    track("onboarding_no_services", { on: !noServices });
  };
  const toggleGenre = (g: string) => {
    const on = !genres.includes(g);
    setGenres(on ? [...genres, g] : genres.filter((x) => x !== g));
    track("onboarding_genre_toggled", { genre: g, on });
  };
  const toggleLove = (movie: Movie, position: number) => {
    const id = movie.movie_id;
    const on = !loved.includes(id);
    setLoved(on ? [...loved, id] : loved.filter((x) => x !== id));
    if (on) track("onboarding_movie_loved", { movie_id: id, position });
  };

  const summary = () => ({
    services: services.length,
    genres: genres.length,
    loved: loved.length,
    seconds: Math.round((Date.now() - startedAt.current) / 1000),
  });
  const finish = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await session.finishOnboarding(genres, loved, services);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't save your picks. Try again.");
      setBusy(false);
      return;
    }
    track("onboarding_finished", summary());
    router.replace(next);
  };
  const skip = () => {
    track("onboarding_skipped", { ...summary(), step });
    session.skipOnboarding();
    router.replace(next);
  };
  // Continue never sits disabled: on the genres step it says what's missing instead.
  const proceed = () => {
    if (step === "genres" && genres.length < MIN_GENRES) {
      setTriedShort(true);
      track("onboarding_genres_short", { picked: genres.length });
      return;
    }
    if (step === "movies") void finish();
    else go(index + 1);
  };

  const missing = MIN_GENRES - genres.length;
  const notice =
    error ??
    (step === "genres" && triedShort && missing > 0
      ? `Pick ${missing} more genre${missing === 1 ? "" : "s"} to continue.`
      : undefined);
  const movies = wall?.key === wallKey ? wall.movies : null;

  const skipButton = (className: string) => (
    <button type="button" onClick={skip} className={`whitespace-nowrap text-sm text-muted hover:text-foreground ${className}`}>
      Skip for now
    </button>
  );

  return (
    <div className="page-x mx-auto max-w-6xl pb-8 pt-8 sm:pt-10">
      <div className="mb-5 flex items-center gap-3">
        <div className="flex gap-1.5" aria-hidden>
          {steps.map((s, i) => (
            <span key={s} className={`h-1.5 w-8 rounded-full sm:w-10 ${i <= index ? "bg-foreground" : "bg-white/15"}`} />
          ))}
        </div>
        <span className="text-sm text-muted">
          Step {index + 1} of {steps.length}
        </span>
        {/* Phones: Skip sits up here so the bottom bar has room */}
        {skipButton("ml-auto min-h-11 sm:hidden")}
      </div>

      {step === "services" && (
        <ServicesStep
          providers={providers}
          picked={services}
          none={noServices}
          onToggle={toggleService}
          onNone={toggleNoServices}
          headingRef={heading}
        />
      )}
      {step === "genres" && (
        <GenresStep genres={genreList} backdrops={backdrops} picked={genres} onToggle={toggleGenre} headingRef={heading} />
      )}
      {step === "movies" && (
        <MoviesStep
          genres={genres}
          movies={movies && movies.slice(0, shown)}
          loved={loved}
          canShowMore={!!movies && shown < movies.length}
          onToggle={toggleLove}
          onShowMore={() => {
            setShown(shown + WALL_MORE);
            track("onboarding_show_more", { shown: shown + WALL_MORE });
          }}
          headingRef={heading}
        />
      )}

      {/* Sits above the phone tab bar; at the bottom of the window on computers. */}
      <div className="sticky bottom-[calc(52px+env(safe-area-inset-bottom))] z-30 -mx-4 mt-8 border-t border-white/10 bg-background/90 px-4 py-3 backdrop-blur mouse:bottom-0 sm:-mx-6 sm:px-6">
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="flex min-w-0 items-center gap-2.5" aria-live="polite">
            {step === "movies" && (
              <div className="flex gap-1" aria-hidden>
                {Array.from({ length: TARGET }, (_, i) => (
                  <span
                    key={i}
                    className={`h-1.5 w-3 rounded-full transition-colors sm:w-5 ${i < loved.length ? "bg-rose-500" : "bg-white/15"}`}
                  />
                ))}
              </div>
            )}
            <span className="truncate text-sm text-muted">{status(step, services.length, noServices, genres.length, loved.length)}</span>
          </div>
          {notice && (
            <span role="alert" className="hidden text-sm text-red-400 sm:inline">
              {notice}
            </span>
          )}
          {skipButton("ml-auto hidden min-h-11 sm:block")}
          <div className="ml-auto flex items-center gap-2 sm:ml-0 sm:gap-3">
            {index > 0 && (
              <button
                type="button"
                onClick={back}
                aria-label="Back"
                className="flex min-h-11 items-center gap-1 rounded-md border border-white/25 px-2.5 text-sm hover:border-white/50 sm:px-4"
              >
                <ChevronLeft size={18} aria-hidden className="sm:hidden" />
                <span className="hidden sm:inline">Back</span>
              </button>
            )}
            <button
              type="button"
              onClick={proceed}
              disabled={busy}
              className="min-h-11 whitespace-nowrap rounded-md bg-foreground px-5 text-sm font-medium text-background hover:bg-white/85 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {step === "movies" ? (busy ? "Saving…" : "Finish") : "Continue"}
            </button>
          </div>
        </div>
        {notice && (
          <p role="alert" className="mt-2 text-sm text-red-400 sm:hidden">
            {notice}
          </p>
        )}
      </div>
    </div>
  );
}

function status(step: Step, services: number, none: boolean, genres: number, loved: number) {
  if (step === "services") return none ? "Not filtering by service" : services ? `${services} selected` : "Pick any you have";
  if (step === "genres") return genres >= MIN_GENRES ? `${genres} picked` : `${genres} of ${MIN_GENRES} picked`;
  return loved >= TARGET ? `${loved} picked` : `${loved} of ${TARGET}`;
}
