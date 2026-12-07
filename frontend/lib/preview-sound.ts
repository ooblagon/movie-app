"use client";

import { useSyncExternalStore } from "react";

// Whether hover clips play with sound. On by default (like Netflix); if the user mutes one
// clip, the rest stay muted until they turn sound back on. Remembered across visits.
const KEY = "movierec-preview-sound";
const listeners = new Set<() => void>();

function read(): boolean {
  return localStorage.getItem(KEY) !== "off";
}

export const previewSound = {
  set(on: boolean) {
    localStorage.setItem(KEY, on ? "on" : "off");
    listeners.forEach((l) => l());
  },
};

export function usePreviewSound(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => true,
  );
}

// Browsers only let a page play sound after the user has clicked or typed on it at least once.
// Before that, clips have to start muted.
export function canPlaySound(): boolean {
  return navigator.userActivation?.hasBeenActive ?? true;
}

// Only one clip plays sound at a time, and never two at once: a clip that wants sound asks for
// it here, and whichever clip had it fades all the way out before the new one fades in.
export type SoundHolder = { fadeOut: () => Promise<void> };
let holder: SoundHolder | null = null;

export const soundFocus = {
  // Resolves true once the sound is this clip's (false if another clip asked after it).
  async take(h: SoundHolder): Promise<boolean> {
    const previous = holder;
    holder = h;
    if (previous && previous !== h) await previous.fadeOut();
    return holder === h;
  },
  release(h: SoundHolder) {
    if (holder === h) holder = null;
  },
};

// Only one video plays at a time: while a hover card is open, the banner's clip pauses (and picks
// up again, muted, once it closes).
let openCards = 0;
const cardListeners = new Set<() => void>();

export const hoverCards = {
  opened() {
    openCards++;
    cardListeners.forEach((l) => l());
  },
  closed() {
    openCards--;
    cardListeners.forEach((l) => l());
  },
};

export function useHoverCardOpen(): boolean {
  return useSyncExternalStore(
    (l) => {
      cardListeners.add(l);
      return () => cardListeners.delete(l);
    },
    () => openCards > 0,
    () => false,
  );
}
