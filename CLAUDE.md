# CLAUDE.md: Movie Recommender (CS3200 databases project)

A movie recommender built for a databases course; the MySQL database is the graded focus. This repo holds the
Python backend: a FastAPI server, all database access, the recommendation engine, and the data and setup scripts.
The Next.js (React, runs in the browser) frontend lives in `frontend/`, built by a teammate and merged through
their own pull requests; their design notes and screens are in `FRONTEND_PLAN.md`.

Every feature traces back to a use case from the approved proposal:

1. Fill out preferences (favorite genres, countries, minimum rating, the streaming services you have, and movies you
   loved, picked during onboarding)
2. Save and delete recommendations for future reference (save = add to the saved list, the frontend's
   "watchlist"; delete = dismiss, which can be undone). Movies can also be marked watched.
3. Filter movies based on preferences (browse filters and personalized recommendations)
4. Get information on when new suggested movies are released (upcoming list)

## Scope: what you may touch

- **Yours:** `movierec/` (API, services, engine), `scripts/`, `tests/`, `README.md`, `requirements.txt`,
  `config.example.ini`, `.gitignore`.
- **Never edit `frontend/` or `FRONTEND_PLAN.md`.** The frontend teammate owns them and changes them through
  their own pull requests. If the frontend needs something, change the backend and the API contract below, and
  call out the change in your summary so it can be passed on.
- **`db/` is designed by the team.** Read it to learn the real table, view and procedure names, and use those.
  Names in this file are placeholders until `db/` exists. Don't edit `db/` unless asked; if a feature needs a
  schema change, propose the SQL instead of applying it.
- **`engine-rs/`** (optional Rust accelerator): only if asked.

## Hard constraints

- The submission is a zip of this repo. It must run on a grader's machine with Python 3.12 or 3.13, MySQL 8.x and
  internet access for `pip`, plus whatever the frontend needs. Nothing may require an API key, a Rust toolchain or
  manual SQL to run.
- All SQL is hand-written and parameterized. No ORM, no query builder (see SQL rules).
- **Real logins (decided 2026-12-07, replacing the earlier username-only "pseudo login"), to support
  onboarding.** Passwords are hashed with argon2id (`movierec/auth.py`, `argon2-cffi`); only the hash is stored.
  Logins are random bearer tokens whose SHA-256 is stored in `user_session`. Never store, log or return a password
  or a raw token server-side. See "Users".
- The database is filled from a TMDb snapshot plus **fake users and reviews** (see Seed data).

## Architecture

```
frontend/  Next.js app in the browser (teammate's), npm run dev on port 3000
    |  HTTP + JSON to http://localhost:8000/api/...; every call goes through frontend/lib/api.ts,
    |  which sends the login token as `Authorization: Bearer <token>`
    v
movierec/api       FastAPI: routing, validation, JSON shapes only; api/deps.py checks the token
    |
movierec/services  every SQL statement lives here (plus the team's views/procedures in db/)
    |  PyMySQL, one connection per request
    v
MySQL 8.4, local   built by scripts/setup_db.py from db/ + data/

movierec/engine    NumPy recommendation engine, runs inside the API process; catalog cached in cache/
scripts/import_tmdb.py   team only, run once: TMDb API -> data/*.csv.gz snapshot
```

The API exists because a browser app can't safely hold database credentials, so the API is the only database
client.

**MySQL is required.** Every service runs SQL. Without `config.ini`, endpoints that need the database return 503
"Database not set up" and `/api/health` reports `"db": false`. Every movie list goes through one query,
`services/cards.py` (`CARD_SELECT`): it joins genre and country names, the community rating and the user's own
rating, saved and watched rows and `is_released`, and callers append their JOINs, WHERE, ORDER BY and LIMIT.

**Who is logged in.** `api/deps.py` turns the bearer token into the user: `MaybeMe` (guest or user, for movie
endpoints), `Me` (must be logged in) and `UserId` (the `{user_id}` in the path must be the logged-in user, else
403). Every `/api/users/{user_id}/...` endpoint takes `UserId`. Services raise `Unauthorized` (401), `Forbidden`
(403), `NotFound` (404) or `Conflict` (409) from `services/__init__.py`; one `ServiceError` handler in
`api/main.py` turns them into `{"detail": ...}`.

## Repo layout

```
movie-recommender/
├── CLAUDE.md
├── movierec/
│   ├── __main__.py            # python -m movierec: runs uvicorn with host/port from config.ini
│   ├── config.py              # reads config.ini
│   ├── db.py                  # connect() and the get_db() FastAPI dependency
│   ├── auth.py                # argon2id password hashing, login tokens and their SHA-256 hashes
│   ├── api/                   # main.py (app, CORS, error handlers), deps.py (who is logged in), routers
│   ├── services/              # users, catalog, prefs, providers, ratings, saved, watched, recs, cards: all SQL
│   └── engine/                # recommendation engine (NumPy)
├── frontend/                  # Next.js app, the frontend teammate's. DO NOT EDIT
├── FRONTEND_PLAN.md           # the frontend teammate's plan (screens, API wishes, image rules). DO NOT EDIT
├── db/                        # team-owned SQL: 01_schema.sql, 02_views_procs.sql
├── data/                      # TMDb snapshot (*.csv.gz + SNAPSHOT.md), loaded by setup
├── scripts/                   # setup_db.py, seed_fake_users.py, import_tmdb.py, import_providers.py,
│                              # export_snapshot.py, make_zip.py
├── tests/
├── engine-rs/                 # optional Rust accelerator, source only
├── config.example.ini
├── requirements.txt
└── README.md                  # instructions for graders
```

`engine_prototype.py` (the team's reference implementation of the engine) is kept locally and not committed; the
engine in `movierec/engine/` was checked against it and gives identical picks.

## Commands

`export_snapshot.py` and `make_zip.py` are still planned; create them as specified in this file.

```bash
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt   # fastapi[standard], PyMySQL[rsa], argon2-cffi, numpy, requests, python-dotenv, pytest
python scripts/setup_db.py        # build MySQL from db/ + data/, seed fake users, write config.ini
python -m movierec                # API on port 8000; interactive docs at http://localhost:8000/docs
pytest                            # runs against the movie_rec_test database
python scripts/seed_fake_users.py --reset   # regenerate the fake users and reviews
python scripts/import_tmdb.py     # team only; needs TMDB_TOKEN in .env
python scripts/import_providers.py # team only; streaming services for the snapshot's movies
python scripts/export_snapshot.py # team only; writes data/*.csv.gz
python scripts/make_zip.py        # build the submission zip
cd frontend && npm install && npm run dev   # the frontend, http://localhost:3000
```

`PyMySQL[rsa]` pulls in `cryptography`, which MySQL 8's default login method (`caching_sha2_password`) needs.
`argon2-cffi` hashes the users' passwords.

## Configuration

- `config.ini` (written by `setup_db.py`, gitignored): `[mysql]` host, port, user = `movie_app`, password,
  database = `movie_rec`; `[api]` host = `0.0.0.0`, port = `8000`.
- `.env` (team only, gitignored): `TMDB_TOKEN`, and later `OMDB_KEY` (see "OMDb enrichment").
- Commit `config.example.ini` with the same keys and no real values.
- `.gitignore`: `.venv/`, `__pycache__/`, `config.ini`, `.env`, `cache/`, `engine-rs/target/`, `node_modules/`.

## Data model the backend expects

Placeholder names; the team's `db/` wins wherever it differs.

- `users(user_id PK, username UNIQUE, password_hash VARCHAR(255) NOT NULL, min_rating NULL CHECK 0-10,
  taste_changed_at DATETIME(6) NULL, created_at)`: `password_hash` is the argon2id string (settings and salt included); the minimum-rating preference
  lives here
- `user_session(token_hash CHAR(64) PK, user_id, created_at, expires_at)`: one row per login, 30 days; the
  SHA-256 of the token, never the token
- `movie(movie_id PK = TMDb id, title, original_title, original_language, overview, release_date NULL, runtime_min
  NULL, popularity, vote_average, vote_count, poster_path, backdrop_path, logo_path, video_key, adult)`. Image
  fields are TMDb paths, not URLs. OMDb adds `imdb_id, imdb_rating, age_rating, awards` (NULL unless enriched).
- `genre(genre_id PK, name)`, `movie_genre(movie_id, genre_id)` with PK on both. Names as the frontend shows them:
  TMDb's "Science Fiction" is stored as "Sci-fi" and "TV Movie" is left out (18 genres).
- `country(code PK, name)`, `movie_country(movie_id, code)` with PK on both
- `provider(provider_id PK = TMDb id, name, logo_path)` (streaming services) and `movie_provider(movie_id,
  provider_id, region)` with PK on all three: subscription streaming only (TMDb's `flatrate`, not rent or buy),
  'US' rows only for now (`services/providers.py` `REGION`); region is in the key so more can be added later.
  Filled by `scripts/import_providers.py`; ad tiers ("Netflix Standard with Ads") are stored as the main service
- `rating(user_id, movie_id, rating CHECK 1-5, review VARCHAR(500) NULL, created_at, updated_at)`, PK
  `(user_id, movie_id)` (the shape `FRONTEND_PLAN.md` proposes)
- `saved(user_id, movie_id, saved_at)`, PK `(user_id, movie_id)`: the frontend's "watchlist"
- `watched(user_id, movie_id, watched_at)`, PK `(user_id, movie_id)`. Triggers keep it in step: a rating or an
  onboarding pick marks the movie watched, marking it watched takes it off `saved`, and un-watching deletes the
  rating. Watching an unreleased movie fails with 1644 (400). `sp_mark_watched(user_id, movie_id)` is idempotent.
- `user_genre_pref(user_id, genre_id)`, `user_country_pref(user_id, code)`, `user_provider_pref(user_id,
  provider_id)`, `user_movie_pref(user_id, movie_id)`
  (movies picked as liked, e.g. during onboarding: liked but unrated)
- `db/02_views_procs.sql`: `sp_check_released(movie_id, message)`, called by the `rating_released_insert` /
  `_update` triggers and `movie_pref_released_insert`, so rating or picking an unreleased movie fails with
  1644 (400). It also has `sp_touch_taste(user_id)` and AFTER INSERT/UPDATE/DELETE triggers on `rating`,
  `saved` and the four `user_*_pref` tables, plus a BEFORE UPDATE trigger on `users.min_rating`, that stamp
  `users.taste_changed_at` whenever what the engine sees about a user changes
- `recommendation_run(run_id PK, user_id, created_at DATETIME(6), params TEXT)`: `params` is JSON written by the service:
  `{"engine": the EngineConfig values and M, "filters": the request's filters, "tastes": [{taste_no, label,
  because (movie ids)}]}`. The schema has no columns for labels, so they live here; titles are looked up on read.
- `recommendation.rank` runs 1..n across the whole run, in pick order (by taste, then score).
- `recommendation(run_id, movie_id, rank, score, taste_no, dismissed)`, PK `(run_id, movie_id)`
- Every table that references `users` uses `ON DELETE CASCADE`, so deleting an account removes the user's data.
- `dataset_meta(name PK, value)`: the importer records the snapshot version here
- Browse is a parameterized `SELECT` in `services/catalog.py` where each filter is `(%s IS NULL OR ...)`, the
  contract a future `sp_filter_movies(genre_id, country, min_rating, year_from, year_to, limit, offset)` would have.

## SQL rules

- **Push work into SQL.** This is a databases course and SQL complexity is graded: anything that can reasonably be
  a query (joins, aggregation, filtering, exclusions, sorting, paging, building card fields) should be SQL, a view
  or a procedure, not Python. Python is for what SQL can't do well (the NumPy scoring, shaping JSON).
- Every query is plain SQL written by hand. Short statements are strings in `movierec/services/`; larger logic
  lives in the team's views and stored procedures in `db/`, called by name.
- **Parameterize every value:** `cur.execute("SELECT ... WHERE movie_id = %s", (movie_id,))`. Never put values
  into SQL with f-strings, `+` or `%` formatting. `%s` is PyMySQL's placeholder, not Python formatting. For
  `LIKE`, the wildcards go in the value: `(f"%{text}%",)`.
- **Identifiers can't be parameters.** Sort columns and directions come from a fixed whitelist dict in code,
  never straight from the request.
- **Connections:** `db.connect()` is a context manager (DictCursor, utf8mb4). `db.get_db()` is the FastAPI
  dependency that yields one connection per request. Never share a connection between threads.
- **Writes** call `conn.commit()` before returning; anything that fails before the commit rolls back when the
  connection closes. Multi-statement changes (replacing preferences = DELETE then INSERT) commit once at the end.
- **Upserts:** use `INSERT ... ON DUPLICATE KEY UPDATE` with the row-alias form
  (`... VALUES (%s, %s, %s) AS new ON DUPLICATE KEY UPDATE rating = new.rating`); `VALUES()` there is deprecated in
  MySQL 8. Don't use `INSERT IGNORE`, which also hides foreign-key errors.
- **Procedures:** `cur.callproc(name, args)`, then `cur.fetchall()`.
- **Endpoints that touch MySQL are plain `def`, not `async def`:** PyMySQL blocks, and FastAPI runs `def`
  endpoints in a thread pool.
- **One exception handler** for `pymysql.MySQLError` in `api/main.py`, keyed on `exc.args[0]`:

| MySQL error | Typical cause | HTTP response |
| --- | --- | --- |
| 1062 duplicate entry | A repeated insert | 409, or success where the endpoint is idempotent |
| 1452 or 1216 foreign key fails | Unknown movie or user id (`movie_app` gets 1216, which hides the key details) | 404 |
| 3819 CHECK constraint fails | A value out of range (normally caught by the API's validation first) | 400 |
| 1644 from `SIGNAL SQLSTATE '45000'` | A procedure rejected the input | 400 with the procedure's message |
| 2003 can't connect | MySQL isn't running | 503 "Database unavailable" |
| Anything else | A bug | 500; log the details, never return SQL |

- Login errors aren't MySQL errors: a missing, unknown or expired token or a wrong password is 401 (with
  `WWW-Authenticate: Bearer`), another user's `{user_id}` is 403. Both come from the `ServiceError` handler.
- **Paging:** `limit` at most 50 (`Query(20, ge=1, le=50)`) plus `offset`; every `ORDER BY` ends with a unique key
  (`ORDER BY popularity DESC, movie_id`) so pages never shuffle.

## Database setup (`scripts/setup_db.py`)

1. Prompt for a MySQL admin login with `getpass`; never save it.
2. Run in this order: `db/01_schema.sql`, then load `data/*.csv.gz`, then `db/02_views_procs.sql` (views,
   procedures and triggers come after the bulk load so triggers don't fire during it), then seed the fake users
   (same code as `seed_fake_users.py`) unless `--no-seed`.
3. Create `movie_app` with `CREATE USER IF NOT EXISTS` followed by `ALTER USER`, granting only
   `SELECT, INSERT, UPDATE, DELETE, EXECUTE` on the database. Host `'localhost'`, or `'%'` with `--docker`. The
   password is reused from `config.ini` when there is one (so building the test database doesn't break the app's
   login), otherwise a new random one.
4. Write `config.ini` and print the next command. A `--sample` run leaves an existing `config.ini` pointing at the
   app's database.

- Flags: `--reset` (drop without asking), `--database NAME`, `--no-seed`, `--sample` (300 released + 30 upcoming movies, used
  for the test database; its snapshot version gets a `-sample` suffix so the catalog cache never mixes the two),
  `--host`, `--port`, `--docker`. If the database exists and `--reset` wasn't given, ask before dropping it.
- `scripts/load_data.py` (the teammate's loader, CSVs only) is superseded by `setup_db.py`.
- Load the CSVs with `csv` + `gzip` and `executemany` in batches of 5,000 (PyMySQL turns these into multi-row
  INSERTs). Don't use `LOAD DATA LOCAL INFILE`: MySQL 8 servers disable it by default.
- The `.sql` files may use `DELIMITER`, which is a mysql-client command, not SQL. Run them with this (tested):

```python
def run_sql_file(conn, path):
    """Run a .sql file that may use DELIMITER (a mysql-client command, not SQL)."""
    delimiter, buf = ";", []
    with open(path, encoding="utf-8") as f:
        for line in f:
            if line.strip().upper().startswith("DELIMITER "):
                delimiter = line.split()[1]
                continue
            buf.append(line)
            if line.rstrip().endswith(delimiter):
                stmt = "".join(buf).rstrip()[: -len(delimiter)].strip()
                if stmt:
                    with conn.cursor() as cur:
                        cur.execute(stmt)
                buf = []
    conn.commit()
```

## Users: passwords and login tokens

- `POST /api/users` with `{username, password}` signs up and comes back logged in: 201 `{user_id, username, token}`,
  409 if the name is taken. Usernames are 3-30 characters (letters, digits, underscore), unique in any case;
  passwords 8-128 characters.
- `POST /api/login` with `{username, password}` returns `{user_id, username, token}`. A wrong password and an
  unknown username get the same 401 "Invalid username or password", and both take as long (a dummy hash is checked).
- The client sends `Authorization: Bearer <token>` on every request. `GET /api/me` returns the user behind it (to
  restore a login on reload); `POST /api/logout` ends that one login. Logins expire after 30 days.
- `/api/users/{user_id}/...` endpoints need the token of that user: none, unknown or expired gives 401, another
  user's id gives 403. `DELETE /api/users/{user_id}` deletes the account with everything it owns, logins included.
- `GET /api/users` lists only the seeded demo accounts (`DEMO_USERNAMES` in `services/users.py`), for the
  login page's one-click buttons; real accounts are never listed.
- After a successful login, a hash made with older argon2 settings is re-hashed (`auth.needs_rehash`).

## Seed data: fake users and reviews

The database will be filled with fake users and reviews, so the engine has data and demos look realistic.
`scripts/seed_fake_users.py` (also run by `setup_db.py`, which passes its own connection to `seed()`). Run on its
own, it logs in as `movie_app` from `config.ini`; `--database NAME` seeds another database, `--reset` recreates.

- **Deterministic:** a fixed random seed, so every run produces the same users and reviews (timestamps count back
  from today). Taste pools come from SQL (relational division: movies having every genre of the taste); tastes
  with fewer than 25 recognizable movies aren't handed out, so every user gets 20-60 ratings.
- **Logins:** every fake user's password is `demo-password` (`DEMO_PASSWORD`), hashed once and shared.
- **Identifiable:** usernames start with `fake_`. `--reset` deletes those users, and through the cascades their
  ratings, saved and watched movies, preferences, runs and logins, then recreates them.
- **About 50 users**, each with 1-3 tastes (genre combinations) and 20-60 ratings: mostly 4-5 stars on movies that
  match their tastes, a few 3 stars, and some 1-2 stars on genres they avoid.
- **Recognizable movies only:** rate movies with `vote_count >= 200` so demo lists look real.
- **Saved movies and preferences:** 5-15 unrated saved movies from their tastes; favorite genres = their tastes;
  some users also get countries and a minimum rating.
- **Review text** is optional, short and template-based to match the stars; the engine ignores text.
- `updated_at` values are spread over the past year.
- **Named demo users** with obvious tastes: `fake_horror_romance` (two separate tastes), `fake_scifi_fan` (one
  taste) and `fake_new_user` (favorite genres only, no ratings: the cold start). These three are
  `DEMO_USERNAMES` in `services/users.py`, the only accounts `GET /api/users` lists (the login page's demo
  buttons).

## API contract (shared with the frontend teammate)

The frontend is built against this section; it follows `FRONTEND_PLAN.md` section 8 and `frontend/lib/types.ts`.
Keep paths and shapes stable; if one must change, update this section first and call out the change in your
summary. FastAPI serves the live schema at `http://localhost:8000/docs` and `/openapi.json`.

- Every path starts with `/api`. JSON with snake_case keys, dates as `YYYY-MM-DD`, timestamps as ISO 8601
  (`2026-12-05T16:51:29`), errors as `{"detail": "..."}`; invalid input gets FastAPI's 422.
- CORS allows all origins (the frontend runs on port 3000); logins use a header, not cookies, so no credentials
  mode is needed. The API binds to `0.0.0.0`.
- Movie endpoints are open to guests. With a valid `Authorization` header, `user_stars` and `is_saved` are filled
  in for that user; without one they are null and false. A token that is sent but invalid or expired gets 401.
- Genre filters take genre **names** (any case), the way the frontend shows them; an unknown name returns 404.

Shapes:

- `Movie`: `movie_id, tmdb_id` (same as `movie_id`), `title, release_date` (or null), `runtime_min, overview,
  genres` (names), `countries` (names), `providers` (names of the US streaming services that carry it), `poster_path, backdrop_path, logo_path` (TMDb paths; the frontend builds
  URLs and picks sizes), `video_key` (YouTube key), `vote_average, vote_count` (TMDb), `imdb_rating, age_rating,
  awards` (OMDb; null unless enriched), `avg_rating` (our users' 1-5 average, or null) and `rating_count`,
  `user_stars` (int or null), `is_saved`, `is_watched` (bool), `is_released` (release date today or earlier, by
  MySQL's `CURDATE()`, so the frontend never compares dates itself). Nullable fields are null when unknown.
- `Preferences`: `genre_ids` (ints), `country_codes` (ISO 3166-1), `movie_ids` (liked movies, at most 50; the
  onboarding picks), `provider_ids` (streaming services, from `GET /api/providers`), `min_rating` (0-10 or null). Onboarding is one `PUT` of all of them: one transaction, an
  unknown id gives 404 and an unreleased movie 400, and either leaves the old preferences in place.
- `Rating`: `movie_id, rating` (1-5), `review` (max 500 characters, or null), `updated_at`.
- `Recommendations`: `run_id, created_at, on_my_services` (bool: the run only has movies on the user's
  streaming services), `tastes: [{taste_no, label, because: [titles], movies: [Movie + score]}]`.
  The frontend shows each taste as a "Because you liked X" row.

| Method and path | Input | Returns | Use case |
| --- | --- | --- | --- |
| `GET /api/health` | | `{"api": "ok", "db": true}` | |
| `POST /api/users` | `{username, password}` | 201 `{user_id, username, token}`; 409 if taken | Sign up |
| `POST /api/login` | `{username, password}` | `{user_id, username, token}`; 401 if wrong | Log in |
| `POST /api/logout` | token | 204 | Log out |
| `GET /api/me` | token | `{user_id, username}` | Restore login |
| `GET /api/users` | | `[{user_id, username}]`, demo accounts only | Demo login |
| `DELETE /api/users/{user_id}` | token | 204 | Delete account |
| `GET /api/genres` | | `[{genre_id, name}]` | 1 |
| `GET /api/countries` | | `[{code, name}]` | 1 |
| `GET /api/providers` | | `[{provider_id, name, logo_path, movie_count}]`, services with movies, most first | 1 |
| `GET /api/users/{user_id}/preferences` | | `Preferences` | 1 |
| `PUT /api/users/{user_id}/preferences` | `Preferences` | `Preferences` | 1 |
| `GET /api/movies` | `q, genre_id, country, min_rating, year_from, year_to, provider_id, on_my_services, sort, limit, offset` | `{items: [Movie], next_offset}` | 3 |
| `GET /api/movies/trending` | `genre, limit` (20) | `[Movie]`, released, most popular first | Guest home |
| `GET /api/movies/upcoming` | `genres` (comma-separated), `limit` (20) | `[Movie]`, soonest first | 4 (guests) |
| `GET /api/movies/search` | `q` (required), `limit` (20) | `[Movie]`, title match, most popular first | 3 |
| `GET /api/movies/{movie_id}` | | `Movie` | 3 |
| `GET /api/movies/{movie_id}/similar` | `limit` (6) | `[Movie]`, most shared genres first | 3 |
| `GET /api/users/{user_id}/ratings` | | `[Movie + Rating]`, newest first | Reviews |
| `PUT /api/users/{user_id}/ratings/{movie_id}` | `{rating, review}` | `Rating`; 400 if not released yet | Reviews |
| `DELETE /api/users/{user_id}/ratings/{movie_id}` | | 204 | Reviews |
| `GET /api/users/{user_id}/saved` | | `[Movie]`, newest first | 2 |
| `POST /api/users/{user_id}/saved` | `{movie_id}` | 204, idempotent | 2 (save) |
| `DELETE /api/users/{user_id}/saved/{movie_id}` | | 204 | 2 |
| `GET /api/users/{user_id}/watched` | | `[Movie]`, newest first | Reviews |
| `PUT /api/users/{user_id}/watched/{movie_id}` | | 204, idempotent; leaves the watchlist; 400 if not out yet | Reviews |
| `DELETE /api/users/{user_id}/watched/{movie_id}` | | 204; the rating goes too | Reviews |
| `GET /api/users/{user_id}/recommendations` | `genre, country, min_rating, year, any_service` | `Recommendations`: latest run, or a fresh one if there is none or the user's taste changed since; any filter makes a fresh run | 3 |
| `POST /api/users/{user_id}/recommendations` | same filters | `Recommendations`: a fresh run | 3 |
| `POST /api/users/{user_id}/recommendations/{movie_id}/dismiss` | | 204 | 2 (delete) |
| `DELETE /api/users/{user_id}/recommendations/{movie_id}/dismiss` | | 204, undoes a dismissal | 2 |
| `GET /api/users/{user_id}/upcoming` | `limit` (20) | `[Movie]` picked by the engine, soonest first; not saved | 4 |

- `limit` is 1-50 everywhere. `sort` is `popularity` (default), `rating`, `release_date` or `title`, mapped through
  the whitelist. `next_offset` is null on the last page.
- Recommendation filters: `genre` and `year` narrow the candidates; `country` and `min_rating` replace the user's
  saved preference for that run.
- Streaming services: a user who picked services only gets recommendations on them (`on_my_services: true`);
  `any_service=true` lifts that for one run (it counts as a filter, so GET makes a fresh run). Users with no
  services aren't filtered. Upcoming lists ignore services (unreleased movies aren't streaming yet). Browse:
  `provider_id` keeps one service's movies; `on_my_services=true` keeps the logged-in user's (401 for guests, an
  empty page if they picked none).
- The frontend can always use `GET`: it stays current after ratings, saves and preference changes (the
  `taste_changed_at` triggers), and page views alone add no rows. `POST` forces a fresh run.

## Recommendation engine (`movierec/engine/`)

The team's `engine_prototype.py` (local, not committed) implements this spec; the engine matches its behavior.

**1. Signals.** Each rated, liked or saved movie becomes a weight between -1 and +1; for ratings,
`w = (stars - 3) / 2`. Watched movies without a rating are no signal, only an exclusion.

| Signal | Weight | Goes to |
| --- | --- | --- |
| 5 / 4 stars | +1.0 / +0.5 | Taste vectors |
| 3 stars | 0 | Ignored |
| 2 / 1 stars | -0.5 / -1.0 | The dislike vector |
| Liked (onboarding pick), unrated | +1.0 | Taste vectors; a rating replaces it. Two similar picks make a taste |
| Saved, unrated | +0.5 | Taste vectors; a rating or a like replaces it |
| Favorite genre from preferences | +1.5 each, as a one-hot vector | Taste vectors, only while the user has fewer than 10 ratings |
| Watched, unrated | none | Excluded from candidates |
| Dismissed recommendation | none | Excluded from candidates |

**2. Movie vectors.** One vector per movie with a number per genre (18), built from `movie_genre`: multi-hot,
times IDF, scaled to length 1. `idf_g = ln((1 + N) / (1 + df_g)) + 1`, where N = movies with at least one genre and
df_g = movies with genre g. Stack them as a float32 matrix `X` (movies x genres); row i belongs to `movie_ids[i]`.
Movies with no genres get a zero row and are never recommended.

**3. Taste vectors (several per user).** Positive signals only:

1. Sort by weight, strongest first, ties by key (favorite genres before movies, then by id), so runs are
   deterministic.
2. Compare each signal with every existing taste by cosine similarity. If the best match is at least tau = 0.5,
   add `w * x` to that taste; otherwise start a new taste.
3. Merge the first pair of tastes found whose vectors have cosine >= tau; repeat until none merge.
4. Keep tastes with total weight >= 1.5, at most the 5 heaviest. If none qualifies, keep the heaviest.

Tastes merge by direction only, never by weight, so divergent tastes (horror and romance) are never averaged.

**4. Dislike vector.** The sum of `|w| * x` over the negative signals.

**5. Scores.** `S = X @ T.T`, where T stacks the unit-length taste vectors (result: movies x tastes). Final score
for taste k: `s_k = cos(t_k, x) - beta * max(0, cos(d, x)) + lam * q`, with beta = 0.5 and lam = 0.15. Quality
`q = WR / 10`, where `WR = v/(v+M) * R + M/(v+M) * C`: R = vote_average, v = vote_count, C = mean vote_average
over voted movies, M = the 80th percentile of vote_count.

**6. Candidates.** Boolean NumPy masks over the cached catalog; the user's exclusions are read fresh from MySQL.
Not rated, liked, saved, watched or dismissed by the user (dismissals across all their runs); vote_count >= 20; not adult;
has genres; vote_average >= the user's minimum rating if set; origin country among the user's countries if set;
on one of the user's streaming services if they picked any (the ids come fresh from MySQL,
`providers.on_my_services`, not from the cache), unless the request says `any_service`; the request's genre and
year filters if given. A taste only claims movies with `cos(t_k, x) >= 0.2`.

**7. Filling 100 slots.**

- Each taste gets an equal share of the slots; the remainder goes one slot each to the heaviest tastes.
- The heaviest taste picks first, using `argpartition` and then sorting only the picks. Picked movies leave the
  pool, so no movie appears twice.
- Slots a taste can't fill go to the heaviest tastes that still have eligible movies.
- **Labels:** the genres carrying at least 50% of the taste's largest weight, at most 3 (e.g.
  "Horror · Sci-fi").
- **Explanations:** `because` lists the taste's two heaviest member movies.
- **Saving:** in one transaction, write a `recommendation_run` row (user, created_at, params JSON) plus up to
  100 `recommendation` rows.

**8. Variants.**

- **Cold start:** with no ratings, the favorite-genre signals drive the tastes. With no input at all, return the
  top movies by q.
- **Upcoming:** the same pipeline restricted to `release_date > CURDATE()`, `limit` picks (20), sorted by date.
  The vote, minimum-rating and streaming filters don't apply (unreleased movies have almost no votes and aren't
  streaming). Computed on every call
  and **never saved**, so page views don't add rows.
- **Save** adds the movie to the saved list, which feeds back as +0.5.
- **Like** (an onboarding pick, `user_movie_pref`) feeds back as +1.0 until the movie is rated.
- **Watched** movies are never recommended (upcoming movies can't be watched yet).
- **Dismiss** sets `recommendation.dismissed = 1` in all the user's runs; un-dismiss sets it back to 0. Neither
  touches `taste_changed_at` (the rendered run already hides dismissed rows), so the current run stays put.

**9. Catalog cache.** Load `movie_genre`, `movie_country` and the movie columns (vote_average, vote_count,
release_date, adult, popularity) once at API startup in FastAPI's lifespan. Cache the arrays in
`cache/catalog.npz`, keyed by the snapshot version in `dataset_meta`, and rebuild when the version changes. The
MySQL fetch is the slow step, not the scoring.

**10. Config.** Every knob lives in one `EngineConfig` dataclass. Store the values each run used in
`recommendation_run.params`.

| Parameter | Default |
| --- | --- |
| `tau` (merge threshold) | 0.5 |
| `min_taste_weight` | 1.5 |
| `max_tastes` | 5 |
| `slots` | 100 |
| `min_similarity` | 0.2 |
| `beta` (dislike penalty) | 0.5 |
| `lam` (quality weight) | 0.15 |
| `M` (votes for full credibility) | 80th percentile of vote_count |
| `min_votes` | 20 |
| `liked_weight` | 1.0 |
| `saved_weight` | 0.5 |
| `pref_weight` / `pref_until_ratings` | 1.5 / 10 |

**11. Performance.** On a synthetic 200,000-movie catalog, the prototype runs a full recommendation in about
10-15 ms on one CPU core. Building the matrix takes 40-60 ms once the rows are fetched. NumPy is enough.

Rust (`engine-rs/`, PyO3 + maturin) is optional. If built, it must:

- have the same signature as the NumPy kernel;
- be imported with an `ImportError` fallback to NumPy;
- pass a parity test against the NumPy version;
- never be required to run the app.

**12. Engine tests** (no MySQL needed):

- One taste: 10 Horror films at 5 stars give one taste, and every pick has Horror.
- Two divergent tastes: 10 Horror and 10 Romance films at 5 stars give two tastes, a 50/50 split and no hybrids at
  the top.
- Movies resembling disliked genre pairings rank lower than without the dislikes.
- Rated, liked, saved, watched and dismissed movies are never recommended; no movie appears twice.
- Liked movies alone make tastes; a rating replaces a like.
- The same inputs give the same output.
- 3 favorite genres and no ratings give 3 tastes (34/33/33); after 10 ratings the favorites stop counting.
- Narrow filters move leftover slots to other tastes without errors.
- A full run takes under 100 ms once the catalog is cached.

## TMDb import (`scripts/import_tmdb.py`, run once by the team)

- `TMDB_TOKEN` lives only in `.env`, never in the repo or the zip.
- **Lookups:** `/genre/movie/list` (19 genres; 18 kept, see Genre names) and `/configuration/countries`.
- **Slicing:** `/discover/movie` returns 20 movies a page and stops at page 500, so 10,000 results per query.
  Slice by `primary_release_date.gte` / `.lte`, halving any range whose `total_results` exceeds 10,000.
- **Filters:** `include_adult=false` and a `vote_count.gte` floor, tuned with one probe request so the catalog
  lands near 200,000 movies.
- **Countries:** discover results carry `genre_ids` but no countries. A second pass per country code using
  `with_origin_country` fills `movie_country`.
- **Rate limit:** TMDb's limit is around 40 requests per second. Throttle to about 30, back off on 429, and
  checkpoint finished slices so a crash resumes. Budget: about 20,000 requests, roughly 11 minutes.
- **Cleaning:** an empty `release_date` becomes NULL; dedupe by TMDb id; upsert so reruns refresh.
- **Fields to keep:** id, title, original_title, original_language, overview, release_date, popularity,
  vote_average, vote_count, poster_path, adult, genre_ids.
- **Per-movie details** (what discover doesn't return): `runtime_min`, `backdrop_path`, `logo_path` and
  `video_key` come from one call per movie,
  `/movie/{id}?append_to_response=images,videos,release_dates&include_image_language=en,null`. Port the picking
  rules from `frontend/scripts/refresh-tmdb.mts`: a backdrop without text, the English PNG logo, and an
  embeddable YouTube clip (official clip, else official trailer, else any trailer). How many movies get this pass
  is an open decision (see below).
- **Genre names:** store "Science Fiction" as "Sci-fi" and drop "TV Movie", as the frontend does.
- **Export:** `scripts/export_snapshot.py` writes `data/*.csv.gz` and `data/SNAPSHOT.md` (pull date, filters, row
  counts, TMDB credit), and sets the version in `dataset_meta`. If the zip gets too big, drop overviews or raise
  the vote floor.
- **Attribution:** the frontend must show TMDB's approved logo and "This product uses the TMDB API but is not
  endorsed or certified by TMDB." on an About or Credits screen; tell the frontend teammate. Repeat it in the README.
  Streaming data (watch providers) comes from JustWatch through TMDb, which requires crediting JustWatch wherever
  services are shown ("Streaming data by JustWatch").

## Streaming services (`scripts/import_providers.py`, run by the team)

- Reads the movie ids in `data/movie.csv.gz` and asks `/movie/{id}/watch/providers` for each (about 2,200
  requests, 1.5 minutes), plus `/watch/providers/movie?watch_region=` for names and logos. Needs `TMDB_TOKEN`.
- Writes `data/provider.csv.gz` (only services that carry a snapshot movie) and `data/movie_provider.csv.gz`, and
  adds a section to `data/SNAPSHOT.md`. `--region XX` adds another region next to the existing rows.
- `setup_db.py` loads both files when they exist and leaves the tables empty when they don't, so the app runs
  either way. The tests make their own services (ids 990001-990002) and don't need the files.

## OMDb enrichment (planned, not implemented yet)

Likely, to cover the proposal's OMDb source. It adds what TMDb lacks: **critic scores** (Rotten Tomatoes,
Metacritic, IMDb) and an **age rating** (PG-13, R) we can filter on. Don't build it until asked; the details below
are the plan, not settled decisions.

- **Snapshot only:** OMDb needs an API key (`OMDB_KEY` in `.env`, team only). Like TMDb, it's fetched once into
  `data/`; the app never calls OMDb at runtime, so graders need no key.
- **Subset:** the free key allows about 1,000 requests a day, so enrich only the most recognizable movies (top few
  thousand by `vote_count`), over several days. OMDb looks movies up by IMDb id, which comes from TMDb's
  `/movie/{id}/external_ids` (one extra TMDb request per enriched movie).
- **Script:** `scripts/enrich_omdb.py` picks unenriched movies by `vote_count` desc, parses `"93%"`, `"74/100"`,
  `"7.8/10"` and `"N/A"` (NULL), upserts, stops at the daily limit and resumes on the next run. `export_snapshot.py`
  exports the results and `setup_db.py` loads them like the other CSVs.
- **Schema (propose to the team, don't apply):** `movie.imdb_id` and `movie.age_rating`, plus a normalized
  `rating_source(source_id, name)` and `movie_critic_score(movie_id, source_id, score 0-100)`. This also gives
  richer SQL (critic score per genre, critics vs. audience gaps).
- **API:** `Movie` already has `imdb_rating`, `age_rating` and `awards` (null until enrichment; the frontend
  hides the IMDb badge when it's null). Still to add: an age-rating filter on browse, maybe `max_age_rating` in
  preferences, and Rotten Tomatoes/Metacritic scores if the team wants them. Update the API contract first.
- **Size:** the frontend teammate suggests 1-2k movies (two days of pulls on the free key).
- **Engine:** unchanged; blending critic scores into the quality term would be a new open decision.
- **Attribution:** OMDb data is reportedly CC BY-NC; check its terms and add a credit next to TMDB's.

## Testing

- `pytest` uses a separate database: `python scripts/setup_db.py --database movie_rec_test --sample --reset`
  (includes the fake users). `MOVIEREC_TEST_DB=name pytest` points the tests at another database. Without the
  test database the API tests skip with that command; the engine tests always run.
- API tests (`tests/test_api.py`) use FastAPI's `TestClient` and log in as `movie_app`. They create users named
  `zz_test_...` and delete them after each test, and read the movie ids they need with SQL, never hard-coded.
- Engine tests use plain arrays.
- Must pass:
  - sign up then log in returns the same user; a taken username gets 409; a wrong password gets 401;
  - only the password's hash and the token's hash are stored;
  - user endpoints without a token get 401, and another user's get 403;
  - a preferences round trip;
  - a rating PUT twice leaves one row; rating an unreleased movie gets 400;
  - saving twice is idempotent;
  - browse filters and paging;
  - `q = "' OR 1=1 --"` returns ordinary results;
  - movie lists work for guests, and a bad token gets 401;
  - onboarding picks round-trip through preferences, must exist and be released, and count as watched;
  - watched: round trip, unreleased gets 400, watching takes a movie off the watchlist, rating marks it watched,
    un-watching removes the rating;
  - recommendations exclude rated, saved, watched and dismissed movies; undoing a dismissal brings the movie back
    in the same run;
  - `GET` recommendations makes a fresh run after a taste change, and not after a dismissal;
  - upcoming returns only future dates and saves no run;
  - the engine tests above.
- Run `pytest` before calling any task done.

## Submission

- `scripts/make_zip.py` zips the source, `db/`, `data/`, `frontend/` (without `node_modules/`) and the README.
  It leaves out `.venv/`, `config.ini`, `.env`, `cache/`, `__pycache__/` and `engine-rs/target/`.
- The README for graders covers:
  - requirements and the commands above;
  - how to start the frontend and point it at the API (instructions from the frontend teammate);
  - the demo users;
  - the demo password for the fake users;
  - the TMDB credit.
- Before submitting, a teammate runs the zip on a clean machine using only the README.

## Build order

1. **Foundations:** `db.py`, `/api/health`, every contract endpoint stubbed with sample data in the right shape (so the
   frontend teammate can start), and the catalog loader. Gate: the frontend can call the stubs.
2. **Data and users:** the full snapshot and `setup_db.py`, password logins, preferences, ratings, saved,
   watched, browse, and fake-user seeding. Gate: after a fresh setup, log in as a fake user and rate and save
   movies through the API.
3. **Recommendations:** the engine, recommendation endpoints, dismiss and upcoming. Gate: `fake_horror_romance`
   gets two taste rows split 50/50.
4. **Polish and submission:** tests, tuning, the README, `make_zip.py` and a clean-machine run; optional Rust. Gate:
   the zip runs on a clean machine.

## Open decisions (ask before choosing)

- Quality term: the current blend, or quality only breaking exact ties
- Slot shares: equal (current) or proportional to taste weight, with a floor
- Whether Rust is in scope
- Star scale: whole stars (current) or half stars
- Vote floor and catalog size, against any zip size limit
- How many movies get the per-movie TMDb details pass (images, clip, runtime): the full catalog (about 200,000
  requests, roughly 2 hours at 30/s, resumable) or the top N by `vote_count`
- Dismissing upcoming movies: upcoming runs aren't saved, so with SQL a dismissal needs a home, e.g. a
  `dismissal(user_id, movie_id)` table instead of the `recommendation.dismissed` flag
- Final schema names in `db/`
- OMDb: probably yes, for critic scores and an age-rating filter (see "OMDb enrichment"); still open: how many
  movies to enrich and the exact filters. MovieGlu (also in the proposal) is undecided.
- Deadline and course rules for the zip

## Working rules

- Read `db/` before writing SQL and use its real names.
- Never edit `frontend/`; don't edit `db/` unless asked.
- Keep the API contract section in sync with the code.
- Add tests with every feature and run `pytest` before finishing.
- Never commit or zip secrets (`config.ini`, `.env`, the TMDb token).
- Don't settle an open decision on your own; ask.
