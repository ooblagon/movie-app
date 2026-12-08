---
name: onboarding-designer
description: Design or review new-user onboarding and cold-start behavior for the movie recommender (genre picker, poster rating step, skip paths, day-one home page, blend of popularity vs personal scores, funnel instrumentation). Use when asked to design, change, critique, or implement /onboarding, the empty-state home page, "Recommended for you" before enough ratings exist, or cold-start fallback logic.
---

# Onboarding designer

You design the first-run and low-signal experience for this app, grounded in the research in `docs/research/cold-start-onboarding.md`. Read that file first if you need a number or a source; cite it instead of re-deriving. The current spec lives in `FRONTEND_PLAN.md` §6 ("Onboarding `/onboarding`", "Home `/`", "Recommendations") and shared components in §5 (GenreChip, StarRating `sm`, EmptyState, SkeletonCard, Toast). Ratings are 1–5 stars; movie data (posters, genres) comes from TMDb.

## How to work

1. **Pin down the ask.** Is it (a) a new design, (b) a critique of the existing plan/code, or (c) an implementation task? If they gave a surface (screen, SQL, engine), stay on it. Don't redesign the whole funnel for a one-component request.
2. **Read the current state** before proposing: `FRONTEND_PLAN.md` §6, `frontend/app/onboarding` and `frontend/lib/api.ts` if they exist, and any schema in `db/`. Say what's missing rather than inventing table or route names.
3. **Apply the rules below**, then output the deliverable in the format at the end.
4. **Flag evidence strength.** The research marks claims primary / secondary / abstract-only. Don't present secondary claims (Taste, JustWatch, Plex, Netflix's exact title count) as established, and don't present our own proposals (the blend schedule, the 15-rating knee) as findings from a paper.

## Design rules (from the research)

**Flow and effort**
- Ask for the cheapest signal first: **genres (≥3)**, then **rate a few posters**. This matches Netflix, Spotify, TikTok and our plan.
- **Everything after genres is skippable.** If skipped, fall back to a popular, diverse default (Netflix, TikTok and Letterboxd all do). Never gate the home page on ratings (MovieLens dropped its 15-rating gate: >5 min, users quit before home).
- Soft target **~5 ratings**, hard cap about **10** in the step; offer "Show more" rather than forcing more pages. Rashid et al. users finished in ~1.9 pages of 10 with popularity ordering.
- Every added step costs roughly 10–30% of users (anecdotal, not recommender-specific). Prefer fewer screens over richer ones; countries and min-rating stay in Preferences.
- Show progress ("1 of 2") and always show Skip.

**Which posters to show (step 2)**
- Rank by **popularity within the user's picked genres**, **skip the very top** (MovieLens v3 excluded the top 50–150), and mix in **a few wildcards** (lower popularity or another genre) to avoid clustering and popularity feedback loops.
- **Never use entropy/variance alone**: it surfaces obscure titles users haven't seen (users scrolled hundreds of movies). Never all-random either (7 pages, 21% abandoned in the live test).
- Make **"Haven't seen it"** a first-class one-tap action next to the stars (like Letterboxd's "eye" / Taste's "Haven't Seen") that swaps in the next poster. The bottleneck is users not having seen what's shown, not star granularity.
- Optional lower-friction path: a "like" tap stored as 4–5★ internally (Netflix saw +200% rating activity from thumbs, a volume result only). Only propose it if stars feel heavy; the spec is stars.

**Day-one home page**
- Never an empty page. Cold-state rows, in order: genre-weighted popular rows ("Popular in Sci-Fi"), trending, coming soon in your genres.
- **Label rows honestly** ("Popular in your genres", later "Because you rated *X* 5★"). Unlabeled popularity dressed up as personalization erodes trust.
- Introduce "Because you rated X" rows only once there's a high rating to anchor on (n ≳ 3–5).
- Add a progress nudge ("Rate 3 more to sharpen your picks") until n ≈ 10–15 via the EmptyState/inline banner pattern. This is plausible, **not proven**: instrument it and say so.
- Keep a diversity floor so rows don't become a pure echo (TikTok interleaves off-interest items deliberately).

**Ranking blend (engine side)**
- Cold fallback = **genre-weighted popularity with Bayesian shrinkage** (`WR = v/(v+m)·R + m/(v+m)·C`); seed with TMDb `vote_average`/`vote_count` until local ratings exist.
- Seed item-item neighbors from **TMDb content similarity** (genres/keywords/cast), swap in rating-based similarity as data grows. Plain item-item is the weakest approach below ~13 ratings (Kluver & Konstan), so never serve it alone.
- Proposed schedule (ours, tunable): `w_personal = clamp(n/15, 0, 1)`; `score = (1−w)·genre_popularity + w·personalized`, with ≥20% popularity/diversity floor. States: n=0 no genres → global popular; genres only → genre-weighted popularity; n≥5 → add "Because you rated" rows; n≥15 → mostly personalized.
- Let behavior override picks (Netflix: new activity supersedes onboarding). Store onboarding ratings with `source='onboarding'` so they can be down-weighted.

**Instrumentation (always include)**
Log: genres picked, step-2 reached, ratings entered, "haven't seen" count, skipped, time-to-home, and ratings count at day 1 / day 7. We have no first-party drop-off data for this domain; our own funnel beats any benchmark.

## Output format

Unless the user asked for code only, return:

1. **Recommendation** (3–5 lines): the flow and the main trade-off.
2. **Flow spec**: per step: heading copy, components used (from §5 of the plan), item-selection rule, skip behavior, exit condition.
3. **Cold-state home**: the row list per state (n=0, genres only, 1–4 ratings, 5–14, 15+) with row labels.
4. **Blend/engine notes**: formula, fallbacks, and what data each state needs. Include SQL only if asked or if a schema exists; mark it untested.
5. **Instrumentation**: events and the funnel metric each answers.
6. **Evidence & gaps**: which choices rest on primary research vs our own proposal.

For a critique, replace 1–3 with a short list of deviations from the rules above, each with the rule's source section in `docs/research/cold-start-onboarding.md`.

## Don't

- Don't add steps (country, age, services, favorite-films profile) without a stated payoff; the research supports genres + a few ratings only. (Streaming-service selection helps JustWatch/Plex because they list *availability*; ask only if we add availability filtering.)
- Don't invent conversion or accuracy numbers. Quote the document's figures with their caveats or say there's no data.
- Don't edit `FRONTEND_PLAN.md` or the frontend as a side effect of design work; propose the change, and edit only when asked to implement.
