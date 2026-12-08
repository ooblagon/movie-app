# Movie Recommender (CS3200)

Student movie recommender web app (team of 4). Ratings are 1–5 stars; movie data from TMDb.

- `frontend/`: Next.js 15 + Tailwind, currently on mock data (`lib/mock-data.ts` behind `lib/api.ts`). Spec: `FRONTEND_PLAN.md`.
- `movierec/`, `db/`, `engine-rs/`: planned Python + MySQL backend and recommender engine (mostly placeholders).
- `docs/research/`: research notes. Start with `cold-start-onboarding.md` for anything about new-user onboarding or cold-start recommendations.

## Skills

- **onboarding-designer** (`docs/skills/onboarding-designer/SKILL.md`): designs or critiques new-user onboarding and cold-start behavior (genre picker, poster-rating step, skip paths, day-one home page, popularity-to-personal blend, funnel events). Grounded in `docs/research/cold-start-onboarding.md`. Use it for `/onboarding`, the empty-state home page, and cold-start fallback logic. When asked to design or review any of those, read that SKILL.md and follow it.

  To make it a loadable Claude Code skill (`/onboarding-designer`), copy it into the project skills folder:

  ```bash
  mkdir -p .claude/skills/onboarding-designer && cp docs/skills/onboarding-designer/SKILL.md .claude/skills/onboarding-designer/SKILL.md
  ```
