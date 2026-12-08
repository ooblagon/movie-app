import { HomeContent } from "../HomeContent";

// Everything at once: the banner, a row per taste, Trending and Coming soon. Home shows one pick at
// a time instead and links here ("Browse everything instead"). Loaded in the browser (per user).
export default function BrowsePage() {
  return <HomeContent />;
}
