"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef } from "react";
import type { Movie } from "@/lib/types";
import { MovieCard } from "./MovieCard";

// One sideways-scrolling row of movies. Arrows appear on hover (desktop); touch screens swipe.
export function MovieRow({ title, href, movies }: { title: string; href?: string; movies: Movie[] }) {
  const track = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) =>
    track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <section className="group/row mt-10">
      <div className="relative z-10 mb-3 flex items-baseline justify-between">
        <h2 className="text-lg font-semibold sm:text-xl">{title}</h2>
        {href && (
          <Link href={href} className="text-sm text-muted hover:text-foreground">
            See all
          </Link>
        )}
      </div>

      <div className="relative">
        {/* A little room above and below so focus outlines aren't cut off.
            data-hover-bounds: hover cards at the edges grow inward (see HoverCard). */}
        <div
          ref={track}
          data-hover-bounds
          className="no-scrollbar -my-1 flex snap-x gap-4 overflow-x-auto py-1"
        >
          {movies.map((m) => (
            <div key={m.movie_id} className="w-[240px] shrink-0 snap-start sm:w-[260px] lg:w-[290px]">
              <MovieCard movie={m} />
            </div>
          ))}
        </div>

        {/* Vertically centered on the images (the card text sits below them) */}
        <button
          aria-label={`Scroll ${title} left`}
          title="Scroll left"
          onClick={() => scroll(-1)}
          className="absolute -left-3 top-[42%] z-40 hidden -translate-y-1/2 rounded-full bg-black/70 p-2 opacity-0 transition hover:bg-black/90 group-hover/row:opacity-100 md:block"
        >
          <ChevronLeft size={20} />
        </button>
        <button
          aria-label={`Scroll ${title} right`}
          title="Scroll right"
          onClick={() => scroll(1)}
          className="absolute -right-3 top-[42%] z-40 hidden -translate-y-1/2 rounded-full bg-black/70 p-2 opacity-0 transition hover:bg-black/90 group-hover/row:opacity-100 md:block"
        >
          <ChevronRight size={20} />
        </button>
      </div>
    </section>
  );
}
