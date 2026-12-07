"use client";

import { useEffect, useRef, useState } from "react";
import { soundFocus, type SoundHolder } from "@/lib/preview-sound";

const ORIGIN = "https://www.youtube-nocookie.com";

// Every time playback starts (or restarts after a pause), YouTube shows its own overlay for a
// few seconds, even with controls=0: title bar, a big pause button in the middle, a "More
// videos" pill. Nothing in the embed turns it off and this page can't see it (the iframe is
// cross-origin), so the clip stays hidden until it has gone. Measured Dec 2026: still fully on
// screen 4.0 s after playback started, gone by 4.5 s.
const UI_GONE_AFTER_MS = 4600;

// A clip plays once and goes back to the still before its last stretch, where trailers and clips
// put their credits, release-date cards, "Subscribe" end screens and suggested videos. That
// stretch grows with the video: 12% of its length, between 12 s and 25 s. Videos in the catalog
// run from 40 s to 10 min; the long ones (featurettes, whole scenes) stop after 2½ minutes.
const MAX_PLAY_S = 150;
function stopTime(duration: number): number {
  const tail = Math.min(Math.max(duration * 0.12, 12), 25);
  // A very short video still shows for a few seconds after YouTube's opening overlay has gone.
  return Math.min(Math.max(duration - tail, Math.min(10, duration - 1)), MAX_PLAY_S);
}

// Sound swells in gently and slips away quickly (and only after the clip that had it is silent).
const FADE_IN_MS = 1200;
const FADE_OUT_MS = 280; // done before a closing hover card (300 ms) goes away
const VOLUME_STEP_MS = 40;
// At its stop time the clip dissolves back into the still this slowly (it's still playing, so
// none of YouTube's UI shows), and only then pauses.
const LEAVE_MS = 700;
// When it's set inactive (another video took over, its card is closing), the picture and sound
// fade out first and the video pauses after.
const HOLD_AFTER_MS = 320;

// YouTube player states (from its IFrame API).
const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;
const BUFFERING = 3;

// Sends a player command (mute, unMute, setVolume, playVideo, ...) to the iframe.
function send(frame: HTMLIFrameElement | null, func: string, args: unknown[] = []) {
  frame?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), ORIGIN);
}

// Fades the player's volume (YouTube has no fades of its own) with many small setVolume steps,
// which, unlike mute/unMute, don't make YouTube flash its pause button. Unmutes on the way up
// from silence and mutes again at the bottom.
class Fader {
  volume = 0;
  unmuted = false; // the player is unmuted (some sound, or on its way up or down)
  private timer: ReturnType<typeof setInterval> | undefined;
  private settle: (() => void) | undefined;
  private running: { target: number; done: Promise<void> } | undefined;

  constructor(private frame: React.RefObject<HTMLIFrameElement | null>) {}

  to(target: number, ms: number): Promise<void> {
    // Already on its way there (say, muted by its own button while another clip asks it to go
    // quiet): one fade, and both wait for the same end.
    if (this.running?.target === target) return this.running.done;
    this.stop();
    const cmd = (func: string, args?: unknown[]) => send(this.frame.current, func, args);
    if (target > 0 && !this.unmuted) {
      this.volume = 0;
      cmd("setVolume", [0]);
      cmd("unMute");
      this.unmuted = true;
    }
    if (!this.unmuted) return Promise.resolve(); // already silent
    const from = this.volume;
    const start = performance.now();
    const done = new Promise<void>((resolve) => {
      this.settle = resolve;
      this.timer = setInterval(() => {
        const p = Math.min((performance.now() - start) / ms, 1);
        const eased = p * p * (3 - 2 * p); // smoothstep: no audible jump at either end
        this.volume = Math.round(from + (target - from) * eased);
        cmd("setVolume", [this.volume]);
        if (p < 1) return;
        if (target === 0) {
          cmd("mute");
          this.unmuted = false;
        }
        this.stop();
      }, VOLUME_STEP_MS);
    });
    this.running = { target, done };
    return done;
  }

  // Ends a fade where it is (its promise resolves).
  stop() {
    clearInterval(this.timer);
    this.timer = undefined;
    this.running = undefined;
    this.settle?.();
    this.settle = undefined;
  }

  // The browser refused to play sound: silent again, at once.
  silence() {
    this.stop();
    this.unmuted = false;
    this.volume = 0;
  }
}

type Props = {
  videoKey: string; // YouTube video ID
  title: string; // movie title, for the iframe's accessible name
  muted: boolean;
  // false: fade the clip and its sound out, then pause (a hover card's clip took over, the card is
  // shrinking, the banner slide is leaving). true again: it resumes. Parents that unmount it keep
  // it a moment after setting this, so sound never just cuts off.
  active?: boolean;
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
// - it plays once and stops before the end (credits, "Subscribe" cards, end screen); every new
//   hover mounts a fresh player, so the clip starts again from the beginning,
// - it pauses while the tab is in the background, so no sound plays from a tab you've left,
// - it's oversized so the title bar, logo and "More videos" pill at the edges are cropped off.
// Sound fades in once the clip shows, and only one clip has sound at a time (soundFocus).
export function ClipPreview({
  videoKey,
  title,
  muted,
  active = true,
  onShowingChange,
  onSoundBlocked,
  oversize = 1.5,
}: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [revealed, setRevealed] = useState(false);
  const [leaving, setLeaving] = useState(false); // dissolving back to the still at its stop time
  const [fader] = useState(() => new Fader(frame));
  const [holder] = useState<SoundHolder>(() => ({ fadeOut: () => fader.to(0, FADE_OUT_MS) }));

  // Read the latest props from inside the message listener without re-subscribing.
  const latest = useRef({ onShowingChange, onSoundBlocked });
  useEffect(() => {
    latest.current = { onShowingChange, onSoundBlocked };
  });
  // Set by the player effect below: pauses or resumes the video when `active` changes.
  const setPlayerActive = useRef<(on: boolean) => void>(undefined);

  useEffect(() => {
    let revealTimer: ReturnType<typeof setTimeout> | undefined;
    let pauseTimer: ReturnType<typeof setTimeout> | undefined;
    let shown = false;
    let finished = false; // reached its stop time (or the end): stays on the still
    let pausedByUs = false; // paused by this code (tab hidden, inactive), not by the browser
    let isActive = true;
    let holdTimer: ReturnType<typeof setTimeout> | undefined;
    let stopAt = Infinity; // video time to stop at, set once the player reports the duration

    const show = (on: boolean) => {
      clearTimeout(revealTimer);
      revealTimer = undefined;
      if (on === shown) return;
      shown = on;
      setRevealed(on);
      latest.current.onShowingChange(on);
    };
    const finish = () => {
      if (finished) return;
      finished = true;
      setLeaving(true);
      show(false); // dissolves to the still while the sound fades, then pauses out of sight
      pauseTimer = setTimeout(() => send(frame.current, "pauseVideo"), LEAVE_MS);
    };
    const hold = () => {
      pausedByUs = true;
      show(false);
      send(frame.current, "pauseVideo");
    };
    // Only plays while its tab is in front and it's active.
    const mayPlay = () => !document.hidden && isActive;
    const resume = () => {
      if (!finished && pausedByUs && mayPlay()) send(frame.current, "playVideo");
    };
    setPlayerActive.current = (on) => {
      if (on === isActive) return;
      isActive = on;
      clearTimeout(holdTimer);
      if (finished) return;
      if (on) resume();
      else holdTimer = setTimeout(hold, HOLD_AFTER_MS); // once picture and sound have faded
    };

    const onMessage = (e: MessageEvent) => {
      if (e.origin !== ORIGIN || e.source !== frame.current?.contentWindow) return;
      let data: { event?: string; info?: unknown };
      try {
        data = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }

      // The player reports its position and the video's length a few times a second.
      if (data.event === "infoDelivery" || data.event === "initialDelivery") {
        const info = data.info as { currentTime?: number; duration?: number } | null;
        if (info?.duration) stopAt = stopTime(info.duration);
        if (typeof info?.currentTime === "number" && info.currentTime >= stopAt) finish();
      }

      const next =
        data.event === "onStateChange"
          ? data.info
          : data.event === "infoDelivery"
            ? (data.info as { playerState?: number } | null)?.playerState
            : undefined;
      if (typeof next !== "number" || finished) return;

      if (next === PLAYING) {
        // Started while it shouldn't play (a banner clip in a tab opened behind, or while a hover
        // card's clip has the screen).
        if (!mayPlay()) return hold();
        pausedByUs = false;
        if (!shown && !revealTimer) revealTimer = setTimeout(() => show(true), UI_GONE_AFTER_MS);
      } else if (next !== BUFFERING) {
        // Paused, ended, or reset: YouTube's UI is up again. Back to the still until it's gone.
        show(false);
        if (next === ENDED) {
          finish();
        } else if (next === PAUSED && fader.unmuted && !pausedByUs) {
          // The browser paused it for playing sound without permission: carry on muted.
          fader.silence();
          soundFocus.release(holder);
          send(frame.current, "mute");
          send(frame.current, "playVideo");
          latest.current.onSoundBlocked();
        }
      }
    };

    // Switching to another tab pauses the clip (and its sound); coming back picks it up again.
    const onVisibility = () => {
      if (finished) return;
      if (document.hidden) hold();
      else resume();
    };

    window.addEventListener("message", onMessage);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("message", onMessage);
      document.removeEventListener("visibilitychange", onVisibility);
      clearTimeout(revealTimer);
      clearTimeout(pauseTimer);
      clearTimeout(holdTimer);
      setPlayerActive.current = undefined;
      fader.stop();
      soundFocus.release(holder);
      if (shown) latest.current.onShowingChange(false);
    };
  }, [fader, holder]);

  useEffect(() => {
    setPlayerActive.current?.(active);
  }, [active]);

  // Sound fades in once the clip is on screen (never while it's still hidden), after any other
  // clip has gone quiet, and fades out when it's muted, hidden or on its way out.
  const wantSound = revealed && active && !muted;
  useEffect(() => {
    if (wantSound) {
      let cancelled = false;
      soundFocus.take(holder).then((ok) => {
        if (ok && !cancelled) fader.to(100, FADE_IN_MS);
      });
      return () => {
        cancelled = true;
      };
    }
    fader.to(0, FADE_OUT_MS).then(() => {
      if (!fader.unmuted) soundFocus.release(holder); // unless it wanted sound again meanwhile
    });
  }, [wantSound, fader, holder]);

  const params = new URLSearchParams({
    autoplay: "1",
    mute: "1", // starts muted so autoplay is always allowed; sound fades in once it shows
    controls: "0",
    disablekb: "1",
    fs: "0",
    iv_load_policy: "3",
    playsinline: "1",
    rel: "0",
    enablejsapi: "1",
    origin: typeof window === "undefined" ? "" : window.location.origin,
  });

  // Crossfades in over the still. Disappears at once when YouTube pauses it (its pause UI shows
  // straight away), but dissolves slowly when it stops by itself or its card/slide is leaving.
  const visible = revealed && active;
  const fade = visible
    ? "opacity-100 transition-opacity duration-500 ease-out"
    : leaving
      ? "opacity-0 transition-opacity duration-700 ease-in-out"
      : !active
        ? "opacity-0 transition-opacity duration-300 ease-out"
        : "opacity-0";
  return (
    <div
      // Container units (cqw/cqh) let the iframe size itself from this box.
      style={{ containerType: "size" }}
      className={`pointer-events-none absolute inset-0 overflow-hidden bg-black ${fade}`}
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

// True while `on`, and for `ms` after it turns off: keeps a clip mounted (with active={false})
// long enough to fade its picture and sound out instead of cutting off.
export function useLingering(on: boolean, ms: number): boolean {
  const [linger, setLinger] = useState(on);
  if (on && !linger) setLinger(true);
  useEffect(() => {
    if (on) return;
    const t = setTimeout(() => setLinger(false), ms);
    return () => clearTimeout(t);
  }, [on, ms]);
  return on || linger;
}
