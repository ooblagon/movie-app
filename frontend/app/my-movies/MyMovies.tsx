"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Bookmark, Check, Trash2, X } from "lucide-react";
import { MovieGrid } from "@/components/MovieGrid";
import { Poster } from "@/components/Poster";
import { StarRating } from "@/components/StarRating";
import { useEffect, useState } from "react";
import { getWatched, getWatchlist } from "@/lib/api";
import { releaseYear } from "@/lib/format";
import { useSession } from "@/lib/session";
import type { Movie } from "@/lib/types";
import { useMovieActions } from "@/lib/use-movie-actions";

type Tab = "watchlist" | "watched";

// My movies: what you want to watch, and what you've watched (with your stars).
// Replaces the old Saved and Ratings pages (they redirect here).
// GET /api/users/:id/saved (the watchlist) and GET /api/users/:id/watched.
export function MyMovies() {
  const tab: Tab = useSearchParams().get("tab") === "watched" ? "watched" : "watchlist";
  return <Lists tab={tab} />;
}

// The movies on both lists, fetched again after every change. Which ids are on which list comes from the
// session, so a removal shows at once; a movie just added shows once its details arrive.
function useListMovies(userId: number | undefined, version: number) {
  const [movies, setMovies] = useState<Map<number, Movie>>(new Map());
  useEffect(() => {
    if (!userId) return;
    let live = true;
    Promise.all([getWatchlist(userId), getWatched(userId)]).then(
      ([a, b]) => live && setMovies(new Map([...a, ...b].map((m) => [m.movie_id, m]))),
      () => {}, // keep the last lists; the session shows the error state of each action
    );
    return () => {
      live = false;
    };
  }, [userId, version]);
  return movies;
}

function Lists({ tab }: { tab: Tab }) {
  const { user, version, watchlist, watched } = useSession();
  const movies = useListMovies(user?.user_id, version);
  const byIds = (ids: number[]) => ids.flatMap((id) => movies.get(id) ?? []).reverse(); // newest first
  const lists = { watchlist: byIds(watchlist), watched: byIds(watched) };

  return (
    <div className="page-x py-8">
      <h1 className="text-2xl font-semibold">My movies</h1>
      <nav aria-label="My movies" className="mt-5 inline-flex rounded-lg bg-surface p-1 text-sm">
        {(["watchlist", "watched"] as const).map((t) => (
          <Link
            key={t}
            href={t === "watched" ? "/my-movies?tab=watched" : "/my-movies"}
            aria-current={tab === t ? "page" : undefined}
            replace
            scroll={false}
            className={`rounded-md px-4 py-1.5 font-medium transition-colors ${
              tab === t ? "bg-surface-2 text-foreground shadow" : "text-muted hover:text-foreground"
            }`}
          >
            {t === "watchlist" ? "Watchlist" : "Watched"}{" "}
            <span className="font-normal text-muted">{lists[t].length}</span>
          </Link>
        ))}
      </nav>

      <div className="mt-6">
        {tab === "watchlist" ? (
          lists.watchlist.length ? (
            <MovieGrid movies={lists.watchlist} />
          ) : (
            <Empty icon={Bookmark} text="Add movies you want to watch" />
          )
        ) : lists.watched.length ? (
          <ul className="max-w-3xl divide-y divide-white/5 rounded-xl border border-white/5">
            {lists.watched.map((m) => (
              <WatchedRow key={m.movie_id} movie={m} />
            ))}
          </ul>
        ) : (
          <Empty icon={Check} text="Mark movies you've watched, then rate them" />
        )}
      </div>
    </div>
  );
}

function WatchedRow({ movie }: { movie: Movie }) {
  const actions = useMovieActions(movie);
  const { rating, armed } = actions;
  const loved = useSession().loved.includes(movie.movie_id); // picked during onboarding
  const href = `/movies/${movie.movie_id}`;

  return (
    <li className="flex items-center gap-4 px-4 py-3">
      <Link href={href} className="w-10 shrink-0">
        <Poster movie={movie} sizes="40px" className="rounded [&_span]:hidden [&_svg]:hidden" />
      </Link>
      <Link href={href} className="min-w-0 flex-1">
        <p className="truncate font-medium">
          {movie.title} <span className="font-normal text-muted">{releaseYear(movie.release_date)}</span>
        </p>
        {!rating && <p className="text-xs text-muted">{loved ? "Loved · not rated yet" : "Not rated yet"}</p>}
      </Link>
      <StarRating value={rating} onChange={actions.rate} size="md" label={movie.title} />
      <button
        aria-label={armed ? `Click again to remove ${movie.title} and your rating` : `Remove ${movie.title} from watched`}
        title={armed ? "Click again: removes your rating too" : "Remove from watched"}
        onClick={actions.toggleWatched}
        className={`rounded-md p-1.5 transition-colors ${
          armed ? "bg-red-500/80 text-white" : "text-muted hover:bg-white/10 hover:text-foreground"
        }`}
      >
        {armed ? <X size={17} /> : <Trash2 size={17} />}
      </button>
    </li>
  );
}

function Empty({ icon: Icon, text }: { icon: typeof Bookmark; text: string }) {
  return (
    <div className="flex flex-col items-center py-20 text-center">
      <Icon size={28} className="text-muted" />
      <p className="mt-3">{text}</p>
      <Link href="/" className="mt-5 rounded-md border border-white/15 px-4 py-2 text-sm hover:bg-white/5">
        Browse movies
      </Link>
    </div>
  );
}
