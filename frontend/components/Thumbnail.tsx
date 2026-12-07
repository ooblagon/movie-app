"use client";

import { Film } from "lucide-react";
import { useState } from "react";
import { tmdbImage } from "@/lib/images";
import type { Movie } from "@/lib/types";

const SIZES = "(min-width: 1024px) 300px, 260px";

// Netflix-style 16:9 card art: TMDb backdrop with the movie's title logo in the corner.
// Falls back to the poster (cropped), then to a tinted placeholder; the title falls back to text.
export function Thumbnail({ movie, className = "", zoom = false, quiet = false, children }: {
  movie: Movie;
  className?: string;
  zoom?: boolean; // slowly push in on the art (hover card, while its clip loads)
  quiet?: boolean; // a clip is playing: the title and the shade under it slip away
  children?: React.ReactNode; // layer between the art and the title, e.g. a playing clip
}) {
  // Out quickly (fading and sinking a little), back in a touch slower.
  const away = quiet
    ? "translate-y-1.5 opacity-0 transition-[opacity,translate] duration-300 ease-out"
    : "transition-[opacity,translate] duration-500 ease-out";
  return (
    <div className={`relative aspect-video w-full overflow-hidden rounded-lg bg-surface ${className}`}>
      <Art movie={movie} zoom={zoom} />
      {children}
      <div className={`absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent ${quiet ? "opacity-0 transition-opacity duration-500" : "transition-opacity duration-500"}`} />
      <div className={`absolute inset-x-3 bottom-2.5 ${away}`}>
        <Title movie={movie} />
      </div>
    </div>
  );
}

function Art({ movie, zoom }: { movie: Movie; zoom: boolean }) {
  const fill = `absolute inset-0 h-full w-full object-cover ${zoom ? "animate-ken-burns motion-reduce:animate-none" : ""}`;

  /* eslint-disable @next/next/no-img-element -- TMDb already serves resized images */
  if (movie.backdrop_path) {
    const srcSet = (["w300", "w780"] as const)
      .map((s) => `${tmdbImage(movie.backdrop_path, s)} ${s.slice(1)}w`)
      .join(", ");
    return (
      <img
        src={tmdbImage(movie.backdrop_path, "w780")!}
        srcSet={srcSet}
        sizes={SIZES}
        loading="lazy"
        alt=""
        className={fill}
      />
    );
  }
  if (movie.poster_path) {
    // No backdrop: the top part of the poster usually holds the main artwork.
    return (
      <img
        src={tmdbImage(movie.poster_path, "w500")!}
        loading="lazy"
        alt=""
        className={`${fill} object-[50%_20%]`}
      />
    );
  }
  /* eslint-enable @next/next/no-img-element */

  const hue = (movie.movie_id * 47) % 360;
  return (
    <div
      className="absolute inset-0 flex items-center justify-center pb-6"
      style={{ background: `linear-gradient(135deg, hsl(${hue} 35% 28%), hsl(${hue} 30% 12%))` }}
    >
      <Film size={28} className="text-white/15" aria-hidden />
    </div>
  );
}

function Title({ movie }: { movie: Movie }) {
  const [failed, setFailed] = useState(false);
  const logo = tmdbImage(movie.logo_path, "w300");

  if (logo && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- TMDb already serves resized images
      <img
        src={logo}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-auto max-h-12 w-auto max-w-[65%] object-contain object-left-bottom drop-shadow-[0_1px_6px_rgba(0,0,0,0.7)]"
      />
    );
  }
  return (
    <p className="line-clamp-2 text-sm font-semibold leading-snug drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] sm:text-base">
      {movie.title}
    </p>
  );
}
