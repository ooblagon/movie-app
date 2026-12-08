import { Suspense } from "react";
import { OnboardingFlow } from "./OnboardingFlow";

export default function Page() {
  return (
    <Suspense>
      <OnboardingFlow />
    </Suspense>
  );
}
