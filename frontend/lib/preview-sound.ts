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
