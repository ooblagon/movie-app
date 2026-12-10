# TMDb snapshot

Pulled 2026-12-07 with scripts/import_tmdb.py.

- 2000 released movies, most popular first, at least 200 votes
- 200 upcoming movies (release date on or after 2026-12-07)
- No adult movies

| Table | Rows |
|---|---|
| movie | 2200 |
| genre | 18 |
| country | 251 |
| movie_genre | 6100 |
| movie_country | 2396 |

Empty cells in the CSVs mean NULL.

## Streaming services

Pulled with scripts/import_providers.py (TMDb watch providers, subscription only, regions: US).

| Table | Rows |
|---|---|
| provider | 106 |
| movie_provider | 4754 |

Streaming data is provided by JustWatch through TMDb.

This product uses the TMDB API but is not endorsed or certified by TMDB.
