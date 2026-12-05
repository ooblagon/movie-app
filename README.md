# Movie Recommender: backend

FastAPI server for the CS3200 movie recommender. Needs Python 3.12 or 3.13.

```bash
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python -m movierec      # API on port 8000; interactive docs at http://localhost:8000/docs
pytest
```

Until the database exists (no `config.ini`), the API runs on a small in-memory fake dataset, so the frontend can
already call every endpoint. Demo users: `fake_horror_romance`, `fake_scifi_fan`, `fake_new_user`.

There is no authentication: anyone can act as any user. That is intended for a local class demo.

This product uses the TMDB API but is not endorsed or certified by TMDB.
