"use client";

import { useEffect, useRef, useState } from "react";

const ORIGIN = "https://www.youtube-nocookie.com";

// Every time playback starts (or restarts after a pause or the loop), YouTube shows its own
// overlay for a few seconds, even with controls=0: title bar, a big pause button in the middle,
// a "More videos" pill. Nothing in the embed turns it off and this page can't see it (the
// iframe is cross-origin), so the clip stays hidden until it has gone. Measured Dec 2026: still
// fully on screen 4.0 s after playback started, gone by 4.5 s.
const UI_GONE_AFTER_MS = 4600;

// YouTube player states (from its IFrame API).
const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;
const BUFFERING = 3;

// Sends a player command (mute, unMute, playVideo, seekTo, ...) to the iframe.
function send(frame: HTMLIFrameElement | null, func: string, args: unknown[] = []) {
  frame?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), ORIGIN);
}

type Props = {
  videoKey: string; // YouTube video ID
  title: string; // movie title, for the iframe's accessible name
  muted: boolean;
  onShowingChange: (showing: boolean) => void; // the clip appeared / went back to the still
  onSoundBlocked: () => void; // the browser refused to play with sound
  // How much bigger than the box the video is drawn, so YouTube's edge UI is cropped off.
  // Cards: 1.5. The wide banner crops plenty already from filling its shape, so it needs less.
  oversize?: number;
};

// YouTube clip that crossfades in over the still once it's playing, with none of YouTube's own
// UI showing. Talks to the player through YouTube's postMessage API (no script tag needed).
// Mount it as early as possible (it starts loading and playing hidden right away).
//
// YouTube's UI only appears when playback starts, when paused, and at the end of the video, so:
// - the clip stays hidden for the first seconds after every start (UI_GONE_AFTER_MS),
// - it disappears at once when it pauses or ends, and waits again after it resumes,
// - it loops by jumping back to the start itself, instead of YouTube's loop (end screen),
// - it's oversized so the title bar, logo and "More videos" pill at the edges are cropped off.
export function ClipPreview({ videoKey, title, muted, onShowingChange, onSoundBlocked, oversize = 1.5 }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [revealed, setRevealed] = useState(false);
  const unmutedRef = useRef(false);

  // Read the latest props from inside the message listener without re-subscribing.
  const latest = useRef({ onShowingChange, onSoundBlocked });
  useEffect(() => {
    latest.current = { onShowingChange, onSoundBlocked };
  });

  useEffect(() => {
    let revealTimer: ReturnType<typeof setTimeout> | undefined;
    let shown = false;
    const show = (on: boolean) => {
      clearTimeout(revealTimer);
      revealTimer = undefined;
      if (on === shown) return;
      shown = on;
      setRevealed(on);
      latest.current.onShowingChange(on);
    };
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== ORIGIN || e.source !== frame.current?.contentWindow) return;
      let data: { event?: string; info?: unknown };
      try {
        data = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      const next =
        data.event === "onStateChange"
          ? data.info
          : data.event === "infoDelivery"
            ? (data.info as { playerState?: number } | null)?.playerState
            : undefined;
      if (typeof next !== "number") return;

      if (next === PLAYING) {
        if (!shown && !revealTimer) revealTimer = setTimeout(() => show(true), UI_GONE_AFTER_MS);
      } else if (next !== BUFFERING) {
        // Paused, ended, or reset: YouTube's UI is up again. Back to the still until it's gone.
        show(false);
        if (next === ENDED) {
          send(frame.current, "seekTo", [0, true]);
          send(frame.current, "playVideo");
        } else if (next === PAUSED && unmutedRef.current) {
          // The browser paused it for playing sound without permission: carry on muted.
          unmutedRef.current = false;
          send(frame.current, "mute");
          send(frame.current, "playVideo");
          latest.current.onSoundBlocked();
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(revealTimer);
      if (shown) latest.current.onShowingChange(false);
    };
  }, []);

  // Sound starts when the clip appears, not while it's still hidden.
  useEffect(() => {
    if (!revealed) return;
    // Only send a command when the sound actually changes: every command makes YouTube flash
    // its pause button in the middle of the clip. (The player starts muted.)
    if (muted !== unmutedRef.current) return;
    unmutedRef.current = !muted;
    send(frame.current, muted ? "mute" : "unMute");
  }, [muted, revealed]);

  const params = new URLSearchParams({
    autoplay: "1",
    mute: "1", // starts muted so autoplay is always allowed; unmuted once it shows
    controls: "0",
    disablekb: "1",
    fs: "0",
    iv_load_policy: "3",
    playsinline: "1",
    rel: "0",
    enablejsapi: "1",
    origin: typeof window === "undefined" ? "" : window.location.origin,
  });

  // Crossfades in over the still; disappears at once (YouTube's pause UI shows straight away).
  return (
    <div
      // Container units (cqw/cqh) let the iframe size itself from this box.
      style={{ containerType: "size" }}
      className={`pointer-events-none absolute inset-0 overflow-hidden bg-black ${
        revealed ? "opacity-100 transition-opacity duration-500 ease-out" : "opacity-0"
      }`}
    >
      <iframe
        ref={frame}
        src={`${ORIGIN}/embed/${videoKey}?${params}`}
        title={`${title} preview`}
        allow="autoplay; encrypted-media"
        tabIndex={-1}
        onLoad={() =>
          // Ask the player to start sending state updates to this page.
          frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening" }), ORIGIN)
        }
        // Cover the box at 16:9 whatever its shape (like object-fit: cover), times `oversize`.
        style={{
          width: `max(${oversize * 100}cqw, ${(oversize * 100 * 16) / 9}cqh)`,
          height: `max(${oversize * 100}cqh, ${(oversize * 100 * 9) / 16}cqw)`,
        }}
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
      />
    </div>
  );
}
