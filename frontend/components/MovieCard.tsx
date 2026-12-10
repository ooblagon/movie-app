"use client";

import Link from "next/link";
import { Bookmark, Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatDate, releaseYear } from "@/lib/format";
import { useMovieActions } from "@/lib/use-movie-actions";
import type { Movie } from "@/lib/types";
import { HoverCard, placeHoverCard, type HoverPhase, type Placement } from "./HoverCard";
import { StarRating } from "./StarRating";
import { Thumbnail } from "./Thumbnail";

// How long the pointer has to rest on a card before the hover card opens (so sweeping the mouse
// across a row doesn't set off every card). Its clip starts loading, hidden, a bit earlier: YouTube
// needs a few seconds before the clip can be shown (see ClipPreview), so every bit counts.
const PRELOAD_DELAY_MS = 120;
const HOVER_DELAY_MS = 400;
// The hover card opens on top of the card, so the pointer "leaves" the card as it moves onto it.
// This short grace period lets it get there before anything closes.
const CLOSE_DELAY_MS = 80;

// Shown on hover (and always on touch screens, which have no hover).
const onHover = "opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100";

// Landscape movie card: 16:9 art with the title on it, then year/genre (or release date).
// Watchlist and Watched buttons sit on the art; once you mark it watched, your stars appear under it.
// On desktop, resting on it opens a bigger hover card above the page that plays a clip (HoverCard).
export function MovieCard({ movie }: { movie: Movie }) {
  const actions = useMovieActions(movie);
  const { onList, watched, rating, armed, released } = actions;
  const upcoming = !released;

  const art = useRef<HTMLDivElement>(null);
  const openTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const dismissed = useRef(false); // closed with Escape: stays closed until the pointer leaves
  const [hover, setHover] = useState<{ placement: Placement; phase: HoverPhase } | null>(null);

  const cancelOpen = () => {
    clearTimeout(openTimer.current);
    openTimer.current = undefined;
  };
  // Shrinks back onto the card, or just goes away if it never showed.
  const close = () => setHover((h) => h && (h.phase === "preload" ? null : { ...h, phase: "closing" }));

  const enter = () => {
    clearTimeout(closeTimer.current);
    if (hover) {
      if (hover.phase === "closing") setHover({ ...hover, phase: "open" }); // back on it while it shrank
      return;
    }
    if (dismissed.current || openTimer.current !== undefined) return;
    if (!window.matchMedia("(hover: hover)").matches) return;
    openTimer.current = setTimeout(() => {
      if (!art.current) return (openTimer.current = undefined);
      setHover({ placement: placeHoverCard(art.current), phase: "preload" });
      openTimer.current = setTimeout(() => {
        openTimer.current = undefined;
        setHover((h) => h && { ...h, phase: "open" });
      }, HOVER_DELAY_MS - PRELOAD_DELAY_MS);
    }, PRELOAD_DELAY_MS);
  };
  // React misses mouseenter when whatever was under a resting pointer goes away (say the
  // sign-in popup closes over this card), so any movement on the card counts too.
  const move = () => {
    if (!hover && openTimer.current === undefined) enter();
  };
  const leave = () => {
    dismissed.current = false;
    cancelOpen();
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(close, CLOSE_DELAY_MS);
  };

  // Scrolling (the page or the row) or resizing drops it at once; Escape closes it.
  const isShown = hover !== null;
  useEffect(() => {
    if (!isShown) return;
    const drop = () => {
      cancelOpen();
      setHover(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      dismissed.current = true;
      cancelOpen();
      close();
    };
    window.addEventListener("scroll", drop, { capture: true, passive: true });
    window.addEventListener("resize", drop);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", drop, { capture: true });
      window.removeEventListener("resize", drop);
      window.removeEventListener("keydown", onKey);
    };
  }, [isShown]);

  useEffect(
    () => () => {
      clearTimeout(openTimer.current);
      clearTimeout(closeTimer.current);
    },
    [],
  );

  return (
    <div onMouseEnter={enter} onMouseMove={move} onMouseLeave={leave} className="group relative w-full">
      <div ref={art} className="relative rounded-lg">
        <Link
          href={`/movies/${movie.movie_id}`}
          className="block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <Thumbnail movie={movie} className="transition group-hover:brightness-110" />
          <span className="sr-only">{movie.title}</span>
        </Link>

        {movie.imdb_rating !== null && (
          <span
            className={`pointer-events-none absolute left-2 top-2 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold ${onHover}`}
          >
            IMDb {movie.imdb_rating.toFixed(1)}
          </span>
        )}

        <div className="absolute right-2 top-2 flex gap-1.5">
          {released && (
            <button
              type="button"
              onClick={actions.toggleWatched}
              aria-label={
                armed
                  ? `Click again to remove your rating and unmark ${movie.title}`
                  : watched
                    ? `Unmark ${movie.title} as watched`
                    : `Mark ${movie.title} as watched`
              }
              aria-pressed={watched}
              title={armed ? "Click again to remove your rating" : watched ? "Watched" : "Mark as watched"}
              className={`rounded-md p-1.5 transition-colors ${
                armed ? "bg-red-500/90 hover:bg-red-500" : "bg-black/60 hover:bg-black/80"
              } ${watched ? "" : onHover}`}
            >
              {armed ? <X size={16} /> : <Check size={16} className={watched ? "text-emerald-400" : ""} strokeWidth={watched ? 3 : 2} />}
            </button>
          )}
          <button
            type="button"
            onClick={actions.toggleWatchlist}
            aria-label={onList ? `Remove ${movie.title} from your watchlist` : `Add ${movie.title} to your watchlist`}
            aria-pressed={onList}
            title={onList ? "On your watchlist" : "Add to watchlist"}
            className={`rounded-md bg-black/60 p-1.5 hover:bg-black/80 ${onList ? "" : onHover}`}
          >
            <Bookmark size={16} className={onList ? "fill-foreground" : ""} />
          </button>
        </div>
      </div>

      <div className="mt-2 flex min-h-6 items-center justify-between gap-2">
        <p className="truncate text-xs text-muted">
          {upcoming
            ? formatDate(movie.release_date)
            : [releaseYear(movie.release_date), movie.genres.slice(0, 2).join(", ")].filter(Boolean).join(" · ")}
        </p>
        {watched && released && (
          <div className="-my-1 shrink-0 motion-safe:animate-pop-in">
            <StarRating value={rating} onChange={actions.rate} label={movie.title} />
          </div>
        )}
      </div>

      {hover && (
        <HoverCard
          movie={movie}
          placement={hover.placement}
          phase={hover.phase}
          onPointerEnter={enter}
          onPointerLeave={leave}
          onClosed={() => setHover(null)}
        />
      )}
    </div>
  );
}
