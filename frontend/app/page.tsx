import { getRecommendations, getTrending, getUpcoming } from "@/lib/api";
import { HomeContent } from "./HomeContent";

export default async function HomePage() {
  const [trending, upcoming, recommended] = await Promise.all([
    getTrending(10),
    getUpcoming(6),
    getRecommendations(),
  ]);

  return <HomeContent trending={trending} upcoming={upcoming} recommended={recommended} />;
}
