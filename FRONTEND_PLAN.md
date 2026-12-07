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

## 2. Access model: open app with a "Get started" hero (H1)

There is no separate landing page. `/` is the home page and works for everyone.

- **Guests** see a hero (pitch + **Get started**) on top, then browsable movie rows. They can browse, search, open movie details, and see upcoming releases.
- **Saving and rating need an account.** A guest who clicks the bookmark or a star gets a sign-in popup. After signing up they return to the same page and the action is applied.
- **Signed-in users** don't see the hero. Home leads with **Recommended for you**.

## 3. Design rules

**Icon vs. text**

| Use | When | Examples |
|---|---|---|
| **Icon only** | The action is universal and the icon is unmistakable. Always add a tooltip + `aria-label`. | Bookmark (save), stars (rate), search, close (X), remove (trash) in lists, user avatar menu, show/hide password (eye) |
| **Text only** | Navigation, primary actions, anything where an icon would be a guess | Nav links (Home, Upcoming, Saved, Ratings), Get started, Sign up, Log in, Continue, Save changes, See all |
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

| Route | Page | Guest? | CRUD |
|---|---|---|---|
| `/` | Home | Yes (hero + rows) | R |
| `/recommendations` | Full recommendations grid + filters | No | R |
| `/movies/[id]` | Movie details | Yes (save/rate prompt sign-in) | R, C/U/D rating, C/D saved |
| `/upcoming` | Upcoming releases | Yes | R |
| `/search` | Search | Yes | R |
| `/saved` | Saved movies | Tab visible; shows sign-in gate | R, D |
| `/ratings` | Your ratings | Tab visible; shows sign-in gate | R, U, D |
| `/signup`, `/login` | Account | — | C user |
| `/onboarding` | Pick genres → rate a few movies | No | C preferences, C ratings |
| `/preferences` | Genres, countries, min rating, account | No | U preferences, D user |

**Sign-in gate:** the Saved and Ratings tabs are always in the navbar. When a guest opens one, the page shows a SignInGate in place of the content: icon, "Sign in to see your saved movies" (or "…your ratings"), one line on why ("Save movies now and come back to them anytime"), **Sign up** button and "Log in" link. After signing in they land back on that page. `/recommendations`, `/onboarding` and `/preferences` aren't linked for guests, so opening them directly shows the same gate.

### User flow

```
                 ┌──────────── Home (guest: hero + rows) ────────────┐
                 │        │            │             │               │
            Get started  Search     Movie details   Upcoming     Save / rate
                 │                       │                           │
                 ▼                       ▼                           ▼
              Sign up ──► Onboarding ──► Home (signed in) ◄── Sign-in popup
                          (genres,        │
                           rate a few)    ├─ Recommendations (filters)
                                          ├─ Saved (remove + undo)
                                          ├─ Your ratings (change / remove)
                                          └─ Preferences (update → new recs)
```

## 5. Shared components

| Component | What's on it | Notes |
|---|---|---|
| **Navbar** | Wordmark (links home) · Home · Upcoming · Saved · Ratings · search icon · right side | Guest right side: "Log in" text link + "Sign up" button. Signed-in right side: initials avatar → menu (Preferences, Log out). Saved and Ratings are always shown; guests get the sign-in gate. Search icon expands into an input in place. |
| **MovieCard** | 16:9 Thumbnail (TMDb backdrop + title logo, or text title) · `2024 · Sci-fi, Adventure` (or release date) · `★ 4` if you rated it | Netflix-style landscape. Hover (and keyboard focus) shows the IMDb score (top-left) and bookmark (top-right). If saved, the filled bookmark stays visible; if rated, your score shows read-only (rating happens on the details page). Whole card links to details. Falls back to the poster cropped to 16:9, then a placeholder. On desktop, resting on it for 0.4 s opens the HoverCard; touch screens keep the plain card. |
| **HoverCard** | Clip (still + title logo until it plays) · bookmark, chevron-down (→ details) · `2024 · 2h 46m · IMDb 8.5 · ★ 4.3 (128)` (upcoming: `Releases Mar 1, 2027`) · `Sci-fi • Adventure` | Netflix-style expanded card, ~1.45× the card's width, floating above the row (portal, so the row's scrolling can't clip it). Grows out of the card (scale, 400 ms ease-out) and shrinks back on close (300 ms); leaving mid-grow or returning mid-shrink turns around from where it is. Reduced motion just fades. Cards at the left/right edge of their row or grid grow inward; it always stays inside the window, below the navbar. While the clip loads, the still slowly zooms in (12 s push-in, off with reduced motion). The clip starts loading hidden 0.12 s into the hover and crossfades in over the still once YouTube's own overlay (title, pause button) has gone, about 4.6 s after it starts playing (5–6 s after the hover); the title logo and its shade fade out while it shows, and it fades out again whenever it pauses. Every hover replays from the start. It stops before the clip's end screen (the last 12% of the clip, at least 12 s and at most 25 s, and never after 2.5 minutes), and pauses while the tab is hidden. Plays with sound (if the browser allows), fading in over ~1 s once any other clip's sound has faded out, and has a mute button; clicking it opens details. Closes when the pointer leaves card and HoverCard, on scroll and on Escape. Mouse only (`(hover: hover)`); guests clicking save get the sign-in popup. No stars: rating is on the details page. |
| **MovieRow** | Heading · "See all" link · MovieCards | Scrolls sideways (240–290px cards); arrows on hover on desktop, swipe on touch. |
| **MovieGrid** | Responsive grid of MovieCards | 4 / 3 / 2 / 1 columns (landscape cards). |
| **DevAuthToggle** | "DEV · Sign in / Sign out" pill, bottom-right | Development builds only; flips the mock session between guest and signed in. |
| **StarRating** | 5 star icons | Hover previews, click sets. `sm` in onboarding, `md` on details and lists. Guests clicking it get the sign-in popup. |
| **RatingBadge** | Icon + number | Read-only. Variants: `IMDb 8.5`, `★ 4.3 (128)`. |
| **SaveButton** | Bookmark icon (outline / filled) | Icon-only on cards; icon + "Save"/"Saved" on details. |
| **GenreChip** | Pill, toggles on/off | Used in onboarding, preferences, filters. |
| **FilterBar** | Genre · Country · Min rating · Year dropdowns · "Clear" (only when a filter is set) | On `/recommendations` only. |
| **SignInGate** | In-page panel: icon · "Sign in to see your …" · one reason line · Sign up / Log in | Replaces the content of signed-in-only pages for guests. |
| **SignInPrompt** | Modal: "Sign in to rate *Title*" · Not now / Log in / Sign up | Remembers the pending action. |
| **Toast** | One line + optional Undo, bottom center, 5 s | "Removed from saved · Undo" |
| **EmptyState** | Icon · one line · one button | |
| **SkeletonCard** | Gray poster-shaped block | Loading placeholder |

## 6. Screen by screen

### Home `/`
**Guest**
- Hero: headline "Stop wasting nights on bad movies", one line under it, **Get started** button. Nothing else (no second button; people scroll).
- Row: **Trending this week** + See all → `/search?sort=trending`
- Row: **Coming soon** + See all → `/upcoming`

**Signed in**
- Row: **Recommended for you** + See all → `/recommendations`
- Row: **Trending this week**
- Row: **Coming soon in your genres** → `/upcoming`

**Both:** on desktop, resting on any card opens its HoverCard (clip, save, facts, genres; see §5).

**Banner clip (both):** on screens 768px and wider, the banner slide that's showing plays its clip behind the text, like Netflix's billboard. It starts loading 0.6 s after the slide comes into view and crossfades in over the backdrop once YouTube's overlay is gone (~5 s). It's muted by default and has its own sound button on the right, above the dots. While it plays, the label, facts and overview fold away and the title logo shrinks; they come back when it stops. It stops when you switch slides or scroll the banner more than halfway off screen, and it uses the same stop rules as the hover clip. While a hover card is open the banner clip fades out and pauses, so only one clip plays at a time; it resumes muted when the card closes, and never turns its sound back on by itself. Phones (poster banner) and reduced-motion users get the still only.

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
- Signed in: segmented toggle **Your genres | All** (guests see All, no toggle)
- Grid grouped by month headers ("January 2027")
- Cards show the release date under the title instead of the genre (always visible, since there's no IMDb score yet)

### Search `/search`
- Large input with search icon, autofocused, results update as you type (debounced 300 ms)
- Results: MovieGrid
- Before typing: Trending grid
- No results: "No movies match "xyz""

### Saved `/saved`
- Heading **Saved** + count, e.g. "Saved · 12"
- Sort dropdown: Date added / Release date / Title
- MovieGrid with filled bookmarks; clicking a bookmark removes the movie → Toast with Undo
- Empty: bookmark icon · "Save movies to watch later" · **Browse movies**

### Your ratings `/ratings`
- Heading **Your ratings** + count
- Sort dropdown: Recent / Highest / Lowest
- List rows (not cards): poster thumbnail · title + year · StarRating `md` (click to change in place) · review snippet (1 line, if any) · trash icon
- Trash → row disappears → Toast with Undo
- Empty: star icon · "Rate movies to get better picks" · **Browse movies**

### Sign up `/signup` and Log in `/login`
- Centered card, wordmark above
- Sign up fields: Username · Email · Password (eye icon to show/hide) · **Create account**
- Log in fields: Username or email · Password · **Log in**
- One line at the bottom linking to the other page ("Have an account? Log in")
- Errors appear under the field ("That username's taken")

### Onboarding `/onboarding`
- Step indicator: "1 of 2"
- **Step 1 — genres**: heading "What do you like to watch?", GenreChip grid, **Continue** (error if fewer than 3 picked)
- **Step 2 — rate a few**: heading "Rate movies you've seen", 10 popular posters each with StarRating `sm`, **Finish** button and "Skip" text link
- Finish → Home (signed in)
- Countries and min rating are left at defaults here and set later in Preferences, to keep sign-up short.

### Preferences `/preferences`
- **Genres**: GenreChip grid
- **Countries**: GenreChip-style pills for common countries
- **Minimum IMDb rating**: slider 0–9 with the value shown
- **Save changes** button → Toast "Preferences saved"
- **Account** section: username and email (read-only), **Log out**, "Delete account" (red text → confirm dialog, the one irreversible action in the app)

## 7. Rating system

**Behavior**
- A user gives a movie **1–5 stars** (whole stars), with an optional review (max 500 characters).
- Rating again **updates** it; "Remove" **deletes** it. One rating per user per movie.
- Each movie shows the **community average** and count next to its IMDb rating.
- Ratings feed the recommender: highly rated movies push similar genres up, 1–2 star movies push them down. Rated movies are excluded from recommendations.
- Ratings are optimistic: stars fill in instantly and roll back with an error toast if the request fails.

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
| POST | `/api/users` | Sign up `{username, email, password}` | — |
| POST | `/api/login` | Log in → `{user_id, username}` | — |
| DELETE | `/api/users/:id` | Delete account | ✓ |
| GET | `/api/genres` | All genres | — |
| GET | `/api/movies/trending?genre=&limit=` | Trending movies (guest home) | — |
| GET | `/api/movies/upcoming?genres=` | Upcoming releases | — |
| GET | `/api/movies/search?q=` | Search by title | — |
| GET | `/api/movies/:id` | Details (+ `avg_rating`, `rating_count`) | — |
| GET | `/api/movies/:id/similar` | "More like this" | — |
| GET / PUT | `/api/users/:id/preferences` | Read / update genres, countries, min rating | ✓ |
| GET | `/api/users/:id/recommendations?genre=&country=&min_rating=&year=` | Recommendations | ✓ |
| GET / POST | `/api/users/:id/saved` | List saved / save `{movie_id}` | ✓ |
| DELETE | `/api/users/:id/saved/:movie_id` | Remove saved movie | ✓ |
| GET | `/api/users/:id/ratings` | All my ratings | ✓ |
| PUT | `/api/users/:id/ratings/:movie_id` | Create or update `{rating, review}` | ✓ |
| DELETE | `/api/users/:id/ratings/:movie_id` | Remove rating | ✓ |

When a user is logged in, movie responses include `user_stars` and `is_saved`. Field names follow the backend (PR #1): `title`, `overview`, `user_stars`, `countries`.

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
  layout.tsx              root layout + Navbar + Toast host
  page.tsx                home (guest hero / signed-in rows)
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
  FilterBar.tsx  SignInGate.tsx  SignInPrompt.tsx  Toast.tsx  EmptyState.tsx  SkeletonCard.tsx
lib/
  api.ts                  every backend call lives here
  mock-data.ts            fake movies/genres until the backend is ready
  types.ts                Movie, Rating, User, Preferences
  auth-context.tsx        current user + pending action for SignInPrompt
```

## 10. Build order

1. **Scaffold**: Next.js + TS + Tailwind + lucide-react, layout, Navbar, mock data, `lib/api.ts`.
2. **Browse**: MovieCard, MovieRow, MovieGrid, RatingBadge, Home (guest), Movie details, Search, Upcoming.
3. **Accounts**: signup, login, auth context, SignInPrompt, onboarding.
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
