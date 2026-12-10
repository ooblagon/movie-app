# Movie Recommender (CS3200)

Pick your streaming services, genres and a few movies you love, and get recommendations grouped by taste.
A MySQL database (`db/`), a FastAPI backend (`movierec/`) and a Next.js frontend (`frontend/`).

**Needs:** MySQL 8 (running), Python 3.12 or 3.13, Node.js 20.9+, internet for `pip` and `npm`. No API keys.

## Run it

```bash
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python scripts/setup_db.py   # asks for a MySQL admin login (e.g. root) once; builds the database, writes config.ini
python -m movierec           # API on http://localhost:8000 (docs at /docs)

# second terminal
cd frontend && npm install && npm run dev   # open http://localhost:3000
```

`setup_db.py` options: `--docker` if MySQL runs in Docker, `--host` / `--port` if it isn't on localhost:3306.

## Try it

- **Demo accounts:** click one on the login page, or log in with `fake_horror_romance`, `fake_scifi_fan` or
  `fake_new_user` (no ratings yet). Every demo password is `demo-password`.
- **New account:** sign up to go through onboarding (services, genres, movies you love).

## Where the SQL is

- `db/01_schema.sql`: tables, keys and CHECK constraints
- `db/02_views_procs.sql`: stored procedures and triggers (release-date checks, watched/watchlist rules,
  refreshing recommendations when a user's taste changes)
- `movierec/services/`: every query the API runs, hand-written and parameterized

## Tests

```bash
python scripts/setup_db.py --database movie_rec_test --sample --reset   # once
pytest
```

## Credits

Movie data from [TMDB](https://www.themoviedb.org). This product uses the TMDB API but is not endorsed or certified
by TMDB. Streaming data by JustWatch. The users and reviews are generated.
