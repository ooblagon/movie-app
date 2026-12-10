import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Star } from "lucide-react";
import { MovieRow } from "@/components/MovieRow";
import { Poster } from "@/components/Poster";
import { ServiceBadges } from "@/components/ServiceBadges";
import { getMovie, getSimilar } from "@/lib/api";
import { formatDate, formatRuntime, releaseYear } from "@/lib/format";
import { MovieActions } from "./MovieActions";

// The movie ID is read inside <Suspense> so Next.js can prefetch one shared page shell
// for every movie link; the details stream in right after the click.
export default function MoviePage({ params }: PageProps<"/movies/[id]">) {
  return (
    <Suspense fallback={<MovieSkeleton />}>
      <MovieDetails params={params} />
    </Suspense>
  );
}

async function MovieDetails({ params }: Pick<PageProps<"/movies/[id]">, "params">) {
  const { id } = await params;
  const movie = await getMovie(Number(id));
  if (!movie) notFound();

  const similar = await getSimilar(movie.movie_id);
  const upcoming = !movie.is_released;
  const meta = [
    movie.runtime_min && formatRuntime(movie.runtime_min),
    movie.genres.join(", "),
    movie.countries.join(", "),
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6">
      <div className="grid gap-8 md:grid-cols-[260px_1fr] md:gap-10">
        <Poster movie={movie} sizes="260px" priority className="mx-auto max-w-[260px]" />

        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {movie.title}{" "}
            <span className="font-normal text-muted">{releaseYear(movie.release_date)}</span>
          </h1>
          <p className="mt-2 text-sm text-muted">{meta.join(" · ")}</p>

          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            {upcoming ? (
              <span className="rounded-md bg-surface-2 px-2.5 py-1">
                Releases {formatDate(movie.release_date)}
              </span>
            ) : (
              <>
                {movie.imdb_rating !== null && (
                  <span className="rounded-md bg-surface-2 px-2.5 py-1 font-medium" title="IMDb rating, out of 10">
                    IMDb {movie.imdb_rating.toFixed(1)}
                  </span>
                )}
                {movie.avg_rating !== null && movie.rating_count > 0 && (
                  <span
                    className="flex items-center gap-1 rounded-md bg-surface-2 px-2.5 py-1"
                    title="Average rating from MovieRec users, out of 5"
                  >
                    <Star size={14} className="fill-star text-star" aria-hidden />
                    <span className="font-medium">{movie.avg_rating.toFixed(1)}</span>
                    <span className="text-muted">({movie.rating_count})</span>
                  </span>
                )}
              </>
            )}
          </div>

          {!upcoming && (
            <section aria-labelledby="streaming" className="mt-5">
              <h2 id="streaming" className="text-sm text-muted">
                Streaming on
              </h2>
              {movie.providers.length ? (
                <ServiceBadges movie={movie} size="md" names className="mt-2" />
              ) : (
                <p className="mt-1 text-sm">Not on a US streaming service we track</p>
              )}
              <p className="mt-2 text-xs text-muted">Streaming data by JustWatch</p>
            </section>
          )}

          {movie.overview && <p className="mt-5 max-w-2xl leading-relaxed text-foreground/85">{movie.overview}</p>}

          <MovieActions movie={movie} />
        </div>
      </div>

      {similar.length > 0 && <MovieRow title="More like this" movies={similar} />}
    </div>
  );
}

function MovieSkeleton() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse px-4 pt-8 sm:px-6" aria-hidden>
      <div className="grid gap-8 md:grid-cols-[260px_1fr] md:gap-10">
        <div className="mx-auto aspect-[2/3] w-full max-w-[260px] rounded-lg bg-surface" />
        <div className="space-y-4">
          <div className="h-9 w-2/3 rounded bg-surface" />
          <div className="h-4 w-1/3 rounded bg-surface" />
          <div className="h-7 w-40 rounded bg-surface" />
          <div className="h-4 w-full max-w-2xl rounded bg-surface" />
        </div>
      </div>
    </div>
  );
}
