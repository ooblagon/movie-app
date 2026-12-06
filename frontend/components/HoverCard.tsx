"use client";

import Link from "next/link";
import { Bookmark, ChevronDown, Star, Volume2, VolumeX } from "lucide-react";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MOCK_TODAY } from "@/lib/mock-data";
import { formatDate, formatRuntime } from "@/lib/format";
import { canPlaySound, previewSound, usePreviewSound } from "@/lib/preview-sound";
import { session, useSession } from "@/lib/session";
import type { Movie } from "@/lib/types";
import { ClipPreview } from "./ClipPreview";
import { useSignInPrompt } from "./SignInPrompt";
import { StarRating } from "./StarRating";
import { Thumbnail } from "./Thumbnail";

// How much wider the hover card is than the card it grows out of.
const SCALE = 1.45;
// The info panel under the clip has a fixed height (its text lines don't wrap), so the whole
// hover card's size is known before it renders and it can be placed inside the window.
const PANEL_H = 124;
const MARGIN = 12; // from the window edges and the navbar
const DURATION_MS = 280;
const EASING = "cubic-bezier(0.2, 0.8, 0.2, 1)";

// Fired when a hover card's clip appears (the banner listens and mutes itself).
export const HOVER_CLIP_EVENT = "movierec:hover-clip";

// Rows and grids mark their edges with this attribute; cards at an edge grow inward.
export const HOVER_BOUNDS_ATTR = "data-hover-bounds";

// Where the hover card sits (window coordinates) and how to shrink it back onto the card.
export type Placement = {
  left: number;
  top: number;
  width: number;
  from: { x: number; y: number; scale: number }; // transform that lays it over the card art
};

// Measured when the hover card opens: centred on the card's art, but cards at the left edge of
// their row grow to the right, cards at the right edge grow to the left, and it always stays
// inside the window and below the navbar.
export function placeHoverCard(art: HTMLElement): Placement {
  const r = art.getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const bounds = art.closest(`[${HOVER_BOUNDS_ATTR}]`)?.getBoundingClientRect() ?? { left: 0, right: vw };
  // A card half scrolled out of its row grows from its visible part.
  const visLeft = Math.max(r.left, bounds.left);
  const visRight = Math.min(r.right, bounds.right);

  const width = Math.min(r.width * SCALE, vw - 2 * MARGIN);
  const growth = width - r.width;
  let left = r.left + r.width / 2 - width / 2;
  if (visLeft - bounds.left < growth / 2) left = visLeft;
  else if (bounds.right - visRight < growth / 2) left = visRight - width;
  left = Math.min(Math.max(left, MARGIN), vw - MARGIN - width);

  const videoH = (width * 9) / 16;
  const navBottom = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
  let top = r.top + r.height / 2 - videoH / 2;
  top = Math.min(top, vh - MARGIN - videoH - PANEL_H);
  top = Math.max(top, Math.max(navBottom, 0) + MARGIN);

  return { left, top, width, from: { x: r.left - left, y: r.top - top, scale: r.width / width } };
}

// preload: mounted but invisible, so the clip can start loading before it opens.
// open: grown to full size. closing: shrinking back onto the card.
export type HoverPhase = "preload" | "open" | "closing";

type Props = {
  movie: Movie;
  placement: Placement;
  phase: HoverPhase;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  onClosed: () => void; // the shrink animation finished
};

// Netflix-style hover card: grows out of a movie card into a bigger card floating above the
// page, with the clip on top and Save / your stars / details, the facts and genres below.
// Rendered in a portal so the row's sideways scrolling can't clip it. Mouse only: keyboard and
// touch users get the same actions on the card itself.
export function HoverCard({ movie, placement, phase, onPointerEnter, onPointerLeave, onClosed }: Props) {
  const { user, saved, ratings } = useSession();
  const prompt = useSignInPrompt();
  const soundOn = usePreviewSound();

  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const animations = useRef<Animation[]>([]);
  const latestOnClosed = useRef(onClosed);
  useEffect(() => {
    latestOnClosed.current = onClosed;
  });

  const [showing, setShowing] = useState(false); // the clip is on screen
  // Only one clip talks at a time: the home banner mutes itself when a hover clip appears.
  useEffect(() => {
    if (showing) window.dispatchEvent(new Event(HOVER_CLIP_EVENT));
  }, [showing]);
  const [soundBlocked, setSoundBlocked] = useState(() => !canPlaySound());
  const muted = !soundOn || soundBlocked;

  const isSaved = saved.includes(movie.movie_id);
  const myRating = ratings[movie.movie_id] ?? null;
  const upcoming = movie.release_date > MOCK_TODAY;

  // Opening grows it from the card's art to full size (just fades with reduced motion) and fades
  // the panel in. Closing plays that backwards; reopening mid-way turns it around again.
  useLayoutEffect(() => {
    if (phase === "preload") return;
    if (animations.current.length) {
      const forward = phase === "open";
      for (const a of animations.current) if (a.playbackRate > 0 !== forward) a.reverse();
      animations.current[0].onfinish = forward ? null : () => latestOnClosed.current();
      return;
    }
    if (phase !== "open") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const options: KeyframeAnimationOptions = {
      duration: reduce ? 150 : DURATION_MS,
      easing: EASING,
      fill: "both",
    };
    const { x, y, scale } = placement.from;
    const grow = reduce
      ? root.current!.animate([{ opacity: 0 }, { opacity: 1 }], options)
      : root.current!.animate(
          [{ transform: `translate(${x}px, ${y}px) scale(${scale})` }, { transform: "none" }],
          options,
        );
    const fade = panel.current!.animate([{ opacity: 0 }, { opacity: 1 }], options);
    animations.current = [grow, fade];
  }, [phase, placement]);

  const toggleSound = () => {
    if (muted) {
      previewSound.set(true);
      setSoundBlocked(false); // this click counts as permission to play sound
    } else {
      previewSound.set(false);
    }
  };
  const toggleSave = () =>
    user ? session.toggleSaved(movie.movie_id) : prompt(`Sign in to save ${movie.title}`);
  const rate = (value: number | null) =>
    user ? session.rate(movie.movie_id, value) : prompt(`Sign in to rate ${movie.title}`);

  const href = `/movies/${movie.movie_id}`;
  const circle =
    "flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-white/40 bg-black/30 transition-colors hover:border-white";

  return createPortal(
    <div
      ref={root}
      role="group"
      aria-label={movie.title}
      onMouseEnter={onPointerEnter}
      onMouseLeave={onPointerLeave}
      style={{ left: placement.left, top: placement.top, width: placement.width, transformOrigin: "0 0" }}
      className={`fixed z-[45] overflow-hidden rounded-lg bg-surface shadow-[0_18px_50px_-8px_rgba(0,0,0,0.9)] ${
        phase === "preload" ? "pointer-events-none opacity-0" : phase === "closing" ? "pointer-events-none" : ""
      }`}
    >
      <div className="relative">
        <Link href={href} tabIndex={-1} className="block">
          <Thumbnail movie={movie} className="rounded-none!" zoom={phase === "open"}>
            {phase !== "closing" && movie.video_key && (
              <ClipPreview
                videoKey={movie.video_key}
                title={movie.title}
                muted={muted}
                onShowingChange={setShowing}
                onSoundBlocked={() => setSoundBlocked(true)}
              />
            )}
          </Thumbnail>
        </Link>
        {showing && phase === "open" && (
          <button
            type="button"
            onClick={toggleSound}
            aria-label={muted ? `Turn on sound for ${movie.title} preview` : `Mute ${movie.title} preview`}
            title={muted ? "Sound on" : "Sound off"}
            className="absolute bottom-3 right-3 rounded-full border border-white/40 bg-black/50 p-1.5 hover:bg-black/80"
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
        )}
      </div>

      <div ref={panel} style={{ height: PANEL_H }} className="flex flex-col gap-2.5 px-4 pb-4 pt-3.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleSave}
            aria-label={isSaved ? `Remove ${movie.title} from saved` : `Save ${movie.title}`}
            aria-pressed={isSaved}
            title={isSaved ? "Saved" : "Save"}
            className={circle}
          >
            <Bookmark size={16} className={isSaved ? "fill-foreground" : ""} />
          </button>
          {!upcoming && <StarRating value={myRating} onChange={rate} size="md" label={movie.title} />}
          <Link
            href={href}
            aria-label={`More about ${movie.title}`}
            title="More info"
            className={`${circle} ml-auto`}
          >
            <ChevronDown size={18} />
          </Link>
        </div>

        <p className="flex items-center gap-1.5 truncate whitespace-nowrap text-sm text-muted">
          {upcoming ? (
            <span className="text-foreground">Releases {formatDate(movie.release_date)}</span>
          ) : (
            <Dotted
              items={[
                <span key="y" className="text-foreground">{movie.release_date.slice(0, 4)}</span>,
                movie.runtime_min ? formatRuntime(movie.runtime_min) : null,
                movie.imdb_rating !== null ? (
                  <span key="imdb">
                    <span className="font-semibold text-foreground">IMDb</span> {movie.imdb_rating.toFixed(1)}
                  </span>
                ) : null,
                movie.avg_rating !== null && movie.rating_count > 0 ? (
                  <span key="avg" className="inline-flex items-center gap-1" title="Community average">
                    <Star size={12} className="fill-star text-star" aria-hidden />
                    <span className="text-foreground">{movie.avg_rating.toFixed(1)}</span>({movie.rating_count})
                  </span>
                ) : null,
              ]}
            />
          )}
        </p>

        <p className="flex items-center gap-1.5 truncate whitespace-nowrap text-sm">
          <Dotted items={movie.genres} />
        </p>
      </div>
    </div>,
    document.body,
  );
}

// Items separated by small dots, skipping empty ones.
function Dotted({ items }: { items: React.ReactNode[] }) {
  return items
    .filter((item) => item !== null && item !== "")
    .map((item, i) => (
      <Fragment key={i}>
        {i > 0 && <span aria-hidden className="text-[0.6em] text-white/35">•</span>}
        {item}
      </Fragment>
    ));
}
