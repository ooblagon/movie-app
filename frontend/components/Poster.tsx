import { Film } from "lucide-react";
import { tmdbImage } from "@/lib/images";
import type { Movie } from "@/lib/types";

type Props = {
  movie: Movie;
  className?: string;
  // How wide the poster is drawn, so the browser picks the smallest TMDb size that's sharp enough.
  sizes: string;
  priority?: boolean; // load right away (e.g. the details page) instead of when scrolled into view
};

// TMDb poster (2:3 portrait), or a tinted placeholder with the title when there's no image.
export function Poster({ movie, className = "", sizes, priority = false }: Props) {
  if (movie.poster_path) {
    const srcSet = (["w185", "w342", "w500", "w780"] as const)
      .map((s) => `${tmdbImage(movie.poster_path, s)} ${s.slice(1)}w`)
      .join(", ");
    return (
      // eslint-disable-next-line @next/next/no-img-element -- TMDb already serves resized images
      <img
        src={tmdbImage(movie.poster_path, "w342")!}
        srcSet={srcSet}
        sizes={sizes}
        loading={priority ? "eager" : "lazy"}
        alt=""
        className={`aspect-[2/3] w-full rounded-lg bg-surface object-cover ${className}`}
      />
    );
  }

  const hue = (movie.movie_id * 47) % 360;
  return (
    <div
      className={`flex aspect-[2/3] w-full flex-col items-center justify-center gap-2 rounded-lg p-3 text-center ${className}`}
      style={{ background: `linear-gradient(160deg, hsl(${hue} 35% 26%), hsl(${hue} 30% 12%))` }}
    >
      <Film size={22} className="text-white/30" aria-hidden />
      <span className="line-clamp-3 text-xs font-medium text-white/60">{movie.title}</span>
    </div>
  );
}
