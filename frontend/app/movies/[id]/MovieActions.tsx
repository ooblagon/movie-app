"use client";

import { Bookmark, Pencil } from "lucide-react";
import { useState } from "react";
import { useSignInPrompt } from "@/components/SignInPrompt";
import { StarRating } from "@/components/StarRating";
import { session, useSession } from "@/lib/session";

type Props = { movieId: number; title: string; upcoming: boolean };

// Save, your rating, and your review. Upcoming movies can be saved but not rated.
export function MovieActions({ movieId, title, upcoming }: Props) {
  const { ready, user, saved, ratings, reviews } = useSession();
  const prompt = useSignInPrompt();
  const isSaved = saved.includes(movieId);
  const myRating = ratings[movieId] ?? null;

  const toggleSave = () =>
    user ? session.toggleSaved(movieId) : prompt(`Sign in to save ${title}`);
  const rate = (value: number | null) =>
    user ? session.rate(movieId, value) : prompt(`Sign in to rate ${title}`);

  // Avoid flashing the guest state before the session is read.
  if (!ready) return <div className="mt-8 h-24" />;

  return (
    <div className="mt-8 space-y-6">
      <button
        type="button"
        onClick={toggleSave}
        aria-pressed={isSaved}
        className={`flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium ${
          isSaved
            ? "border border-white/15 hover:bg-white/5"
            : "bg-foreground text-background hover:bg-white/85"
        }`}
      >
        <Bookmark size={16} className={isSaved ? "fill-foreground" : ""} />
        {isSaved ? "Saved" : "Save"}
      </button>

      {!upcoming && (
        <div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted">Your rating</span>
            <StarRating value={myRating} onChange={rate} size="md" label={title} />
            {myRating && (
              <button
                type="button"
                onClick={() => rate(null)}
                className="text-sm text-muted underline-offset-4 hover:text-foreground hover:underline"
              >
                Remove
              </button>
            )}
          </div>
          {/* A review is part of a rating (same DB row), so it only appears once you've rated. */}
          {myRating && (
            <Review key={movieId} movieId={movieId} text={reviews[movieId] ?? null} />
          )}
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
