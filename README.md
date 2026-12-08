# Movie Recommender

CS3200 movie recommender: a FastAPI backend (this folder) and a Next.js frontend (`frontend/`).
The backend needs Python 3.12 or 3.13; the frontend needs Node.js.

```bash
# backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python scripts/setup_db.py   # needs MySQL 8 running; asks for an admin login (e.g. root) and writes config.ini
python -m movierec      # API at http://localhost:8000/api; interactive docs at http://localhost:8000/docs
pytest

# frontend, in a second terminal
cd frontend && npm install && npm run dev   # http://localhost:3000
```

`setup_db.py` creates the `movie_rec` database from `db/` and the TMDb snapshot in `data/`, plus a `movie_app` MySQL
login that the API uses. Add `--docker` if MySQL runs in Docker, `--host`/`--port` if it isn't on localhost:3306.
It also adds 50 fake users with ratings, reviews and saved movies (`python scripts/seed_fake_users.py --reset`
recreates them). Demo users: `fake_horror_romance`, `fake_scifi_fan`, `fake_new_user`.

Tests use a separate, smaller database; build it once with
`python scripts/setup_db.py --database movie_rec_test --sample --reset`, then run `pytest`.

Accounts have passwords (stored only as argon2id hashes). Every fake user's password is `demo-password`.

Streaming services: `data/provider.csv.gz` and `data/movie_provider.csv.gz` come from `scripts/import_providers.py`
(team only, needs a TMDb token). Without them the app still runs; nobody can pick services and nothing is filtered.

This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming data by JustWatch.
