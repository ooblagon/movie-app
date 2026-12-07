"use client";

import Link from "next/link";
import { Star, Trash2 } from "lucide-react";
import { Poster } from "@/components/Poster";
import { SignInGate } from "@/components/SignInGate";
import { StarRating } from "@/components/StarRating";
import { MOVIES } from "@/lib/mock-data";
import { session, useSession } from "@/lib/session";

export default function RatingsPage() {
  return (
    <SignInGate
      icon={Star}
      title="Sign in to see your ratings"
      reason="Rate movies you've seen and your recommendations get better."
      next="/ratings"
    >
      <RatingsList />
    </SignInGate>
  );
}

function RatingsList() {
  const { ratings } = useSession();
  // TODO: replace with GET /api/users/:id/ratings
  const rows = Object.entries(ratings)
    .flatMap(([id, rating]) => {
      const movie = MOVIES.find((m) => m.movie_id === Number(id));
      return movie ? [{ movie, rating }] : [];
    })
    .reverse();

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="mb-6 text-2xl font-semibold">
        Your ratings <span className="text-muted">· {rows.length}</span>
      </h1>
      {rows.length ? (
        <ul className="divide-y divide-white/5 rounded-xl border border-white/5">
          {rows.map(({ movie, rating }) => (
            <li key={movie.movie_id} className="flex items-center gap-4 px-4 py-3">
              <Link href={`/movies/${movie.movie_id}`} className="w-10 shrink-0">
                <Poster movie={movie} sizes="40px" className="rounded [&_span]:hidden [&_svg]:hidden" />
              </Link>
              <Link href={`/movies/${movie.movie_id}`} className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {movie.title}{" "}
                  <span className="font-normal text-muted">{movie.release_date.slice(0, 4)}</span>
                </p>
              </Link>
              <StarRating
                value={rating}
                onChange={(v) => session.rate(movie.movie_id, v)}
                size="md"
                label={movie.title}
              />
              <button
                aria-label={`Remove your rating for ${movie.title}`}
                title="Remove rating"
                onClick={() => session.rate(movie.movie_id, null)}
                className="rounded-md p-1.5 text-muted hover:bg-white/10 hover:text-foreground"
              >
                <Trash2 size={17} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-center py-20 text-center">
          <Star size={28} className="text-muted" />
          <p className="mt-3">Rate movies to get better picks</p>
          <Link href="/" className="mt-5 rounded-md border border-white/15 px-4 py-2 text-sm hover:bg-white/5">
            Browse movies
          </Link>
        </div>
      )}
    </div>
  );
}
