# Movie Recommender: front end

Next.js web app for the CS3200 movie recommender. Netflix-style: a featured banner with autoplaying clips, landscape movie cards that open a hover card with a clip, and a 1–5 star rating system with reviews. Signed-in only: log in or sign up with a username (no passwords), or pick a demo user on the login page.

Design decisions, every screen and the API the front end expects are in [`../FRONTEND_PLAN.md`](../FRONTEND_PLAN.md).

## Running it

Needs Node 22.18 or newer.

```bash
cd frontend
npm install
npm run dev        # http://localhost:3000
```

Until it's connected to the backend, the app runs on mock data (22 real movies). Sign-in is mocked too and kept in the browser's localStorage. In development, a **DEV** button in the bottom-right corner switches between signed in and signed out.

Other commands:

```bash
npm run build      # production build
npm run lint
npx tsc --noEmit   # type-check
```

## Mock data and TMDb

- `lib/mock-catalog.ts`: which movies exist, plus fields TMDb doesn't have (IMDb score, community ratings, hand-picked clips).
- `lib/tmdb-data.json`: everything from TMDb (title, dates, overview, poster, backdrop, title logo, YouTube clip). It's committed, so no API key is needed to run the app.
- `npm run refresh:tmdb` rebuilds that JSON from the TMDb API. It needs a free TMDb key in `frontend/.env.local`:

  ```
  TMDB_API_KEY=your_key_here
  ```

  `.env.local` is git-ignored. Never commit a key.

## Where things are

```
app/          pages (home, movie details, saved, ratings, login/signup)
components/   UI pieces (banner, rows, cards, hover card, clip player, navbar, star rating)
lib/          types, mock data, mock API (lib/api.ts), session, image URLs
scripts/      refresh-tmdb.mts
docs/demo/    screen recordings
```

`lib/api.ts` is the only place that fetches data. Connecting the backend means swapping its mock functions for real `fetch` calls.

This product uses the TMDB API but is not endorsed or certified by TMDB.
