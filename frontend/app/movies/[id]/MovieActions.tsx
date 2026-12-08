"use client";

import { Bookmark, Check, Pencil, X } from "lucide-react";
import { useState } from "react";
import { StarRating } from "@/components/StarRating";
import { session } from "@/lib/session";
import type { Movie } from "@/lib/types";
import { useMovieActions } from "@/lib/use-movie-actions";

// Watchlist and Watched buttons; once watched, your rating and review. Upcoming movies can go on the
// watchlist but can't be watched or rated yet.
export function MovieActions({ movie }: { movie: Movie }) {
  const actions = useMovieActions(movie);
  const { ready, released, onList, watched, rating, review, armed } = actions;

  // Hold the space until the session is read (AuthGate normally waits for it already).
  if (!ready) return <div className="mt-8 h-24" />;

  const button = "flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors";
  const primary = "bg-foreground text-background hover:bg-white/85";
  const secondary = "border border-white/15 hover:bg-white/5";

  return (
    <div className="mt-8 space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={actions.toggleWatchlist}
          aria-pressed={onList}
          className={`${button} ${onList || watched ? secondary : primary}`}
        >
          <Bookmark size={16} className={onList ? "fill-foreground" : ""} />
          {onList ? "On your watchlist" : "Watchlist"}
        </button>
        {released && (
          <button
            type="button"
            onClick={actions.toggleWatched}
            aria-pressed={watched}
            className={`${button} ${armed ? "border border-red-400/70 bg-red-500/15 text-red-200" : secondary}`}
          >
            {armed ? (
              <X size={16} />
            ) : (
              <Check size={16} strokeWidth={watched ? 3 : 2} className={watched ? "text-emerald-400" : ""} />
            )}
            {armed ? "Click again to remove your rating" : watched ? "Watched" : "Mark as watched"}
          </button>
        )}
      </div>

      {released && watched && (
        <div className="motion-safe:animate-pop-in">
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted">{rating ? "Your rating" : "How was it?"}</span>
            <StarRating value={rating} onChange={actions.rate} size="md" label={movie.title} />
            {rating && (
              <button
                type="button"
                onClick={() => actions.rate(null)}
                className="text-sm text-muted underline-offset-4 hover:text-foreground hover:underline"
              >
                Remove
              </button>
            )}
          </div>
          {/* A review is part of a rating (same DB row), so it only appears once you've rated. */}
          {rating && <Review key={movie.movie_id} movieId={movie.movie_id} text={review} />}
        </div>
      )}
    </div>
  );
}

function Review({ movieId, text }: { movieId: number; text: string | null }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text ?? "");

  if (editing) {
    return (
      <form
        className="mt-4 max-w-xl"
        onSubmit={(e) => {
          e.preventDefault();
          session.review(movieId, draft.trim() || null);
          setEditing(false);
        }}
      >
        <textarea
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={500}
          rows={3}
          aria-label="Your review"
          placeholder="What did you think?"
          className="w-full resize-none rounded-md border border-white/10 bg-surface px-3 py-2 text-sm outline-none focus:border-white/40"
        />
        <div className="mt-2 flex items-center gap-4">
          <button className="rounded-md bg-foreground px-4 py-1.5 text-sm font-medium text-background hover:bg-white/85">
            Post
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft(text ?? "");
              setEditing(false);
            }}
            className="text-sm text-muted hover:text-foreground"
          >
            Cancel
          </button>
          <span className="ml-auto text-xs text-muted">{draft.length}/500</span>
        </div>
      </form>
    );
  }

  if (!text) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="mt-3 text-sm text-sky-300 underline-offset-4 hover:underline"
      >
        Add a review
      </button>
    );
  }

  return (
    <div className="mt-4 flex max-w-xl items-start gap-3 rounded-md bg-surface px-4 py-3">
      <p className="flex-1 text-sm leading-relaxed">{text}</p>
      <button
        type="button"
        aria-label="Edit review"
        title="Edit review"
        onClick={() => {
          setDraft(text);
          setEditing(true);
        }}
        className="rounded-md p-1 text-muted hover:bg-white/10 hover:text-foreground"
      >
        <Pencil size={15} />
      </button>
    </div>
  );
}
