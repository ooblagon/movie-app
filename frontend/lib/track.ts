// Funnel events for onboarding and the cold-start home page. We have no outside drop-off numbers for
// this kind of app (docs/research/cold-start-onboarding.md §3), so our own funnel is the benchmark.
// Mock: logs to the console. Later: POST them to the backend (or any analytics endpoint).

export type TrackEvent =
  | "onboarding_started"
  | "onboarding_genre_toggled"
  | "onboarding_movie_loved"
  | "onboarding_finished"
  | "onboarding_skipped"
  // Signed-in home, one pick at a time (components/TonightPick.tsx)
  | "tonight_choice" // saved / skipped / up / down / cleared, and whether it changed an earlier choice
  | "tonight_undo"
  | "tonight_jump" // went back or forward to a pick (dots, strip, Next, "Back to pick N", summary)
  | "tonight_finished" // reached the end of a batch
  | "tonight_more" // "Show me 5 more"
  | "tonight_browse"; // left for the rows ("Browse everything instead")

export function track(event: TrackEvent, props: Record<string, unknown> = {}) {
  if (process.env.NODE_ENV === "development") console.debug("[track]", event, props);
}
