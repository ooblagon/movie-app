import { getTrending, getUpcoming } from "@/lib/api";
import { HomeContent } from "../HomeContent";

// Everything at once: the banner, a row per taste, Trending and Coming soon. Home shows one pick at
// a time instead and links here ("Browse everything instead").
export default async function BrowsePage() {
  const [trending, upcoming] = await Promise.all([getTrending(10), getUpcoming(6)]);
  return <HomeContent trending={trending} upcoming={upcoming} />;
}
