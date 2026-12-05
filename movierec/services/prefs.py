"""Use case 1: a user's favorite genres, countries and minimum rating. STUB: uses fake_data."""
from movierec.services import NotFound
from movierec.services import fake_data as fake


def get(conn, user_id):
    """SQL: the user's rows in user_genre_pref and user_country_pref, plus their min_rating."""
    p = fake.prefs.get(user_id, {"genre_ids": [], "country_codes": [], "min_rating": None})
    return {"genre_ids": list(p["genre_ids"]), "country_codes": list(p["country_codes"]), "min_rating": p["min_rating"]}


def replace(conn, user_id, genre_ids, country_codes, min_rating):
    """SQL, one transaction: DELETE the user's preference rows, INSERT the new ones, UPDATE min_rating, then commit
    once. An unknown genre or country fails the foreign key (1452), which becomes a 404."""
    unknown = [g for g in genre_ids if g not in fake.GENRES] + [c for c in country_codes if c not in fake.COUNTRIES]
    if unknown:
        raise NotFound(f"Unknown genre or country: {unknown}")
    fake.prefs[user_id] = {
        "genre_ids": sorted(set(genre_ids)),
        "country_codes": sorted(set(country_codes)),
        "min_rating": min_rating,
    }
    return get(conn, user_id)
