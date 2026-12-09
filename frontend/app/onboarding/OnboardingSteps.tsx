"use client";

import { Check, Heart } from "lucide-react";
import { useState, type Ref } from "react";
import { Poster } from "@/components/Poster";
import { tmdbImage } from "@/lib/images";
import type { Genre, Movie, Provider } from "@/lib/types";
import { genreType } from "./genre-fonts";

// The three onboarding screens. They only draw; OnboardingFlow keeps every pick, so Back loses nothing.

const SERVICES_FIRST = 15; // tiles shown before "Show all services"

function StepHeading({ title, text, headingRef }: { title: string; text: string; headingRef: Ref<HTMLHeadingElement> }) {
  return (
    <div>
      <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none sm:text-3xl">
        {title}
      </h1>
      <p className="mt-1.5 text-muted">{text}</p>
    </div>
  );
}

const CheckBadge = ({ size = 22 }: { size?: number }) => (
  <span
    className="absolute right-2 top-2 flex items-center justify-center rounded-full bg-foreground text-background motion-safe:animate-pop-in"
    style={{ width: size, height: size }}
    aria-hidden
  >
    <Check size={size - 8} strokeWidth={3} />
  </span>
);

// Step 1: which streaming services the user has. Optional: "None of these" (or nothing) means no filtering.
export function ServicesStep({
  providers,
  picked,
  none,
  onToggle,
  onNone,
  headingRef,
}: {
  providers: Provider[];
  picked: number[];
  none: boolean;
  onToggle: (p: Provider) => void;
  onNone: () => void;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const [all, setAll] = useState(false);
  // Keep a picked service visible even when the list is folded.
  const shown = all ? providers : providers.filter((p, i) => i < SERVICES_FIRST || picked.includes(p.provider_id));
  return (
    <section className="flex flex-col gap-5">
      <StepHeading
        headingRef={headingRef}
        title="Which streaming services do you have?"
        text="We'll only recommend movies you can watch on them. You can change this later."
      />
      <ul aria-label="Streaming services" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {shown.map((p) => {
          const on = picked.includes(p.provider_id);
          const logo = tmdbImage(p.logo_path, "w92");
          return (
            <li key={p.provider_id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onToggle(p)}
                className={`relative flex min-h-[76px] w-full items-center gap-3 rounded-xl border-2 px-3 py-3 text-left transition-colors ${
                  on ? "border-foreground bg-surface-2" : "border-white/[0.08] bg-surface hover:border-white/30"
                }`}
              >
                {logo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- TMDb already serves resized images
                  <img src={logo} alt="" loading="lazy" className="size-12 shrink-0 rounded-[10px] bg-surface-2 object-cover" />
                ) : (
                  <span
                    aria-hidden
                    className="flex size-12 shrink-0 items-center justify-center rounded-[10px] bg-surface-2 text-lg font-bold text-muted"
                  >
                    {p.name[0]}
                  </span>
                )}
                <span className="pr-5 text-sm font-medium leading-tight">{p.name}</span>
                {on && <CheckBadge />}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-pressed={none}
          onClick={onNone}
          className={`min-h-11 rounded-full border px-4.5 text-sm font-medium transition-colors ${
            none ? "border-foreground bg-foreground text-background" : "border-white/25 hover:border-white/50"
          }`}
        >
          None of these / I&apos;ll pick later
        </button>
        {providers.length > SERVICES_FIRST && (
          <button type="button" onClick={() => setAll(!all)} className="min-h-11 px-2 text-sm text-muted hover:text-foreground">
            {all ? "Show fewer" : `Show all ${providers.length} services`}
          </button>
        )}
      </div>
      <p className="text-xs text-muted">Streaming data by JustWatch</p>
    </section>
  );
}

// Step 2: genres as image cards, each name in a font that fits the genre.
export function GenresStep({
  genres,
  backdrops,
  picked,
  onToggle,
  headingRef,
}: {
  genres: Genre[];
  backdrops: Record<string, string>; // genre name -> TMDb backdrop path
  picked: string[];
  onToggle: (name: string) => void;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  return (
    <section className="flex flex-col gap-5">
      <StepHeading headingRef={headingRef} title="What do you like to watch?" text="Pick 3 or more genres." />
      <ul aria-label="Genres" className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
        {genres.map(({ name }) => {
          const on = picked.includes(name);
          const backdrop = backdrops[name];
          return (
            <li key={name}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onToggle(name)}
                className={`group relative block aspect-[4/3] w-full overflow-hidden rounded-[10px] bg-surface-2 text-left transition ${
                  on ? "ring-[3px] ring-foreground" : "ring-1 ring-white/[0.08] hover:ring-white/30"
                }`}
              >
                {backdrop && (
                  // eslint-disable-next-line @next/next/no-img-element -- TMDb already serves resized images
                  <img
                    src={tmdbImage(backdrop, "w780")!}
                    srcSet={`${tmdbImage(backdrop, "w300")} 300w, ${tmdbImage(backdrop, "w780")} 780w`}
                    sizes="(min-width: 1280px) 200px, (min-width: 768px) 25vw, 50vw"
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 size-full object-cover transition duration-300 group-hover:scale-105 motion-safe:animate-pop-in"
                  />
                )}
                {/* Dark scrim so the title stays readable on any image */}
                <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/10" />
                <span
                  className={`absolute inset-x-3 bottom-2.5 break-words leading-[1.05] text-foreground [text-shadow:0_1px_8px_rgb(0_0_0/0.6)] ${genreType(name)}`}
                >
                  {name}
                </span>
                {on && <CheckBadge size={24} />}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// "Horror, Romance and Sci-fi"
const listOf = (names: string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

// Step 3: the poster wall, from the picked genres.
export function MoviesStep({
  genres,
  movies,
  loved,
  canShowMore,
  onToggle,
  onShowMore,
  headingRef,
}: {
  genres: string[];
  movies: Movie[] | null; // null while loading
  loved: number[];
  canShowMore: boolean;
  onToggle: (m: Movie, position: number) => void;
  onShowMore: () => void;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  return (
    <section className="flex flex-col gap-5">
      <StepHeading
        headingRef={headingRef}
        title="Tap movies you love"
        text={`${genres.length ? `Popular in ${listOf(genres)}. ` : ""}Pick 5 or more.`}
      />
      {movies === null ? (
        <p className="text-sm text-muted" aria-live="polite">
          Loading movies…
        </p>
      ) : (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
          {movies.map((m, i) => (
            <PosterPick key={m.movie_id} movie={m} loved={loved.includes(m.movie_id)} onToggle={() => onToggle(m, i)} />
          ))}
        </ul>
      )}
      {canShowMore && (
        <button
          type="button"
          onClick={onShowMore}
          className="min-h-11 self-center rounded-md border border-white/15 bg-surface px-5 text-sm hover:border-white/35"
        >
          Show more
        </button>
      )}
    </section>
  );
}

function PosterPick({ movie, loved, onToggle }: { movie: Movie; loved: boolean; onToggle: () => void }) {
  const year = movie.release_date?.slice(0, 4);
  return (
    <li className="group relative motion-safe:animate-pop-in">
      <button
        type="button"
        aria-pressed={loved}
        aria-label={`${movie.title}${year ? ` (${year})` : ""}${loved ? ", loved" : ""}`}
        onClick={onToggle}
        className={`relative block w-full overflow-hidden rounded-lg outline-offset-2 transition focus-visible:outline-2 focus-visible:outline-white ${
          loved ? "ring-2 ring-rose-500" : ""
        }`}
      >
        <Poster
          movie={movie}
          sizes="(min-width: 1024px) 170px, (min-width: 768px) 18vw, 30vw"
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
