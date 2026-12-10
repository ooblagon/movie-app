# Movie Recommender — Front-End Plan

Owner: Eyu (front end) · Team: Elesa Joseph, Eyu Haile, Manuel Ramirez, Carl Jasper

## 1. Stack

| Piece | Choice | Why |
|---|---|---|
| Framework | **Next.js 15 (App Router) + TypeScript** | File-based routing, one React codebase for every page |
| Styling | **Tailwind CSS** | Fast to build a dark "movie app" look without writing CSS files |
| Icons | **lucide-react** | One consistent outline icon set |
| Data fetching | `fetch` wrapped in `lib/api.ts` | One place to switch from mock data to the Python backend |
| Images | TMDb `poster_path` + `backdrop_path`; front end builds the URLs (`lib/images.ts`) | Only one of our three APIs with both shapes at full size (see §11) |
| Backend (teammates) | Python (Flask or FastAPI) + pymysql + MySQL | Already in the progress report |

> Note for the report: the tech spec currently says **React Native**. It should say **Next.js (React) web app**.

The front end starts on **mock data** (`lib/mock-data.ts`). Every page talks only to `lib/api.ts`, so switching to the real API is a one-file change.

## 2. Access model: signed-in only

There is no guest mode. Every page needs a signed-in user; signed-out visitors land on **/login**.

- **Username only.** Log in and sign up ask for a username and nothing else, matching the backend contract (no passwords, emails, sessions or tokens anywhere). Usernames are 3–30 letters, digits or underscores.
- **Demo users.** `/login` lists the seeded users (`fake_horror_romance`, `fake_scifi_fan`, `fake_new_user`, from `GET /api/users`) as one-click buttons, for demos and grading.
- **One gate** (`components/AuthGate.tsx`, in `app/layout.tsx`) decides where everyone goes:
  - Signed out, any page but `/login` and `/signup` → `/login?next=<that page>`. Log in → `next`, else Home.
  - "New here? Sign up" → `/signup?next=…` → username → `/onboarding` → Finish or Skip → `next`, else Home.
  - Signed in but onboarding not done yet, on any page → `/onboarding?next=…`.
  - Signed in, opening `/login` or `/signup` → `next`, else Home.
  - Log out (avatar menu) → `/login`.
- While the session loads or a redirect is on its way, the gate covers the page with a blank screen, so a signed-out page or the login page never flashes. Pages still render underneath (Next.js validates every route segment for instant navigation).
- It's a convenience, not security: any client can act as any user, which is fine for a local class demo.

## 3. Design rules

**Icon vs. text**

| Use | When | Examples |
|---|---|---|
| **Icon only** | The action is universal and the icon is unmistakable. Always add a tooltip + `aria-label`. | Bookmark (save), stars (rate), search, close (X), remove (trash) in lists, user avatar menu |
| **Text only** | Navigation, primary actions, anything where an icon would be a guess | Nav links (Home, Upcoming, My movies), Get started, Sign up, Log in, Continue, Save changes, See all |
| **Icon + text** | The single most important action on a page with room for a label | "Save" on the movie details page |

**Keep it lean**
- No subtitle under headings unless it says something new. "Recommended for you" needs no explanation.
- No confirm dialogs for reversible actions. Removing a saved movie or rating shows a toast with **Undo**.
- No disabled buttons; validate on click and show the error next to the field.
- No separate "Edit" buttons. Things that can be edited are edited in place (stars are always clickable).
- Loading states use gray skeleton cards, not spinners.
- Empty states: one icon, one line, one button.

**Two different ratings, two different looks**
- **Your rating**: five clickable stars (filled = your score).
- **Average ratings** (IMDb, community): one small icon + number, read-only, e.g. `IMDb 8.5` and `★ 4.3 (128)`. This keeps "what I gave it" visually distinct from "what others think".

## 4. Pages

| Route | Page | Signed out? | CRUD |
|---|---|---|---|
| `/` | Home: one pick at a time | → /login | R, C/D saved, C/U/D rating, C/D dismissal |
| `/browse` | Everything at once: banner, taste rows, Trending, Coming soon ("Browse everything instead") | → /login | R |
| `/recommendations` | Full recommendations grid + filters | → /login | R |
| `/movies/[id]` | Movie details | → /login | R, C/U/D rating, C/D saved |
| `/upcoming` | Upcoming releases | → /login | R |
| `/search` | Search | → /login | R |
| `/my-movies` | My movies: **Watchlist \| Watched** tabs (`?tab=watched`) | → /login | R/C/D saved, R/C/D watched, R/U/D rating |
| `/signup`, `/login` | Account (no navbar); `/login` lists the demo users | Yes (signed in → `next` or Home) | C user, R users |
| `/onboarding` | Three steps, once, right after sign-up (no navbar): streaming services → genre cards → movies you love | → /login | U preferences |
| `/preferences` | Genres, countries, min rating, account | → /login | U preferences, D user |

`/saved` and `/ratings` redirect to the two My movies tabs. "→ /login" keeps the page in `?next=`, so logging in comes back to it (§2).

### User flow

```
  any page (signed out)
          │
          ▼
  Log in ◄──── "Have an account?" ────► Sign up
  (username, or a demo user)            (username)
          │                                  │
          │                                  ▼
          │                             Onboarding ── Finish / Skip ──┐
          ▼                                                           ▼
  the page you asked for (?next=), else Home: one pick at a time ◄────┘
          │
          ├─ Browse everything (banner + taste rows)
          ├─ Movie details · Search · Upcoming
          ├─ My movies (watchlist, watched + stars)
          └─ Avatar menu: Preferences · Log out → Log in
```

## 5. Shared components

| Component | What's on it | Notes |
|---|---|---|
| **Navbar** | Wordmark (links home) · Home · Upcoming · My movies · search icon · initials avatar | Avatar → menu (Preferences, Log out → `/login`). Hidden on `/login`, `/signup` and `/onboarding`. Search icon expands into an input in place. |
| **AuthGate** | Nothing, or a blank full-screen cover | The signed-in-only gate (§2): redirects, and covers the page while the session loads or a redirect is pending. |
| **MovieCard** | 16:9 Thumbnail (TMDb backdrop + title logo, or text title) · `2024 · Sci-fi, Adventure` (or release date) · your stars once watched | Netflix-style landscape. Hover (and keyboard focus) shows the IMDb score (top-left) and Watched (check) + Watchlist (bookmark) top-right. Active ones stay visible. Once watched, an editable StarRating `sm` sits under the art (§7). Whole card links to details. Falls back to the poster cropped to 16:9, then a placeholder. On desktop, resting on it for 0.4 s opens the HoverCard; touch screens keep the plain card. |
| **HoverCard** | Clip (still + title logo until it plays) · bookmark, check (Watched), chevron-down (→ details) · `2024 · 2h 46m · IMDb 8.5 · ★ 4.3 (128)` (upcoming: `Releases Mar 1, 2027`) · `Sci-fi • Adventure` | Netflix-style expanded card, ~1.45× the card's width, floating above the row (portal, so the row's scrolling can't clip it). Grows out of the card (scale, 400 ms ease-out) and shrinks back on close (300 ms); leaving mid-grow or returning mid-shrink turns around from where it is. Reduced motion just fades. Cards at the left/right edge of their row or grid grow inward; it always stays inside the window, below the navbar. While the clip loads, the still slowly zooms in (12 s push-in, off with reduced motion). The clip starts loading hidden 0.12 s into the hover and crossfades in over the still once YouTube's own overlay (title, pause button) has gone, about 4.6 s after it starts playing (5–6 s after the hover); the title logo and its shade fade out while it shows, and it fades out again whenever it pauses. Every hover replays from the start. It stops before the clip's end screen (the last 12% of the clip, at least 12 s and at most 25 s, and never after 2.5 minutes), and pauses while the tab is hidden. Plays with sound (if the browser allows), fading in over ~1 s once any other clip's sound has faded out, and has a mute button; clicking it opens details. Closes when the pointer leaves card and HoverCard, on scroll and on Escape. Mouse only (`(hover: hover)`). Once watched, "How was it?" + stars replace the genres line (§7). |
| **MovieRow** | Heading · "See all" link · MovieCards | Scrolls sideways (240–290px cards); arrows on hover on desktop, swipe on touch. |
| **MovieGrid** | Responsive grid of MovieCards | 4 / 3 / 2 / 1 columns (landscape cards). |
| **StarRating** | 5 star icons | Hover previews, click sets. `sm` in onboarding, `md` on details and lists. |
| **RatingBadge** | Icon + number | Read-only. Variants: `IMDb 8.5`, `★ 4.3 (128)`. |
| **SaveButton** | Bookmark icon (outline / filled) | Icon-only on cards; icon + "Save"/"Saved" on details. |
| **GenreChip** | Pill, toggles on/off | Used in preferences and filters (onboarding uses image cards, §6). |
| **FilterBar** | Genre · Country · Min rating · Year dropdowns · "Clear" (only when a filter is set) | On `/recommendations` only. |
| **Toast** | One line + optional Undo, bottom center, 5 s | "Removed from saved · Undo" |
| **EmptyState** | Icon · one line · one button | |
| **SkeletonCard** | Gray poster-shaped block | Loading placeholder |

## 6. Screen by screen

### Home `/`
**One pick at a time** (`components/TonightPick.tsx`, logic in `lib/tonight.ts`). Rows gave too much freedom; Home now answers "what should I watch tonight?" with one movie.
- **Picks:** 5 per batch from the engine's tastes, taking turns (each taste's best, then each taste's second best...), so divergent tastes alternate. The batch is fixed once made, so saving a movie doesn't reshuffle the rest.
- **The pick is a billboard** as big as the old home banner (full page width, same height; poster on phones), with everything on top of the image. The image starts a slow push-in right away (the 12 s Ken Burns zoom), and on screens 768px and wider the clip loads behind it and crossfades in once YouTube's overlay is gone (~5 s), so the zoom fills the wait. Muted, with a sound button top-right; while it plays the plot and facts fold away and the title shrinks, but the choices stay. Same stop rules as the banner clip; reduced motion gets the still image.
- **On the billboard:** "Tonight's pick" (later: "Pick N") · title logo (links to details) · `2023 · 1h 35m · Horror · Thriller` · plot (2–3 lines) · reason, labelled honestly: **Because you liked *X* and *Y***, **Popular in *Sci-fi*** (favorite genres only), **Popular right now** (no input).
- **Three choices:** **Save for tonight** (watchlist), **Not tonight** (dismiss), **I've seen it** → "How was it?" **Liked it** / **Not for me** (stored as 5 / 1 stars through `THUMB_STARS`; the star scale is still an open team decision). At the newest pick a first choice moves on to the next pick.
- **Changing your mind:** on an earlier pick the buttons show the current choice and a line says what you chose ("You skipped this one. Changed your mind? Save it now."). Another button switches it in place, the selected one clears it, and "Haven't seen it after all" removes the rating. A "Back to pick N" link returns to where you were. Every choice shows a toast with **Undo** (5 s).
- **Going back (no Previous button):** dots above the pick (clickable once reached; saved = yellow), **Next** (only up to the newest pick reached), and a **Tonight so far** strip: a small card per reached pick with its choice, a small dot for each pick still ahead. Reaching a pick grows its dot into the card; reduced motion skips the animation.
- **After 5:** "That's tonight's 5", what was saved, each pick with its choice and **Change**, **Show me 5 more** (the next 5, skipping ones shown this visit) and **Go to My movies**.
- **Browse everything instead** (under the strip) → `/browse`, which keeps the previous home: banner, one row per taste, Trending, Coming soon in your genres. (The "Rate N more movies to sharpen your picks" nudge is gone: "I've seen it" on the picks collects ratings instead.)
- Tracked: `tonight_choice`, `tonight_undo`, `tonight_jump`, `tonight_finished`, `tonight_more`, `tonight_browse` (`lib/track.ts`).

On desktop, resting on any card opens its HoverCard (clip, save, facts, genres; see §5).

**Banner clip** (`/browse`): on screens 768px and wider, the banner slide that's showing plays its clip behind the text, like Netflix's billboard. It starts loading 0.6 s after the slide comes into view and crossfades in over the backdrop once YouTube's overlay is gone (~5 s). It's muted by default and has its own sound button on the right, above the dots. While it plays, the label, facts and overview fold away and the title logo shrinks; they come back when it stops. It stops when you switch slides or scroll the banner more than halfway off screen, and it uses the same stop rules as the hover clip. While a hover card is open the banner clip fades out and pauses, so only one clip plays at a time; it resumes muted when the card closes, and never turns its sound back on by itself. Phones (poster banner) and reduced-motion users get the still only.

### Recommendations `/recommendations`
- Heading **Recommended for you**
- FilterBar (genre, country, min rating, year)
- MovieGrid; movies you've already rated are excluded
- Empty (filters too strict): "No movies match these filters" + **Clear filters**

### Movie details `/movies/[id]`
- Left: poster
- Right, top to bottom:
  - Title (large) + year
  - `2h 46m · Sci-fi, Adventure · United States` (plain text, dot-separated)
  - RatingBadges: `IMDb 8.5` `★ 4.3 (128)`
  - If not released yet: badge "Releases Mar 1, 2027" instead of ratings
  - Plot (3–4 lines)
  - **Your rating**: StarRating `md`; when rated, a small "Remove" text link appears next to it
  - "Add a review" text link → expands a 500-char textarea + **Post** button; once posted, the review shows with a pencil icon to edit
  - SaveButton (icon + "Save")
- Below: row **More like this**

### Upcoming `/upcoming`
- Heading **Coming soon**
- Segmented toggle **Your genres | All**
- Grid grouped by month headers ("January 2027")
- Cards show the release date under the title instead of the genre (always visible, since there's no IMDb score yet)

### Search `/search`
- Large input with search icon, autofocused, results update as you type (debounced 300 ms)
- Results: MovieGrid
- Before typing: Trending grid
- No results: "No movies match "xyz""

### My movies `/my-movies`
- Heading **My movies**, segmented tabs **Watchlist 3 | Watched 12** (`?tab=watched`)
- **Watchlist**: MovieGrid, newest first. Empty: bookmark · "Add movies you want to watch" · **Browse movies**
- **Watched**: list rows: poster thumbnail · title + year ("Not rated yet" under it if unrated) · StarRating `md` (click to change in place) · trash. Trash on a rated movie takes two clicks (it deletes the rating too). Empty: check · "Mark movies you've watched, then rate them"
- Replaces the old Saved and Ratings pages.

### Sign up `/signup` and Log in `/login`
- Centered card, wordmark above, no navbar. Signed-out visitors land here (§2).
- One field: **Username** (3–30 letters, digits or underscores), then **Create account** / **Log in**. No email or password: the backend has none.
- One line under the button linking to the other page ("New here? Sign up" / "Have an account? Log in"), keeping `?next=`.
- `/login` only: **Or pick an account**, a button per user from `GET /api/users` (the seeded `fake_` demo users, plus anyone who signed up on this browser while it's mocked). One click logs in.
- Errors appear under the field: "Use 3-30 letters, numbers or underscores" (checked before sending), "That username's taken" (`POST /api/users` 409), "No account with that name" (`POST /api/login` 404).
- After a sign-up: onboarding. After a log in: `?next=`, else Home. The form doesn't navigate itself; AuthGate moves you once the session changes.

### Onboarding `/onboarding`
Shown once, right after **Create account**, never on log-in. AuthGate sends a new account here from any page (keeping `?next=`) and signed-out visitors to `/login`; signed-in users who already finished go straight on. Research: `docs/research/cold-start-onboarding.md`. Mockups: the "Onboarding v2: services → genres → movies" row on the Design canvas.
- Three steps on one page (`app/onboarding/OnboardingFlow.tsx`, screens in `OnboardingSteps.tsx`): a "Step N of 3" bar at the top, **Back** in the sticky bar, and focus moves to each step's heading. Back keeps every pick. Nothing is saved until **Finish**.
- **1. "Which streaming services do you have?"** Tiles with TMDb logos (`w92`) and names from `GET /api/providers`, most movies first; 15 shown, then "Show all N services". Tiles toggle (white ring + check, `aria-pressed`). **None of these / I'll pick later** clears the picks. "Streaming data by JustWatch" under the grid (TMDb's terms). Optional: Continue never blocks. While the backend has no provider data (`GET /api/providers` is empty or fails), this step is skipped and the bar reads "Step 1 of 2".
- **2. "What do you like to watch?"** All 18 genres as 4:3 image cards: the backdrop of the genre's most popular movie (no movie on two cards) under a dark scrim, and the name in a font that fits the genre (`app/onboarding/genre-fonts.ts`: 15 `next/font/google` families, one weight each, `preload: false` so only this page loads them). Backdrops come from one `GET /api/movies/trending?limit=50` (movies carry their genre names), plus `?genre=` calls only for the genres it misses. Selected: white ring + check, `aria-pressed`. "Pick 3 or more": Continue stays enabled and, with fewer, says "Pick N more genres to continue."
- **3. "Tap movies you love"**: a poster wall from the picked genres (`GET /api/movies/trending?genre=` once per genre, taken in turn, topped up with popular overall), 20 at first + **Show more** (15 more). Tapping = loved (heart, rose ring). Progress dots toward **5** (soft goal). If the genres changed after going Back, the wall reloads; loved movies are kept.
- **Finish** = one `PUT /api/users/:id/preferences` with `provider_ids`, `genre_ids` (favorite genres) and `movie_ids` (loved: the engine counts each like a 5-star rating until it's rated; the backend marks them watched), then back to `?next=`, else Home (One pick).
- **Skip for now** (sticky bar on computers, next to the step bar on phones) skips all of onboarding and saves nothing.
- Countries and min rating stay in Preferences, to keep sign-up short.
- Tracked (`lib/track.ts`, console only for now): started, step viewed, back, service toggled, no services, genre toggled, too few genres, loved, show more, finished/skipped (with counts, seconds and the step).

### Preferences `/preferences`
- **Genres**: GenreChip grid
- **Countries**: GenreChip-style pills for common countries
- **Minimum IMDb rating**: slider 0–9 with the value shown
- **Save changes** button → Toast "Preferences saved"
- **Account** section: username (read-only), **Log out**, "Delete account" (red text → confirm dialog, the one irreversible action in the app)

## 7. Rating system

**Behavior**
- A user gives a movie **1–5 stars** (whole stars), with an optional review (max 500 characters).
- Rating again **updates** it; "Remove" **deletes** it. One rating per user per movie.
- Each movie shows the **community average** and count next to its IMDb rating.
- Ratings feed the recommender: highly rated movies push similar genres up, 1–2 star movies push them down. Rated movies are excluded from recommendations.
- Ratings are optimistic: stars fill in instantly and roll back with an error toast if the request fails.

**Watched, watchlist and rating** (stars only come up after **Watched**)
- Cards, hover cards and details have **Watchlist** (bookmark) and **Watched** (check) buttons. Upcoming movies only get Watchlist.
- Clicking Watched marks it and slides in "How was it?" + stars (hover card: in place of the genres; card: under the art; details: under the buttons). Rating is optional.
- Marking watched takes the movie off the watchlist. Rating marks it watched. "Remove" deletes only the rating; the movie stays watched.
- Un-watching a rated movie also deletes the rating, so it takes two clicks: the first turns the button red ("Click again to remove your rating") for 3 s.
- Watched needs the backend's proposed `watched` table (§8).

**DB change for the backend team** (User —rates— Movie, many-to-many):
```sql
CREATE TABLE ratings (
  user_id    INT NOT NULL,
  movie_id   INT NOT NULL,
  rating     TINYINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review     VARCHAR(500) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, movie_id),
  FOREIGN KEY (user_id)  REFERENCES users(user_id)   ON DELETE CASCADE,
  FOREIGN KEY (movie_id) REFERENCES movies(movie_id) ON DELETE CASCADE
);
```
The ER diagram and the CRUD flowchart should both get a "Rate a movie" branch.

## 8. API the front end expects

JSON over HTTP. Field names match the ER diagram.

| Method | Endpoint | Purpose | Auth |
|---|---|---|---|
| POST | `/api/users` | Sign up `{username}` → 201 `{user_id, username}`; 409 if taken | — |
| POST | `/api/login` | Log in `{username}` → `{user_id, username}`; 404 if unknown | — |
| GET | `/api/users` | All users `[{user_id, username}]`: the demo-user buttons on `/login` | — |
| DELETE | `/api/users/:id` | Delete account | ✓ |
| GET | `/api/genres` | All genres | — |
| GET | `/api/providers` | Streaming services `[{provider_id, name, logo_path, movie_count}]`, most movies first (onboarding step 1); empty until the team imports provider data | — |
| GET | `/api/movies/trending?genre=&limit=` | Trending movies (`/browse`, onboarding's genre cards and poster wall) | — |
| GET | `/api/movies/upcoming?genres=` | Upcoming releases | — |
| GET | `/api/movies/search?q=` | Search by title | — |
| GET | `/api/movies/:id` | Details (+ `avg_rating`, `rating_count`) | — |
| GET | `/api/movies/:id/similar` | "More like this" | — |
| GET / PUT | `/api/users/:id/preferences` | Read / update genres, countries, streaming services (`provider_ids`), loved movies (`movie_ids`), min rating | ✓ |
| GET | `/api/users/:id/recommendations?genre=&country=&min_rating=&year=` | Recommendations | ✓ |
| GET / POST | `/api/users/:id/saved` | List saved / save `{movie_id}` | ✓ |
| DELETE | `/api/users/:id/saved/:movie_id` | Remove saved movie | ✓ |
| GET | `/api/users/:id/ratings` | All my ratings | ✓ |
| PUT | `/api/users/:id/ratings/:movie_id` | Create or update `{rating, review}` | ✓ |
| DELETE | `/api/users/:id/ratings/:movie_id` | Remove rating | ✓ |
| GET | `/api/users/:id/watched` | **Proposed.** `[Movie]` newest first, with `user_stars` | ✓ |
| PUT | `/api/users/:id/watched/:movie_id` | **Proposed.** Mark watched (204, idempotent); also removes it from saved; 400 if not released | ✓ |
| DELETE | `/api/users/:id/watched/:movie_id` | **Proposed.** Unmark; also deletes the rating | ✓ |
| POST | `/api/users/:id/recommendations/:movie_id/dismiss` | "Not tonight" on a Home pick (204). Already in the backend contract | ✓ |
| DELETE | `/api/users/:id/recommendations/:movie_id/dismiss` | **Proposed.** Undo a dismissal (Undo, or Save on a skipped pick); clears `recommendation.dismissed` (204) | ✓ |

**Proposed for the backend (needs Carl's OK; schema change for the team):**
- `watched(user_id, movie_id, watched_at)`, PK `(user_id, movie_id)`, `ON DELETE CASCADE` on both. Existing ratings imply watched (backfill: one row per rating).
- `PUT ratings` also inserts the `watched` row and deletes the `saved` row.
- `Movie` gets `is_watched` (like `is_saved`).
- Engine: `UserInput.watched`; watched movies are excluded from candidates like rated ones. Weight for watched-but-unrated: 0 (Carl's call; a small positive like `saved_weight` is the other option).
- Optional: `rating.source` (`'onboarding'` / `'app'`) so onboarding picks can be down-weighted later.
- In the UI, "Watchlist" is the backend's `saved` list (+0.5 in the engine); only the label changed.

When a user is logged in, movie responses include `user_stars`, `is_saved` (and proposed `is_watched`). `GET recommendations` returns `{run_id, created_at, tastes: [{taste_no, label, because: [titles], movies: [Movie + score]}]}`; each taste is a home row. Field names follow the backend (PR #1): `title`, `overview`, `user_stars`, `countries`.

```ts
type Movie = {
  movie_id: number;
  tmdb_id: number | null;    // TMDb's id for the movie, used to fetch images/videos
  title: string;
  release_date: string;      // "2024-03-01"
  runtime_min: number | null;
  imdb_rating: number | null;
  genres: string[];
  countries: string[];
  poster_path: string | null;   // TMDb path, 2:3 portrait, e.g. "/1E5baAaEse26fej7uHcjOgEE2t2.jpg"
  backdrop_path: string | null; // TMDb path, 16:9 landscape, for the featured banner
  logo_path: string | null;     // TMDb path, transparent PNG title art, shown as the banner title
  video_key: string | null;     // YouTube video ID of a short clip, played on card hover
  overview: string | null;
  avg_rating: number | null; // our users' 1–5 average
  rating_count: number;
  user_stars?: number | null;
  is_saved?: boolean;
};
```

Auth is kept simple for the class project: the backend returns `user_id` on login and the front end keeps it in a cookie + React context. (Not production-grade; fine for the demo.)

## 9. Folder structure

```
app/
  layout.tsx              root layout + AuthGate + Navbar
  page.tsx                home (one pick at a time)
  browse/page.tsx         everything at once (banner + rows)
  recommendations/page.tsx
  movies/[id]/page.tsx
  upcoming/page.tsx
  search/page.tsx
  saved/page.tsx
  ratings/page.tsx
  (auth)/login/page.tsx
  (auth)/signup/page.tsx
  onboarding/page.tsx
  preferences/page.tsx
components/
  Navbar.tsx  MovieCard.tsx  MovieRow.tsx  MovieGrid.tsx
  StarRating.tsx  RatingBadge.tsx  SaveButton.tsx  GenreChip.tsx
  FilterBar.tsx  AuthGate.tsx  AuthForm.tsx  Toast.tsx  EmptyState.tsx  SkeletonCard.tsx
lib/
  api.ts                  every backend call lives here
  mock-data.ts            fake movies/genres until the backend is ready
  mock-users.ts           the seeded demo users until GET /api/users is live
  types.ts                Movie, Rating, User, Preferences
  session.ts              current user + their lists (mock, localStorage)
```

## 10. Build order

1. **Scaffold**: Next.js + TS + Tailwind + lucide-react, layout, Navbar, mock data, `lib/api.ts`.
2. **Browse**: MovieCard, MovieRow, MovieGrid, RatingBadge, Home, Movie details, Search, Upcoming.
3. **Accounts**: username-only signup and login, demo users, AuthGate, onboarding.
4. **Rating system**: StarRating, rate from card + details, review, Your ratings page.
5. **Saved**: SaveButton, Saved page, Toast with Undo.
6. **Signed-in home, Recommendations + FilterBar, Preferences.**
7. **Connect to the Python backend**: swap mock functions in `lib/api.ts` for real `fetch` calls.
8. Polish: empty states, skeletons, mobile layout.

## 11. Images: which API provides what

Checked against each API's docs; TMDb sizes confirmed by loading real images.

| API | Portrait (poster) | Landscape | Verdict |
|---|---|---|---|
| **TMDb** | `poster_path`, 2:3 (342×513, 500×750, …) | `backdrop_path`, 16:9 (780×439, 1280×720); plus `logos` (title art) | **Use for all images.** Poster and backdrop come in the movie-details response; logos come from `/movie/{id}/images`. |
| OMDb | One poster URL per title; the full-size Poster API is patron-only | None | Use for IMDb rating / metadata only, not images. |
| MovieGlu | `images.poster` (portrait, ~2:3) | `images.still` (landscape ~3:2, shown up to 500×333) | Images too small for a banner; it's a cinema showtimes API. Not needed for images. |

**URL format:** `https://image.tmdb.org/t/p/{size}{path}`. Poster sizes: `w185 w342 w500 w780 original`. Backdrop sizes: `w780 w1280 original`.

**How each component uses them**
- MovieCard (16:9 box): backdrop `w300`/`w780` via `srcset`, logo `w300` bottom-left; no backdrop → poster cropped to 16:9.
- Ratings list thumbnail (40px): poster.
- Movie details (260px): poster, loaded immediately.
- Featured banner, **wide screens** (≥768px, banner ~2.3:1): backdrop `w1280`, light crop top and bottom.
- Featured banner, **phones** (banner ~0.64:1, taller than wide): poster `w780`. A 16:9 backdrop would lose ~2/3 of its width there.
- Missing image: tinted placeholder with the title.

**For the backend team**
- Store `poster_path` and `backdrop_path` from `GET /movie/{id}` (TMDb). Store the path, not the full URL, so the front end can pick sizes.
- Either can be missing; send `null`.
- **Banner art (Netflix look):** call `GET /movie/{id}/images?include_image_language=en,null` once per movie and store:
  - `backdrop_path`: prefer a backdrop with `iso_639_1: null` (no text baked in), else the default `backdrop_path`.
  - `logo_path`: the first logo with `iso_639_1: "en"` (the official title art). The response lists logos in every language, so filter by `en`; otherwise you get e.g. the Portuguese title. Send `null` if there's no English logo.
- The front end shows the logo as the banner title (capped at 480×150 px, any shape) and falls back to the plain-text title when `logo_path` is null or the image fails to load. No per-movie styling or image generation is needed.
- **Hover clip (`video_key`):** call `GET /movie/{id}/videos` once per movie and store the YouTube `key` of one video:
  - Only `site: "YouTube"` (the front end embeds YouTube only).
  - Prefer `type: "Clip"` (a real scene, like Netflix previews), else `type: "Trailer"` with `official: true`, else any trailer. Send `null` if there's none.
  - "Clip" isn't always a scene (Barbie's first clip is a sign-language song video), so spot-check the top movies by hand.
  - The front end plays it muted on hover (after 0.4s), fades it in once YouTube's start-up UI is gone, and offers a sound toggle. If the video can't be embedded it just stays on the still image.
- Keep `tmdb_id` on each movie so these can be refreshed later.
- **Working example:** `frontend/scripts/refresh-tmdb.mts` (`npm run refresh:tmdb`) already does all of the above for the mock movies in one call per movie (`/movie/{id}?append_to_response=images,videos,release_dates&include_image_language=en,null`) and writes `frontend/lib/tmdb-data.json`. The backend can port its picking rules to Python.
- The TMDb API key lives in the backend's `.env` (never committed, never sent to the browser).
- Attribution: TMDb's terms of use (not covered on the docs pages we read) should be checked; a footer credit like "Images from TMDB" is the safe default.
