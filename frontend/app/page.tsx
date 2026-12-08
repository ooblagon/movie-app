import { Home } from "./Home";

// Signed-in only (AuthGate). Picks are per user, so they're made in the browser once it knows who's signed in.
export default function HomePage() {
  return <Home />;
}
