"use client";

import Link from "next/link";
import { Bookmark } from "lucide-react";
import { MovieGrid } from "@/components/MovieGrid";
import { SignInGate } from "@/components/SignInGate";
import { MOVIES } from "@/lib/mock-data";
import { useSession } from "@/lib/session";

export default function SavedPage() {
  return (
    <SignInGate
      icon={Bookmark}
      title="Sign in to see your saved movies"
      reason="Save movies you want to watch and come back to them anytime."
      next="/saved"
    >
      <SavedList />
    </SignInGate>
  );
}

function SavedList() {
  const { saved } = useSession();
  // TODO: replace with GET /api/users/:id/saved
  const movies = saved
    .map((id) => MOVIES.find((m) => m.movie_id === id))
    .filter((m) => m !== undefined)
    .reverse();

  return (
    <div className="page-x py-8">
      <h1 className="mb-6 text-2xl font-semibold">
        Saved <span className="text-muted">· {movies.length}</span>
      </h1>
      {movies.length ? (
        <MovieGrid movies={movies} />
      ) : (
        <div className="flex flex-col items-center py-20 text-center">
          <Bookmark size={28} className="text-muted" />
          <p className="mt-3">Save movies to watch later</p>
          <Link href="/" className="mt-5 rounded-md border border-white/15 px-4 py-2 text-sm hover:bg-white/5">
            Browse movies
          </Link>
        </div>
      )}
    </div>
  );
}
