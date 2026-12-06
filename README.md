# Movie Recommender

CS3200 movie recommender: a FastAPI backend (this folder) and a Next.js frontend (`frontend/`).
The backend needs Python 3.12 or 3.13; the frontend needs Node.js.

```bash
# backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python -m movierec      # API at http://localhost:8000/api; interactive docs at http://localhost:8000/docs
pytest

# frontend, in a second terminal
cd frontend && npm install && npm run dev   # http://localhost:3000
```

Until the database exists (no `config.ini`), the API runs on a small in-memory fake dataset, so the frontend can
already call every endpoint. Demo users: `fake_horror_romance`, `fake_scifi_fan`, `fake_new_user`.

There is no authentication: you sign up and log in with just a username, and anyone can act as any user. That is
intended for a local class demo.

This product uses the TMDB API but is not endorsed or certified by TMDB.
