import { Suspense } from "react";
import { MyMovies } from "./MyMovies";

export default function Page() {
  return (
    <Suspense>
      <MyMovies />
    </Suspense>
  );
}
