import { redirect } from "next/navigation";

// Saved became the Watchlist tab of My movies.
export default function Page() {
  redirect("/my-movies");
}
