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
Without `config.ini`, the API runs on a small in-memory fake dataset instead, so the frontend can call every
endpoint without MySQL. Demo users: `fake_horror_romance`, `fake_scifi_fan`, `fake_new_user`.

There is no authentication: you sign up and log in with just a username, and anyone can act as any user. That is
intended for a local class demo.

This product uses the TMDB API but is not endorsed or certified by TMDB.
