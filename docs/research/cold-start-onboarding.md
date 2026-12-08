# Cold-start onboarding for a movie recommender: what real products do

Research for the CS3200 movie recommender (1–5 star ratings, TMDb data, MySQL + Python/Rust engine). Compiled 2026-12-07.

**Evidence labels:** **[primary]** = read on the vendor's/authors' own page or paper. **[secondary]** = third-party review/blog/press, may be dated. **[abstract]** = only the abstract was available. Where I found nothing, I say so rather than guess.

## TL;DR

1. Every product that does explicit onboarding keeps it **short and skippable**: Netflix ~3 titles, Spotify 3–5+ artists, TikTok pick-some-categories, Letterboxd "mark a few films you've seen", and a **popular/diverse default** if you skip.
2. MovieLens made users rate 15 movies for ~15 years; it took **>5 min** and some users quit before the home page. They replaced it with a group-based picker that takes **under half the time** and gave more useful first recommendations.
3. What to show matters more than how many: in the classic GroupLens experiment, **popularity-ordered** items got users through signup in **~2 pages of 10**; **pure entropy** was unusable (users scrolled through hundreds of movies); a hand-curated-plus-random list took **7 pages**.
4. Good personalization needs very few ratings (**~2–4** to beat a non-personalized "average rating" baseline for the best algorithm; item-item needed **13+**), so lean on genre-weighted popularity first and **blend toward personal scores as ratings grow**.
5. Before enough signal exists, show **popular-in-your-genres** rows, label them honestly, and add a visible "rate N more" nudge. Hard drop-off numbers are vendor/anecdote-grade; assume **every extra step costs ~10–30%** of users.

---

## 1. Product teardowns

| Product | What's asked | How many | Skip? | First home screen | Evidence |
|---|---|---|---|---|---|
| **Netflix** | Name/profile, language, then "choose a few titles you like" | ~3 (UX review of the flow) | Yes, optional | Rows ranked by "% Match"; if skipped, "a diverse and popular set" | Help page [primary]; count from review [secondary] |
| **MovieLens** | Originally rate items one by one; now pick **groups** of movies | 15 ratings (v3); now a few group picks | No hard gate in v4 | Special new-user recommender | GroupLens blogs, TiiS paper [primary] |
| **Letterboxd** | Nothing forced; "mark a few films you've seen" from Popular | "a few" | Entirely | Popular films/reviews/lists; personalizes with who you follow | Welcome page [primary] |
| **Spotify** | "Choose five or more artists you like" (2018) | 5+ (a teardown says 3+) | Users have asked for a skip option | Playlists + home tailored from picks | Newsroom [primary]; 3+ is [secondary] |
| **TikTok** | "Select categories of interest, like pets or travel" | Not stated | Yes | Generalized feed of popular videos, then adapts to likes/replays | Newsroom [primary] |
| **Taste.io** | Favorite films/genres, then rate titles on a 4-step scale | ~20 ratings before suggestions (press claim) | Can mark "Haven't Seen" | % taste match per title | [secondary] only |
| **JustWatch** | Which streaming services you have; mark seen / like / dislike | Not stated | Account optional | List filtered to your services, popularity + seen/liked signals | [secondary] only |
| **Plex Discover / Disney+** | Plex: streaming services (2022). Disney+: name, avatar, kids toggle | n/a | n/a | Disney+ personalizes from viewing, no taste questionnaire | TechCrunch, Disney+ help [secondary/primary] |

### Netflix
- Asks new accounts and new profiles to pick a few titles to "jump start" recommendations; optional; skipping gives "a diverse and popular set of titles"; later viewing "supersedes" the initial picks and recent activity outweighs old. ([Netflix Help Center](https://help.netflix.com/en/node/100639))
- The research paper describes the approach as a signup survey where members pick from an "algorithmically populated set" that feeds all algorithms. It also notes a typical member "loses interest after perhaps 60 to 90 seconds of choosing, having reviewed 10 to 20 titles" on one or two screens. ([Gomez-Uribe & Hunt 2015, §2 and §5.5](https://gwern.net/doc/reinforcement-learning/exploration/2015-gomezuribe.pdf))
- A 2024 UX walkthrough of signup lists the profile steps as name/kid, language, then "select 3 shows or movies"; it praises the minimal ask and shows a "% match" on cards computed from onboarding picks plus history. ([UX Planet review](https://uxplanet.org/netflix-review-of-the-first-time-user-experience-84271bacba9e)) *Dated/third-party: I could not confirm the current flow or an exact required count from Netflix.*
- Stars → thumbs: Netflix retired 5 stars for thumbs up/down in 2017 and reports "a 200% increase in ratings activity" in its test; it kept using old star data. ([Netflix](https://about.netflix.com/en/news/goodbye-stars-hello-thumbs))

### MovieLens (the best-documented one)
- History: v0 required **5** ratings (10 movies per page, 9 random + 1 hand-picked recognizable title). v3 required **15** (movies chosen by popularity, **excluding the most popular 50–150**). v4 dropped the gate in favor of a group-based new-user recommender; the authors say they "do not yet know the long-term benefits and costs." ([Harper & Konstan 2015, §2.2.3](https://www.gwern.net/doc/ai/tabular/2015-harper.pdf))
- The 15-rating flow "usually required paging through multiple screens, took over 5 minutes, and discouraged some people so much they dropped out before ever making it to the site home page." The replacement lets users pick **groups of movies (3 representative movies + 3 tags each)**; it takes **less than half the time**, gave more useful initial lists as judged by users, at the cost of slightly lower prediction accuracy (can't infer personal rating bias from group picks). ([GroupLens blog, 2015](https://grouplens.org/blog/onboarding-new-users-in-recommender-systems/); paper: Chang, Harper, Terveen, CSCW 2015 [abstract-level only, ACM page blocked])

### Letterboxd
- "Tell us what you've seen": visit Popular, click the **eye** on a few posters (optionally add a like and/or rating). No forced step. Watchlist is seeded from "Most Anticipated". Homepage = popular films/reviews/lists, personalized as you follow people. Favorite films are a profile setting, not onboarding. ([Letterboxd welcome page](https://letterboxd.com/welcome/))
- Note the interaction: **"seen" is a separate, cheap action from rating**, which is exactly the seen/not-seen split that avoids forcing a star on unseen films.

### Spotify (closest analogue)
- Free-tier "Taste Onboarding": prompted to "choose five or more artists you like"; picks feed 15 personalized playlists and the home screen; Discover Weekly/Release Radar start once there's "enough information." Later ♡ and "hide" buttons refine. ([Spotify Newsroom, 2018](https://newsroom.spotify.com/tag/taste-onboarding/))
- A 2020 teardown lists the screen as "Choose 3 or more artists," so the minimum has varied ([Medium teardown](https://medium.com/@smarthvasdev/deep-dive-into-spotifys-user-onboarding-experience-f2eefb8619d6), [secondary, snippet only]).

### TikTok (implicit-signal approach)
- Still has light onboarding: "we invite new users to select categories of interest, like pets or travel." If skipped: "a generalized feed of popular videos"; first likes, comments and replays start the first round of personalization. A "Not Interested" action reduces unwanted content. It also deliberately interleaves diverse content (no two in a row by the same creator or sound). Strong signals (finishing a video) outweigh weak ones. ([TikTok Newsroom](https://newsroom.tiktok.com/en-us/how-tiktok-recommends-videos-for-you/))

### Taste.io / JustWatch / Trakt (thin evidence)
- Taste: reviewers describe favorite films/genres first, then rating titles awful/meh/good/amazing with "Not Interested"/"Haven't Seen"; one says ~20 ratings gives a usable profile. ([WRDW](https://www.wrdw.com/2023/08/14/what-tech-how-taste-app-can-help-you-find-movie-watch/), [TechTimes](https://www.techtimes.com/articles/263647/20210802/taste-new-movie-tv-review-app-gives-recommendations-minded-users.htm)) [secondary; scale may have changed, app now mentions swiping]
- JustWatch: guides say you pick your streaming services, then mark titles seen/liked/disliked; recommendations use popularity plus those marks. ([Neowin guide](https://www.neowin.net/amp/how-to-get-started-with-justwatch-a-tv-guide-for-the-streaming-era/), [Android Authority](https://androidauthority.com/streaming-services-justwatch-tv-3078519)) [secondary]
- Trakt: I found no documentation of new-user behavior; recommendations come from history/ratings, and users report them as weak. [no usable source]

### Plex / Disney+
- Plex Discover's onboarding picks the **streaming services** you have, to personalize search and recommendations. ([TechCrunch 2022](https://techcrunch.com/2022/04/05/huge-plex-update-adds-a-universal-watchlist-cross-service-search-and-new-discovery-features)) [secondary]
- Disney+ profile setup is name, avatar and kids toggle; personalization comes from usage, not a taste quiz. ([Disney+ help](https://help.disneyplus.com/article/disneyplus-en-us-profiles), [personalization](https://help.disneyplus.com/en-GB/article/disneyplus-personalization)) Not useful for taste elicitation.

**Pattern across all of them:** ask for the cheapest possible signal (genre/category or a few liked titles), make it optional, default to popular, and let real behavior override the picks.

---

## 2. Research: which items to show, and how many ratings

### Rashid et al., "Getting to Know You" (IUI 2002, MovieLens)
([DOI 10.1145/502716.502737](https://doi.org/10.1145/502716.502737); full text read via [this copy](https://www.academia.edu/11573721/Getting_to_know_you))
Six strategies for choosing which movies new users rate: Random, MovieLens Classique (1 hand-picked popular + 9 random per page), **Popularity**, **Pure Entropy**, **Popularity×Entropy** (and a log variant), and personalized **Item-Item** (next items chosen from what you just rated).

Key findings:
- **Pure entropy is shockingly poor.** High-entropy movies tend to be obscure, so users haven't seen them. In the pilot "two users had to view several hundred movies each before finding ten to rate," so it was dropped from the live test.
- Popularity and entropy are barely correlated except for rarely-rated movies, so Pop×Ent ≈ Popularity.
- **Live experiment** (351 new users over 10 days; pages of 10 movies until the user rated ≥10):

| Strategy | Mean pages of 10 to finish | Dropouts |
|---|---|---|
| Popularity | **1.9** | 10 of 91 (11%) |
| Item-Item (personalized) | 2.3 | 10 of 92 (11%) |
| log Pop×Ent | 4.0 | 13 of 92 (14%) |
| Classique (curated + random) | 7.0 | 16 of 76 (21%) |

  Over 90% of users finished within 5 pages with Popularity or Item-Item. (Dropout percentages are my arithmetic from the paper's Table 1; Classique users self-selected, so treat as a baseline.)
- **Accuracy vs. effort trade-off (offline):** Pop×Ent gave the best prediction accuracy per number of movies shown, Popularity close behind. Item-Item found the most ratable movies but had worse accuracy because it clusters (it "becomes an expert on Star Trek movies"). A random strategy with 8 ratings matched Item-Item with 57 ratings on error, because it samples across genres.
- **Authors' advice:** popularity gives "a good balance between effort and accuracy"; add some randomness to avoid popularity feedback loops ("winner takes all") and filter-bubble clustering. For a no-data start, recommend the most popular items, then personalize with item-item as fast as possible.
- Caveat: offline test used users with ≥200 ratings; 2002 data and a few hundred live users.

### Follow-ups (abstract-level only)
- Rashid, Karypis, Riedl 2008 built information-theoretic variants and tested offline plus online. ([ACM abstract](https://dl.acm.org/doi/abs/10.1145/1540276.1540302))
- Golbandi, Koren, Lempel (WSDM 2011) use **decision trees to adapt the interview** to answers so far. ([abstract](https://ir.webis.de/anthology/2011.wsdm_conference-2011.67/))
- Elahi, Ricci, Rubens (2016) survey active-learning/elicitation strategies and classify them by personalization and hybridization. ([dblp](https://dblp.dagstuhl.de/rec/journals/csr/ElahiRR16.html)) I did not read their per-strategy numbers.

### How many ratings before recs are useful?
Kluver & Konstan (RecSys 2014, MovieLens history) restricted users to few ratings and measured:
- Even the best algorithm needed only **2–3 ratings** to beat the non-personalized average-rating baseline on most metrics and **at least 4** to beat the user-adjusted average.
- **Item-Item was worst**: **13+ ratings** just to beat the average-rating baseline on accuracy, and still worse than the user-adjusted average at **19**. SVD did well, UserUser recommended obscure items. ([GroupLens blog](https://grouplens.org/blog/recommending-for-new-users-is-surprisingly-difficult/))
- Taste's press-level claim is ~20 ratings for a usable profile ([WRDW](https://www.wrdw.com/2023/08/14/what-tech-how-taste-app-can-help-you-find-movie-watch/)) [secondary]; MovieLens's old gate was 15 [primary]; Spotify asks 5+ artists; Netflix ~3 titles.

**Takeaway:** ~5 ratings is a defensible "good enough to start," ~10–15 is where neighborhood methods begin to behave, and a plain item-item recommender is the *weakest* option below ~15.

---

## 3. UX numbers

- **Per-step drop-off:** no first-party numbers from the movie products. General benchmarks: one mobile app (DrawChat, 2012) saw **10–30% drop-off per onboarding step**, framed as "every step costs about 20% of users" ([Cselle, 2018](https://medium.com/gabor/every-step-costs-you-20-of-users-b613a804c329)); UXCam notes that a 30% per-step drop over five steps leaves only ~17% finishing ([UXCam](https://uxcam.com/blog/drop-off-rates/)). Both are vendor/anecdote-grade and not about recommenders; use as rough planning numbers only.
- **Closest real data:** the Rashid table above (11–21% abandoned the *rating* step; effort-heavy strategies lose more) and MovieLens's own "5+ minutes … dropped out" observation.
- **Typical step count:** Netflix profile setup is name → language → ~3 titles (≈3 screens) [secondary]; Spotify is one picker screen [primary]; TikTok one category screen [primary]; MovieLens v4 replaced a multi-page rating gate with a short group picker.
- **Seen/not-seen vs stars:** I found **no study directly comparing them**. What exists: Letterboxd and Taste/JustWatch all make "seen" or "haven't seen" a separate action from rating; Rashid shows the real bottleneck is users **not having seen** the items shown (hence popularity wins); Netflix saw **+200% rating activity** switching stars→thumbs (volume, not quality, and not retention) ([Netflix](https://about.netflix.com/en/news/goodbye-stars-hello-thumbs)).

---

## 4. Empty-state / low-signal home page patterns

- **Popular default, honestly labeled:** Netflix ("diverse and popular"), TikTok ("generalized feed of popular videos"), Letterboxd (popular films) all fall back to popularity ([Netflix](https://help.netflix.com/en/node/100639), [TikTok](https://newsroom.tiktok.com/en-us/how-tiktok-recommends-videos-for-you/), [Letterboxd](https://letterboxd.com/welcome/)).
- **Picks drive the first rows:** Spotify uses onboarding picks to generate its first playlists and tailor the home screen; "enough information" gates Discover Weekly ([Spotify](https://newsroom.spotify.com/tag/taste-onboarding/)).
- **Rows are the unit of personalization:** Netflix personalizes which rows appear, which titles, and their order, including "Because you watched" rows ([Netflix Help](https://help.netflix.com/en/node/100639); [Netflix Tech Blog, "Learning a Personalized Homepage"](https://gwern.net/doc/www/netflixtechblog.com/2f5717e8bbdc98d2caf5c7a972359fbb7e7c0b28.html) [snippet-level]). That makes "Popular in Sci-Fi" and "Because you rated X" natural row types to swap in as signal grows.
- **Explain the row:** Netflix's "% Match" and the "because" label tell users why they see something; TikTok intentionally mixes in off-interest items for exploration.
- **Quick feedback controls beat a long quiz:** Spotify's ♡/hide, TikTok's "Not Interested," Netflix thumbs ([Spotify](https://newsroom.spotify.com/tag/taste-onboarding/), [TikTok](https://newsroom.tiktok.com/en-us/how-tiktok-recommends-videos-for-you/), [Netflix](https://about.netflix.com/en/news/goodbye-stars-hello-thumbs)).
- **Empty states should drive a next action:** NN/g frames empty states as chances to communicate status and give direct paths to key tasks ([NN/g](https://www.nngroup.com/articles/empty-state-interface-design/) [snippet-level]); practitioner guides suggest tying them to a checklist/progress. I found **no first-party example of a "rate 5 more to improve picks" nudge** in these products; treat it as a reasonable pattern from general empty-state guidance, not a proven mover.

---

## 5. Low-cost techniques for MySQL + a simple recommender

*Sketches, untested; table/column names are illustrative (the repo has no schema yet).*

**a) Genre-weighted popularity with a Bayesian average (fallback + prior).** Raw averages over-rank movies with few votes. IMDb's historical formula shrinks a title toward the global mean: `WR = v/(v+m)·R + m/(v+m)·C` (R = title mean, v = votes, m = min votes, C = global mean; IMDb no longer publishes its current version) ([IMDb help](https://help.imdb.com/article/imdb/track-movies-tv/weighted-average-ratings/GWT2DSBYVT2F25SK), [Wikipedia](https://en.wikipedia.org/wiki/IMDb)). In SQL, with picked genres as weights:

```sql
-- m = 50 is a tunable shrinkage constant; C = global mean rating
SELECT mv.movie_id,
       (s.n/(s.n+50))*s.avg_r + (50/(s.n+50))*g.c AS bayes,
       LOG(1+s.n) AS pop,
       SUM(ug.weight) AS genre_match
FROM movie_stats s
JOIN movies mv ON mv.movie_id = s.movie_id
JOIN movie_genres mg ON mg.movie_id = mv.movie_id
JOIN user_genre_prefs ug ON ug.genre_id = mg.genre_id AND ug.user_id = :uid
CROSS JOIN (SELECT AVG(rating) c FROM ratings) g
GROUP BY mv.movie_id, s.n, s.avg_r, g.c
ORDER BY genre_match * bayes * pop DESC
LIMIT 40;
```
Precompute `movie_stats(n, avg_r)` in a nightly job rather than per request. (TMDb's own vote_average/vote_count can seed this before we have local ratings, using the same shrinkage.)

**b) Picking onboarding posters (from Rashid).** Rank by popularity within the user's chosen genres, **skip the very top (MovieLens v3 excluded the top 50–150)**, and mix in a few lower-popularity or other-genre titles to avoid the "Star Trek expert" clustering and popularity feedback loops. Don't use entropy alone.

**c) Item-item similarity seeded from picks.** Store top-K neighbors per movie (Sarwar et al.: adjusted-cosine similarity over co-rating users works best of the three they compare; keeping only K neighbors per item saves space and time) ([Sarwar et al. 2001](https://archives.iw3c2.org/www10/cdrom/papers/519/)). Before we have enough ratings to compute collaborative neighbors, use **content similarity** (shared genres/keywords/cast from TMDb) as the same neighbor table, then swap in rating-based similarity as data grows. Score for user u: `Σ sim(i,j)·(r_uj − mean_j)` over their rated/liked j. Caveat from Kluver: plain item-item is weak below ~13 ratings, so keep it blended with the popularity prior rather than alone.

**d) Blend weights that shift with rating count n.** No source I found gives a standard schedule (switching and weighted hybrids are standard categories, see [Wikipedia on cold start](https://en.wikipedia.org/wiki/Cold_start_(recommender_systems))). A simple, tunable proposal (ours, not from a paper):

```
w_personal = clamp(n / 15, 0, 1)          # 15 matches MovieLens's old gate / Kluver's curve
score = (1 - w_personal) * genre_popularity + w_personal * personalized
```
Use a floor on `genre_popularity` (e.g. keep 20% weight) so the home page never becomes a pure echo, in the spirit of TikTok's deliberate diversity and Rashid's warning about clustering. Give each skipped/unrated state its own path: n = 0 with no genres → global popular; genres only → genre-weighted popularity; n ≥ ~5 → start showing "Because you rated X" rows.

---

## What this means for our app

1. **Keep the planned 2-step flow but make step 2 cheap and skippable.** Step 1 (pick ≥3 genres) is the Netflix/TikTok/Spotify norm. Step 2 should show a grid of posters, each with **"Haven't seen" / 1–5 stars**, and stop at **~5 ratings (soft goal), 10 max**. Rashid's popularity strategy finished in ~2 pages of 10.
2. **Choose posters by popularity within the picked genres, skipping the very top, plus a few wildcards.** Avoid entropy-only selection and avoid all-random lists (7 pages and 21% abandoned in the live test).
3. **Treat "seen it" as its own one-tap action,** like Letterboxd's eye, so users never feel forced to star something they haven't watched. Consider also logging "like/thumbs" as a lower-friction rating (Netflix's +200% rating activity), mapped to 4–5 stars internally if the course requires stars.
4. **Day-one home page = genre-weighted popularity with Bayesian shrinkage**, labeled "Popular in Sci-Fi / Drama," then rows like "Because you rated Inception 5★" after the first few high ratings. Never show an empty page.
5. **Blend by rating count**, e.g. `w = clamp(n/15, 0, 1)` with a ~20% popularity/diversity floor; use content similarity (TMDb genres/keywords) as the early item-item graph and swap in rating-based similarity later.
6. **Add a visible progress nudge** ("Rate 3 more to sharpen your picks") on the home page until n ≈ 10–15. This is a plausible pattern, not a proven one; instrument it.
7. **Instrument the funnel from the start:** genres-picked, step-2 reached, ratings entered, skipped, time-to-home. We have no first-party drop-off numbers for this domain, so our own data will beat any benchmark here. Plan for roughly 10–30% loss per extra step.
8. **Let behavior override picks** (Netflix: new activity "supersedes" onboarding); store onboarding ratings with a `source='onboarding'` flag so they can be down-weighted later.

## Gaps / not verified
- Netflix's current required title count and exact current signup UI; Trakt's new-user behavior; Taste's current scale; JustWatch/Plex specifics came from secondary sources only.
- The CSCW 2015 group-picker paper, Rashid 2008, Golbandi 2011 and the Elahi survey were not read beyond abstracts/blog summaries (ACM pages blocked).
- UXCam's "30–45% per step" mobile benchmark appeared only in a search summary of its page, so I did not rely on it.
