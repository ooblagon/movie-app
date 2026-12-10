"use client";

import { useEffect, useState } from "react";
import { getProviders } from "@/lib/api";
import { tmdbImage } from "@/lib/images";
import { useSession } from "@/lib/session";
import type { Movie, Provider } from "@/lib/types";

// Where a movie streams (US, subscription): the service logos, the user's own services first and ringed.
// Only on the movie page ("More info"); cards, hover cards and the Tonight pick leave it out.
// The movie only carries names (Movie.providers); logos come from GET /api/providers, fetched once and shared.
// Renders nothing for a movie on no service we track (and for upcoming movies, which have none yet).

function useProviderLogos() {
  const [byName, setByName] = useState<Map<string, Provider>>(new Map());
  useEffect(() => {
    let live = true;
    getProviders().then(
      (list) => live && setByName(new Map(list.map((p) => [p.name, p]))),
      () => {}, // no logos: the names still show as text
    );
    return () => {
      live = false;
    };
  }, []);
  return byName;
}

// The movie's services, the user's own first (then TMDb's order, most movies first).
export function useMovieServices(movie: Movie) {
  const { services } = useSession();
  const mine = movie.providers.filter((p) => services.includes(p));
  const others = movie.providers.filter((p) => !services.includes(p));
  return { mine, all: [...mine, ...others] };
}

type Props = {
  movie: Movie;
  max?: number; // show at most this many logos, then "+N"
  size?: "sm" | "md";
  names?: boolean; // the name next to each logo (the details page)
  className?: string;
};

export function ServiceBadges({ movie, max = 99, size = "sm", names = false, className = "" }: Props) {
  const logos = useProviderLogos();
  const { mine, all } = useMovieServices(movie);
  if (!all.length) return null;
  const shown = all.slice(0, max);
  const more = all.length - shown.length;
  const box = size === "sm" ? "size-6 rounded-md" : "size-9 rounded-lg";

  return (
    <ul className={`flex flex-wrap items-center gap-1.5 ${className}`} aria-label="Streaming on">
      {shown.map((name) => {
        const own = mine.includes(name);
        const logo = tmdbImage(logos.get(name)?.logo_path ?? null, "w92");
        const label = own ? `${name} (one of your services)` : name;
        return (
          <li key={name} title={label} className={`flex items-center gap-2 ${names ? "pr-2" : ""}`}>
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element -- TMDb already serves resized images
              <img
                src={logo}
                alt={names ? "" : label}
                loading="lazy"
                className={`${box} shrink-0 bg-surface-2 object-cover ${own ? "ring-2 ring-star" : ""}`}
              />
            ) : (
              <span className={`rounded-md bg-surface-2 px-2 py-0.5 text-xs ${own ? "ring-2 ring-star" : ""}`}>{name}</span>
            )}
            {names && logo && (
              <span className="text-sm">
                {name}
                {own && <span className="text-star"> · yours</span>}
              </span>
            )}
          </li>
        );
      })}
      {more > 0 && <li className="text-xs text-muted">+{more}</li>}
    </ul>
  );
}
