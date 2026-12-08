import { redirect } from "next/navigation";

// Ratings became the Watched tab of My movies.
export default function Page() {
  redirect("/my-movies?tab=watched");
}
