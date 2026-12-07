"use client";

import Link from "next/link";
import { Bookmark, ChevronLeft, ChevronRight, Film, Star, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { session, useSession } from "@/lib/session";
import { formatRuntime } from "@/lib/format";
import { useHoverCardOpen } from "@/lib/preview-sound";
import { tmdbImage } from "@/lib/images";
import type { Movie } from "@/lib/types";
import { ClipPreview, useLingering } from "./ClipPreview";
import { HOVER_CLIP_EVENT } from "./HoverCard";
import { useSignInPrompt } from "./SignInPrompt";

type Props = {
  movies: Movie[];
  label: string; // small line above each title, e.g. "Top pick for you"
  pitch?: boolean; // guests: first slide is the "Get started" pitch
};

// Big, Netflix-style billboard. Phones: tall card for the poster. Tablets and up: wide, about
// 2.2:1 (43vw), but never taller than 80% of the screen so the first row still peeks in below.
export const SLIDE_HEIGHT = "h-[min(75vh,140vw)] min-h-[440px] md:h-[min(80vh,43vw)] md:min-h-[460px]";

// Large, swipeable banner at the top of Home. Moves only when the user scrolls,
// swipes, or clicks an arrow or dot (no auto-advance).
export function FeaturedCarousel({ movies, label, pitch = false }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const count = movies.length + (pitch ? 1 : 0);

  const slides = () => Array.from(track.current?.children ?? []) as HTMLElement[];

  const goTo = (i: number) => {
    const index = (i + count) % count; // wrap around at both ends
    setActive(index); // update the dots now; onScroll keeps them right during swipes
    track.current?.scrollTo({ left: slides()[index].offsetLeft, behavior: "smooth" });
  };

  const onScroll = () => {
    const left = track.current?.scrollLeft ?? 0;
    const nearest = slides().reduce(
      (best, el, i) =>
        Math.abs(el.offsetLeft - left) < Math.abs(slides()[best].offsetLeft - left) ? i : best,
      0,
    );
    setActive(nearest);
  };

  return (
    <section aria-roledescription="carousel" aria-label="Featured movies" className="group/carousel relative mt-4 sm:mt-6">
      <div
        ref={track}
        onScroll={onScroll}
        className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth"
      >
        {pitch && <PitchSlide index={0} count={count} />}
        {movies.map((m, i) => (
          <MovieSlide
            key={m.movie_id}
            movie={m}
            label={label}
            index={i + (pitch ? 1 : 0)}
            count={count}
            active={i + (pitch ? 1 : 0) === active}
          />
        ))}
      </div>

      {/* Arrows: desktop only, shown on hover. Touch screens swipe. */}
      <button
        aria-label="Previous"
        title="Previous"
        onClick={() => goTo(active - 1)}
        className="absolute left-3 top-1/2 hidden -translate-y-1/2 rounded-full bg-black/50 p-2 opacity-0 transition hover:bg-black/75 group-hover/carousel:opacity-100 md:block"
      >
        <ChevronLeft size={22} />
      </button>
      <button
        aria-label="Next"
        title="Next"
        onClick={() => goTo(active + 1)}
        className="absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-full bg-black/50 p-2 opacity-0 transition hover:bg-black/75 group-hover/carousel:opacity-100 md:block"
      >
        <ChevronRight size={22} />
      </button>

      <div className="absolute bottom-5 right-6 flex gap-1.5 lg:bottom-8 lg:right-10">
        {Array.from({ length: count }, (_, i) => (
          <button
            key={i}
            aria-label={`Go to slide ${i + 1}`}
            aria-current={i === active}
            onClick={() => goTo(i)}
            className={`h-1.5 rounded-full transition-all ${i === active ? "w-6 bg-foreground" : "w-1.5 bg-white/40 hover:bg-white/70"}`}
          />
        ))}
      </div>
    </section>
  );
}

function Slide({ ref, index, count, children, background }: {
  ref?: React.Ref<HTMLDivElement>;
  index: number;
  count: number;
  children: React.ReactNode;
  background: React.ReactNode;
}) {
  return (
    <div
      ref={ref}
      role="group"
      aria-roledescription="slide"
      aria-label={`${index + 1} of ${count}`}
      className={`relative w-full shrink-0 snap-start overflow-hidden rounded-2xl ${SLIDE_HEIGHT}`}
    >
      {background}
      <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/50 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent md:from-black/70 md:via-transparent" />
      <div className="relative flex h-full flex-col justify-end p-6 pb-12 sm:p-10 sm:pb-14 lg:p-14 lg:pb-16">{children}</div>
    </div>
  );
}

function PitchSlide({ index, count }: { index: number; count: number }) {
  return (
    <Slide
      index={index}
      count={count}
      background={
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,hsl(260_45%_28%),transparent_60%),radial-gradient(ellipse_at_bottom_right,hsl(200_50%_22%),transparent_55%)] bg-surface" />
      }
    >
      <h1 className="max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:text-6xl lg:text-7xl">
        Stop wasting nights on bad movies
      </h1>
      <p className="mt-4 max-w-md text-lg text-foreground/80 lg:text-xl">
        Tell us what you like. We&apos;ll pick what to watch.
      </p>
      <div className="mt-8">
        <Link
          href="/signup"
          className="inline-block rounded-md bg-foreground px-7 py-3 text-lg font-semibold text-background hover:bg-white/85"
        >
          Get started
        </Link>
      </div>
    </Slide>
  );
}

function MovieSlide({ movie, label, index, count, active }: {
  movie: Movie;
  label: string;
  index: number;
  count: number;
  active: boolean; // the slide currently shown
}) {
  const { user, saved } = useSession();
  const prompt = useSignInPrompt();
  const isSaved = saved.includes(movie.movie_id);
  const meta = [movie.release_date.slice(0, 4), movie.genres.join(", "), movie.runtime_min && formatRuntime(movie.runtime_min)].filter(Boolean);

  // Netflix-style billboard clip: plays (behind the text) while this slide is the one showing.
  const slide = useRef<HTMLDivElement>(null);
  const play = useBannerClip(slide, active, movie.video_key !== null);
  const cardOpen = useHoverCardOpen(); // a hover card's clip has the screen: this one pauses
  const mounted = useLingering(play, 400); // stays a moment after, to fade picture and sound out
  const [showing, setShowing] = useState(false); // the clip is on screen (not just loading)
  const [muted, setMuted] = useState(true); // the banner starts silent; its button turns sound on
  // While the clip plays, the text gets out of its way: the title shrinks and the rest folds away.
  const quiet = play && showing;

  // Only one clip talks at a time: a hover card's clip mutes the banner.
  useEffect(() => {
    const mute = () => setMuted(true);
    window.addEventListener(HOVER_CLIP_EVENT, mute);
    return () => window.removeEventListener(HOVER_CLIP_EVENT, mute);
  }, []);

  return (
    <Slide
      ref={slide}
      index={index}
      count={count}
      background={
        <>
          <Backdrop movie={movie} />
          {mounted && movie.video_key && (
            <ClipPreview
              videoKey={movie.video_key}
              title={movie.title}
              muted={muted}
              active={play && !cardOpen}
              oversize={1.15}
              onShowingChange={setShowing}
              onSoundBlocked={() => setMuted(true)}
            />
          )}
        </>
      }
    >
      {play && showing && (
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? `Turn on sound for ${movie.title} clip` : `Mute ${movie.title} clip`}
          title={muted ? "Sound on" : "Sound off"}
          className="absolute bottom-14 right-6 rounded-full border border-white/50 bg-black/40 p-2.5 transition-colors hover:border-white hover:bg-black/60 lg:bottom-20 lg:right-10"
        >
          {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
        </button>
      )}
      <Fold hidden={quiet}>
        <p className="text-sm font-medium uppercase tracking-wider text-foreground/70">{label}</p>
      </Fold>
      <div
        style={{ transition: `scale 700ms ${EASE_OUT}` }}
        className={`origin-bottom-left ${quiet ? "scale-[0.72]" : ""}`}
      >
        <BannerTitle movie={movie} />
      </div>
      <Fold hidden={quiet}>
        <p className="mt-3 text-sm text-foreground/80 sm:text-base lg:mt-4 lg:text-lg">{meta.join(" · ")}</p>

        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          {movie.imdb_rating !== null && (
            <span className="rounded-md bg-black/50 px-2.5 py-1 font-medium" title="IMDb rating, out of 10">
              IMDb {movie.imdb_rating.toFixed(1)}
            </span>
          )}
          {movie.avg_rating !== null && movie.rating_count > 0 && (
            <span className="flex items-center gap-1 rounded-md bg-black/50 px-2.5 py-1" title="Average rating from MovieRec users, out of 5">
              <Star size={14} className="fill-star text-star" aria-hidden />
              <span className="font-medium">{movie.avg_rating.toFixed(1)}</span>
              <span className="text-foreground/60">({movie.rating_count})</span>
            </span>
          )}
        </div>

        {movie.overview && <p className="mt-4 line-clamp-2 max-w-xl text-foreground/85 sm:text-lg lg:line-clamp-3 lg:max-w-2xl lg:text-xl lg:leading-relaxed">{movie.overview}</p>}
      </Fold>

      <div className="mt-6 flex items-center gap-3 lg:mt-8">
        <Link
          href={`/movies/${movie.movie_id}`}
          className="rounded-md bg-foreground px-6 py-2.5 font-semibold text-background hover:bg-white/85 lg:px-8 lg:py-3 lg:text-lg"
        >
          More info
        </Link>
        <button
          type="button"
          onClick={() => (user ? session.toggleSaved(movie.movie_id) : prompt(`Sign in to save ${movie.title}`))}
          aria-label={isSaved ? `Remove ${movie.title} from saved` : `Save ${movie.title}`}
          aria-pressed={isSaved}
          title={isSaved ? "Saved" : "Save"}
          className="rounded-md bg-white/15 p-2.5 hover:bg-white/25 lg:p-3"
        >
          <Bookmark size={20} className={isSaved ? "fill-foreground" : ""} />
        </button>
      </div>
    </Slide>
  );
}

// Whether the banner clip should run: the slide is the one showing and at least half of it is on
// screen (so scrolling down to the rows stops it), it has a clip, the screen is wide enough for
// the 16:9 backdrop (phones show the poster), and the user hasn't asked for less motion.
// Waits a moment once the slide comes into view, so swiping past slides doesn't load their clips.
const BANNER_CLIP_DELAY_MS = 600;

function useBannerClip(slide: React.RefObject<HTMLElement | null>, active: boolean, hasVideo: boolean): boolean {
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = slide.current;
    if (!el || !hasVideo) return;
    const wide = window.matchMedia("(min-width: 768px)");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);
        if (entry.intersectionRatio >= 0.5 && wide.matches && !calm.matches) {
          timer = setTimeout(() => setInView(true), BANNER_CLIP_DELAY_MS);
        } else {
          setInView(false);
        }
      },
      { threshold: [0, 0.5, 1] },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [slide, hasVideo]);

  return active && inView;
}

// Quick on the way out, gentle at the end (easeOutQuint).
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";

// Text that gets out of the clip's way: it fades and drops a little at once, while the space it
// took closes up behind it (so the title glides down instead of jumping). Comes back the same way.
function Fold({ hidden, children }: { hidden: boolean; children: React.ReactNode }) {
  return (
    <div
      style={{
        transition: hidden
          ? `grid-template-rows 650ms ${EASE_OUT}, opacity 220ms ease-out, translate 300ms ease-out`
          : `grid-template-rows 550ms ${EASE_OUT}, opacity 400ms ease-out 150ms, translate 500ms ${EASE_OUT} 150ms`,
      }}
      className={`grid ${hidden ? "grid-rows-[0fr] translate-y-2 opacity-0" : "grid-rows-[1fr]"}`}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

// The movie's official title art (TMDb logo) when there is one, like Netflix's banner.
// Falls back to plain text when there's no logo or it fails to load.
function BannerTitle({ movie }: { movie: Movie }) {
  const [failed, setFailed] = useState(false);
  const logo = tmdbImage(movie.logo_path, "w500");

  if (logo && !failed) {
    return (
      <h2 className="mt-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- TMDb already serves resized images */}
        <img
          src={logo}
          alt={movie.title}
          onError={() => setFailed(true)}
          // Logos come in any shape (very wide to nearly square), so cap both sides.
          className="h-auto max-h-[110px] w-auto max-w-[85%] object-contain object-left drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)] sm:max-h-[150px] sm:max-w-[480px] lg:max-h-[min(200px,14vw)] lg:max-w-[min(620px,36vw)]"
        />
      </h2>
    );
  }

  return (
    <h2 className="mt-2 max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:text-6xl lg:text-7xl">
      {movie.title}
    </h2>
  );
}

// Banner image. TMDb backdrops are 16:9, which suits wide screens. On phones the banner is
// taller than it is wide, so a backdrop would lose about two-thirds of its width; the 2:3
// poster fits there instead. Big monitors get the full-size backdrop so it stays sharp.
function Backdrop({ movie }: { movie: Movie }) {
  const wide = tmdbImage(movie.backdrop_path, "w1280");
  const huge = tmdbImage(movie.backdrop_path, "original");
  const tall = tmdbImage(movie.poster_path, "w780");
  const fill = "absolute inset-0 h-full w-full object-cover";

  /* eslint-disable @next/next/no-img-element -- TMDb already serves resized images */
  if (wide && tall) {
    return (
      <picture>
        <source media="(min-width: 1400px)" srcSet={huge!} />
        <source media="(min-width: 768px)" srcSet={wide} />
        <img src={tall} alt="" className={`${fill} object-top md:object-[50%_25%]`} />
      </picture>
    );
  }
  if (wide) return <img src={wide} alt="" className={`${fill} object-[50%_25%]`} />;
  if (tall) {
    // Poster only: use it on phones, but not stretched across a wide banner.
    return (
      <>
        <img src={tall} alt="" className={`${fill} object-top md:hidden`} />
        <div className="hidden md:block">
          <BackdropPlaceholder movie={movie} />
        </div>
      </>
    );
  }
  /* eslint-enable @next/next/no-img-element */
  return <BackdropPlaceholder movie={movie} />;
}

function BackdropPlaceholder({ movie }: { movie: Movie }) {
  const hue = (movie.movie_id * 47) % 360;
  return (
    <div
      className="absolute inset-0 flex items-center justify-end pr-[8%]"
      style={{ background: `linear-gradient(120deg, hsl(${hue} 30% 10%), hsl(${hue} 40% 30%))` }}
    >
      <Film className="h-1/2 w-auto text-white/10" strokeWidth={1} aria-hidden />
    </div>
  );
}
