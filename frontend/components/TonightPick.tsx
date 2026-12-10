"use client";

import Link from "next/link";
import { Bookmark, Check, ChevronRight, ThumbsDown, ThumbsUp, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatRuntime, releaseYear } from "@/lib/format";
import { useHoverCardOpen } from "@/lib/preview-sound";
import { useSession } from "@/lib/session";
import { applyChoice, choiceOf, nextPicks, PICKS_PER_BATCH, type Choice, type Pick } from "@/lib/tonight";
import { track } from "@/lib/track";
import { ClipPreview, useLingering } from "./ClipPreview";
import { Backdrop, BannerTitle, Fold, SLIDE_HEIGHT, useBannerClip } from "./FeaturedCarousel";
import { HOVER_CLIP_EVENT } from "./HoverCard";
import { Poster } from "./Poster";
import { ServiceBadges } from "./ServiceBadges";
import { Thumbnail } from "./Thumbnail";

const TOAST_MS = 5000;

const STATUS: Record<Choice, { short: string; line: string; tone: string }> = {
  saved: { short: "Saved", line: "You saved this for tonight. Tap Saved again to take it off.", tone: "text-star" },
  skipped: { short: "Skipped", line: "You skipped this one. Changed your mind? Save it now.", tone: "text-muted" },
  up: { short: "Seen · liked it", line: "You've seen it and liked it. Change your answer below.", tone: "text-foreground/80" },
  down: { short: "Seen · not for me", line: "You've seen it and it wasn't for you. Change your answer below.", tone: "text-foreground/80" },
};

type Toast = { text: string; undo?: () => void };
type Run = { picks: Pick[]; shown: number[]; round: number };

// Signed-in home: one recommendation at a time, 5 per batch (FRONTEND_PLAN.md §6 Home).
// Every choice can be changed later: the dots, Next, "Back to pick N", the "Tonight so far" strip and the
// summary all go back to earlier picks, and every toast has Undo. There's deliberately no Previous button.
//
// A batch is fixed when it's made (saving a movie would otherwise drop it from a fresh engine run and
// reshuffle the picks under the user). The choices themselves are read back from the session.
export function TonightPick() {
  const s = useSession();
  const userId = s.user?.user_id ?? 0;
  return userId ? <Tonight key={userId} userId={userId} /> : null;
}

// Loads the first batch from the engine (GET .../recommendations), then hands it to the picker.
function Tonight({ userId }: { userId: number }) {
  const [first, setFirst] = useState<Pick[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    nextPicks(userId, new Set()).then(
      (picks) => live && setFirst(picks),
      () => live && setError(true),
    );
    return () => {
      live = false;
    };
  }, [userId]);
  if (error) return <LoadError />;
  if (!first) return <Loading />;
  return <Picker userId={userId} first={first} />;
}

function Picker({ userId, first }: { userId: number; first: Pick[] }) {
  const s = useSession();
  const [run, setRun] = useState<Run>({ picks: first, shown: first.map((p) => p.movie.movie_id), round: 1 });
  const [loadingMore, setLoadingMore] = useState(false);
  const [idx, setIdx] = useState(0); // the pick on screen; picks.length = the summary
  const [far, setFar] = useState(0); // the newest pick reached
  const [seenOpen, setSeenOpen] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // One queue per movie: a choice and its Undo go out in order, never at the same time, so the server ends
  // up where the screen is. A refused step shows the shared error toast (lib/session.ts) and undoes itself.
  const queues = useRef(new Map<number, Promise<boolean>>());
  const send = (id: number, from: Choice | null, to: Choice | null) => {
    const next = (queues.current.get(id) ?? Promise.resolve(true)).then(() => applyChoice(id, from, to));
    queues.current.set(id, next);
    return next;
  };

  const { picks } = run;
  const n = picks.length;
  const atEnd = idx >= n;
  const pick = atEnd ? null : picks[idx];
  const choice = pick ? choiceOf(s, pick.movie.movie_id) : null;
  const latest = Math.min(far, n);

  const showToast = (t: Toast) => {
    clearTimeout(timer.current);
    setToast(t);
    timer.current = setTimeout(() => setToast(null), TOAST_MS);
  };

  const go = (i: number, via: string) => {
    setIdx(i);
    setSeenOpen(false);
    track("tonight_jump", { from: idx, to: i, via });
  };

  // At the newest pick, a first choice moves on to the next one. On an earlier pick (or when changing a
  // choice) it stays put, so changing your mind never loses your place.
  const choose = (to: Choice | null) => {
    if (!pick) return;
    const id = pick.movie.movie_id;
    const title = pick.movie.title;
    const from = choice;
    if (from === to) return;
    const at = idx;
    const moveOn = idx === far && from === null && to !== null;
    void send(id, from, to).then((ok) => {
      if (!ok) setToast((t) => (t?.text === text ? null : t)); // the error toast says what happened instead
    });
    setSeenOpen(false);
    track("tonight_choice", { movie_id: id, choice: to ?? "cleared", changed: from !== null, index: at });
    if (moveOn) {
      setIdx(at + 1);
      setFar((f) => Math.max(f, at + 1));
      if (at + 1 === n) track("tonight_finished", { round: run.round, picks: n });
    }

    const text =
      to === null
        ? `Cleared your choice for ${title}`
        : from !== null
          ? `${title}: ${STATUS[to].short.toLowerCase()}`
          : {
              saved: `Saved ${title} to your watchlist`,
              skipped: `Got it. Not ${title} tonight.`,
              up: `Marked ${title} as seen and liked`,
              down: `Marked ${title} as seen, not for you`,
            }[to];
    showToast({
      text,
      undo: () => {
        void send(id, to, from);
        setIdx(at);
        // Undoing the choice that moved on also un-reaches the next pick (its card shrinks back to a dot),
        // so choosing again moves on as before.
        if (moveOn) setFar((f) => (f === at + 1 ? at : f));
        setSeenOpen(false);
        setToast(null);
        track("tonight_undo", { movie_id: id, index: at });
      },
    });
  };

  const showMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    let more: Pick[];
    try {
      more = await nextPicks(userId, new Set(run.shown));
    } catch {
      showToast({ text: "Couldn't get new picks. Try again in a moment." });
      return;
    } finally {
      setLoadingMore(false);
    }
    track("tonight_more", { round: run.round + 1, picks: more.length });
    if (!more.length) {
      showToast({ text: "That's every pick we have right now. Rate a few movies to get new ones." });
      return;
    }
    setRun({ picks: more, shown: [...run.shown, ...more.map((p) => p.movie.movie_id)], round: run.round + 1 });
    setIdx(0);
    setFar(0);
    setSeenOpen(false);
  };

  if (!n) return <NoPicks />;

  const savedTitles = picks.filter((p) => choiceOf(s, p.movie.movie_id) === "saved").map((p) => p.movie.title);

  return (
    <div className="page-x pb-24 pt-2 sm:pt-3">
      {/* Top: where you are. Dots jump to any pick already reached; Next only goes as far as you've been. */}
      <div className="flex min-h-11 items-center gap-3">
        <div className="flex flex-1 items-center justify-center">
          {picks.map((p, i) => {
            const c = choiceOf(s, p.movie.movie_id);
            const label = `Pick ${i + 1}: ${p.movie.title}${c ? ` (${STATUS[c].short})` : ""}`;
            if (i > far)
              return (
                <span key={p.movie.movie_id} aria-hidden className="flex size-8 items-center justify-center">
                  <span className="size-2.5 rounded-full border border-white/25" />
                </span>
              );
            return (
              <button
                key={p.movie.movie_id}
                type="button"
                onClick={() => go(i, "dot")}
                aria-label={label}
                aria-current={i === idx ? "step" : undefined}
                title={label}
                className="flex size-8 items-center justify-center"
              >
                <span
                  className={`h-2.5 rounded-full transition-[width,background-color] duration-200 motion-reduce:transition-none ${
                    i === idx ? "w-6" : "w-2.5"
                  } ${c === "saved" ? "bg-star" : i === idx ? "bg-foreground" : c ? "bg-white/30" : "bg-muted"}`}
                />
              </button>
            );
          })}
          <span className="ml-2.5 text-[13px] text-muted">{atEnd ? `All ${n} seen` : `${idx + 1} of ${n}`}</span>
        </div>
        {idx < far && (
          <button
            type="button"
            onClick={() => go(idx + 1, "next")}
            className="flex min-h-11 items-center gap-1 rounded-lg border border-white/10 bg-surface pl-3.5 pr-2 text-sm hover:bg-surface-2"
          >
            Next
            <ChevronRight size={18} aria-hidden />
          </button>
        )}
      </div>

      {pick && (
        <PickBillboard
          key={pick.movie.movie_id}
          pick={pick}
          label={idx === 0 && run.round === 1 ? "Tonight's pick" : `Pick ${idx + 1}`}
        >
          {choice && (
            <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2 max-w-xl rounded-lg bg-black/55 px-4 py-3 text-sm backdrop-blur-sm">
              <span className="min-w-[16rem] flex-1">{STATUS[choice].line}</span>
              {idx < far && (
                <button type="button" onClick={() => go(latest, "latest")} className="underline underline-offset-4 hover:text-white">
                  {latest >= n ? "Back to the summary" : `Back to pick ${latest + 1}`}
                </button>
              )}
            </div>
          )}

          {seenOpen ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold">How was it?</span>
              {(["up", "down"] as const).map((c) => {
                const Icon = c === "up" ? ThumbsUp : ThumbsDown;
                const on = choice === c;
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={on}
                    onClick={() => choose(c)}
                    className={`flex min-h-12 items-center gap-2 rounded-lg border px-[18px] ${
                      on ? "border-foreground bg-foreground text-background" : "border-white/20 bg-white/15 backdrop-blur-sm hover:bg-white/25"
                    }`}
                  >
                    <Icon size={18} aria-hidden />
                    {c === "up" ? "Liked it" : "Not for me"}
                  </button>
                );
              })}
              {(choice === "up" || choice === "down") && (
                <button type="button" onClick={() => choose(null)} className="min-h-11 px-2 text-sm text-foreground/80 underline underline-offset-4 hover:text-white">
                  Haven&apos;t seen it after all
                </button>
              )}
              <button type="button" onClick={() => setSeenOpen(false)} className="min-h-11 px-2 text-sm text-muted hover:text-foreground">
                Back
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                aria-pressed={choice === "saved"}
                onClick={() => choose(choice === "saved" ? null : "saved")}
                className={`flex min-h-12 items-center gap-2 rounded-lg border px-[22px] font-semibold ${
                  choice === "saved"
                    ? "border-star bg-star text-background"
                    : choice
                      ? "border-white/20 bg-white/15 backdrop-blur-sm hover:bg-white/25"
                      : "border-foreground bg-foreground text-background hover:bg-white"
                }`}
              >
                <Bookmark size={18} aria-hidden fill={choice === "saved" ? "currentColor" : "none"} />
                {choice === "saved" ? "Saved" : "Save for tonight"}
              </button>
              <button
                type="button"
                aria-pressed={choice === "skipped"}
                onClick={() => choose(choice === "skipped" ? null : "skipped")}
                className={`min-h-12 rounded-lg border px-5 font-medium ${
                  choice === "skipped" ? "border-foreground bg-foreground text-background" : "border-white/20 bg-white/15 backdrop-blur-sm hover:bg-white/25"
                }`}
              >
                {choice === "skipped" ? "Skipped" : "Not tonight"}
              </button>
              <button
                type="button"
                aria-pressed={choice === "up" || choice === "down"}
                onClick={() => setSeenOpen(true)}
                className={`flex min-h-12 items-center gap-1.5 rounded-lg border px-3.5 ${
                  choice === "up" || choice === "down"
                    ? "border-foreground bg-foreground text-background"
                    : "border-transparent text-foreground/90 hover:text-white"
                }`}
              >
                <Check size={18} aria-hidden />
                {choice === "up" || choice === "down" ? STATUS[choice].short : "I've seen it"}
              </button>
            </div>
          )}
        </PickBillboard>
      )}

      {atEnd && (
        <section aria-labelledby="end-title" className="mx-auto mt-3 flex max-w-3xl flex-col gap-4 rounded-2xl bg-surface p-6 motion-safe:animate-pop-in sm:p-7">
          <h1 id="end-title" className="text-2xl font-bold sm:text-3xl">
            That&apos;s tonight&apos;s {n}
          </h1>
          <p className="text-foreground/80">
            {savedTitles.length
              ? `Saved for tonight: ${savedTitles.join(", ")}. Change any choice below.`
              : "Nothing saved yet. Change any choice below, or get new picks."}
          </p>
          <ul>
            {picks.map((p, i) => {
              const c = choiceOf(s, p.movie.movie_id);
              return (
                <li key={p.movie.movie_id} className="flex items-center gap-3.5 border-t border-white/5 py-2.5">
                  <div className="w-10 shrink-0">
                    <Poster movie={p.movie} sizes="40px" className="rounded" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{p.movie.title}</p>
                    <p className={`text-[13px] ${c ? STATUS[c].tone : "text-muted"}`}>{c ? STATUS[c].short : "No choice"}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => go(i, "summary")}
                    aria-label={`Change your choice for ${p.movie.title}`}
                    className="min-h-10 rounded-lg border border-white/15 bg-surface-2 px-3.5 text-sm hover:bg-white/10"
                  >
                    Change
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={showMore} disabled={loadingMore} className="min-h-12 rounded-lg bg-foreground px-[22px] font-semibold text-background hover:bg-white disabled:opacity-60">
              {loadingMore ? "Finding more..." : `Show me ${PICKS_PER_BATCH} more`}
            </button>
            <Link href="/my-movies" className="flex min-h-12 items-center rounded-lg border border-white/15 px-[18px] hover:bg-white/5">
              Go to My movies
            </Link>
          </div>
        </section>
      )}

      <Strip picks={picks} idx={idx} far={far} onGo={(i) => go(i, "strip")} />

      <p className="mt-8 text-center text-sm text-muted">
        Not feeling any of these?{" "}
        <Link href="/browse" onClick={() => track("tonight_browse", { index: idx })} className="text-foreground underline underline-offset-4 hover:text-white">
          Browse everything instead
        </Link>
      </p>

      {toast && (
        <div
          role="status"
          className="fixed bottom-[calc(68px+env(safe-area-inset-bottom))] left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-4 rounded-xl bg-foreground py-3 pl-5 pr-4 text-sm text-background shadow-lg motion-safe:animate-pop-in mouse:bottom-6"
        >
          <span>{toast.text}</span>
          {toast.undo && (
            <button type="button" onClick={toast.undo} className="min-h-8 rounded-md border border-black/25 px-2.5 font-semibold hover:bg-black/5">
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// The pick, as big as the old home banner: backdrop (poster on phones) with the text and choices on top.
// The image starts a slow push-in right away, and on wide screens the clip starts loading behind it and
// crossfades in once YouTube's own overlay is gone (~5 s), so the zoom fills the wait. While the clip plays,
// the plot and facts fold away and the title shrinks; the choices stay. Reduced motion: still image only.
function PickBillboard({ pick, label, children }: { pick: Pick; label: string; children: React.ReactNode }) {
  const { movie } = pick;
  const frame = useRef<HTMLElement>(null);
  const play = useBannerClip(frame, true, movie.video_key !== null);
  const cardOpen = useHoverCardOpen(); // a hover card's clip has the screen: this one pauses
  const mounted = useLingering(play, 400);
  const [showing, setShowing] = useState(false);
  const [muted, setMuted] = useState(true);
  const quiet = play && showing;
  const meta = [releaseYear(movie.release_date), movie.runtime_min && formatRuntime(movie.runtime_min), movie.genres.slice(0, 2).join(" · ")];

  useEffect(() => {
    const mute = () => setMuted(true);
    window.addEventListener(HOVER_CLIP_EVENT, mute);
    return () => window.removeEventListener(HOVER_CLIP_EVENT, mute);
  }, []);

  return (
    <article
      ref={frame}
      aria-labelledby="pick-title"
      className={`relative mt-1 overflow-hidden rounded-2xl motion-safe:animate-pop-in ${SLIDE_HEIGHT}`}
    >
      <Backdrop movie={movie} zoom />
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
      <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/45 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent md:from-black/80 md:via-transparent" />

      {play && showing && (
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? `Turn on sound for ${movie.title} clip` : `Mute ${movie.title} clip`}
          title={muted ? "Sound on" : "Sound off"}
          className="absolute right-5 top-5 z-10 rounded-full border border-white/50 bg-black/40 p-2.5 transition-colors hover:border-white hover:bg-black/60 lg:right-8 lg:top-8"
        >
          {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
        </button>
      )}

      <div className="relative flex h-full flex-col justify-end p-5 pb-6 sm:p-10 sm:pb-10 lg:p-14 lg:pb-12">
        <Fold hidden={quiet}>
          <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-star">{label}</p>
        </Fold>
        <div
          id="pick-title"
          style={{ transition: "scale 700ms cubic-bezier(0.22, 1, 0.36, 1)" }}
          className={`origin-bottom-left ${quiet ? "scale-[0.72]" : ""}`}
        >
          <Link href={`/movies/${movie.movie_id}`} aria-label={`${movie.title}: more info`} className="inline-block">
            <BannerTitle movie={movie} />
          </Link>
        </div>
        <Fold hidden={quiet}>
          <p className="mt-3 text-sm text-foreground/80 sm:text-base lg:text-lg">{meta.filter(Boolean).join(" · ")}</p>
          <ServiceBadges movie={movie} max={6} className="mt-3" />
          {movie.overview && (
            <p className="mt-3 line-clamp-2 max-w-2xl text-foreground/90 sm:text-lg lg:line-clamp-3 lg:leading-relaxed">{movie.overview}</p>
          )}
          <p className="mt-3 text-sm text-foreground/80 sm:text-base">{pick.reason}</p>
        </Fold>
        <div className="mt-5 flex flex-col gap-3 lg:mt-6">{children}</div>
      </div>
    </article>
  );
}

// "Tonight so far": a card per pick already reached, a small dot for each one still ahead. Reaching a pick
// grows its dot into the card (the box widens, then the card fades in). Reduced motion: no animation.
function Strip({ picks, idx, far, onGo }: { picks: Pick[]; idx: number; far: number; onGo: (i: number) => void }) {
  const s = useSession();
  return (
    <section aria-labelledby="so-far" className="mt-8">
      <h2 id="so-far" className="text-center text-sm font-semibold text-muted">
        Tonight so far
      </h2>
      {/* Centered while it fits; scrolls sideways on narrow screens instead of cutting off the left side. */}
      <div className="no-scrollbar mt-2.5 overflow-x-auto py-0.5">
        <div className="mx-auto flex min-h-[136px] w-max items-center gap-2.5 px-1">
          {picks.map((p, i) => {
            const reached = i <= far;
            const current = i === idx;
            const c = choiceOf(s, p.movie.movie_id);
            return (
              <div
                key={p.movie.movie_id}
                className={`shrink-0 overflow-hidden transition-[width,height,border-radius,background-color] duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                  reached ? "h-[132px] w-[124px] rounded-[10px] bg-surface" : "size-3 rounded-full bg-white/20"
                }`}
              >
                {reached && (
                  <button
                    type="button"
                    onClick={() => onGo(i)}
                    aria-current={current ? "step" : undefined}
                    aria-label={`Go to pick ${i + 1}: ${p.movie.title}, ${c ? STATUS[c].short : "no choice yet"}`}
                    className={`flex size-full flex-col overflow-hidden rounded-[10px] border-2 text-left motion-safe:animate-pop-in motion-safe:[animation-delay:200ms] ${
                      current ? "border-foreground" : "border-transparent hover:border-white/30"
                    }`}
                  >
                    <Thumbnail movie={p.movie} className="rounded-none" />
                    <span className="block px-2 pb-2 pt-1.5">
                      <span className="line-clamp-2 block text-xs font-semibold leading-tight">{p.movie.title}</span>
                      <span className={`mt-0.5 block text-[11px] ${current ? "text-foreground" : c ? STATUS[c].tone : "text-muted"}`}>
                        {current ? "On screen" : c ? STATUS[c].short : "No choice"}
                      </span>
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Loading() {
  return (
    <div role="status" className="page-x pb-24 pt-2 sm:pt-3">
      <div className={`mt-12 animate-pulse rounded-2xl bg-surface motion-reduce:animate-none ${SLIDE_HEIGHT}`} />
      <span className="sr-only">Finding tonight&apos;s picks</span>
    </div>
  );
}

function LoadError() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-3 px-4 py-24 text-center">
      <h1 className="text-2xl font-semibold">Couldn&apos;t load your picks</h1>
      <p className="text-muted">The server didn&apos;t answer. Check that the API is running, then reload.</p>
    </div>
  );
}

function NoPicks() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-3 px-4 py-24 text-center">
      <h1 className="text-2xl font-semibold">No picks right now</h1>
      <p className="text-muted">You&apos;ve been through everything we can recommend. Rate a few movies and we&apos;ll find more.</p>
      <Link href="/browse" className="mt-2 rounded-lg bg-foreground px-5 py-3 font-semibold text-background hover:bg-white">
        Browse movies
      </Link>
    </div>
  );
}
