"""The recommendation algorithm (CLAUDE.md, "Recommendation engine"), following the team's engine_prototype.py.
Pure NumPy, no database access."""
from dataclasses import asdict, dataclass, field
from datetime import date

import numpy as np

from movierec.engine.config import EngineConfig


@dataclass
class UserInput:
    """Everything the engine needs to know about one user, read from the database by the service."""
    ratings: dict[int, int] = field(default_factory=dict)   # movie_id -> stars (1-5)
    saved: set[int] = field(default_factory=set)
    liked: set[int] = field(default_factory=set)            # picked as liked (onboarding), no stars
    watched: set[int] = field(default_factory=set)          # seen; never recommended, no weight of its own
    favorite_genres: list[int] = field(default_factory=list)
    dismissed: set[int] = field(default_factory=set)        # across all of the user's runs
    min_rating: float | None = None
    countries: list[str] = field(default_factory=list)
    genre_id: int | None = None                             # only movies with this genre
    year: int | None = None                                 # only movies released this year
    on_services: set[int] | None = None                     # only these movies (on the user's streaming
                                                            # services); None = no restriction


def recommend(cat, user, cfg=EngineConfig(), upcoming=False, slots=None, today=None):
    """Returns {"tastes": [{"taste_no", "label", "because" (movie ids), "picks": [(movie_id, score)]}], "params"}.
    upcoming=True restricts candidates to movies released after `today`."""
    slots = slots or cfg.slots
    signals = user_signals(cat, user, cfg)
    tastes = taste_vectors(signals, cfg)
    q, M = quality(cat, cfg)
    avail = candidates(cat, user, cfg, upcoming, (today or date.today()).toordinal())
    params = {**asdict(cfg), "M": M, "slots": slots}

    if not tastes:  # no input at all: the best movies by quality
        rows = _best(q, avail, slots)
        picks = [(int(cat.movie_ids[r]), round(float(q[r]), 4)) for r in rows]
        return {"tastes": [{"taste_no": 1, "label": "Popular", "because": [], "picks": picks}], "params": params}

    T = np.stack([t["vec"] / np.linalg.norm(t["vec"]) for t in tastes]).astype(np.float32)
    C = cat.X @ T.T                                   # (movies x tastes) cosine similarity
    S = C.copy()                                      # final score = similarity - dislike penalty + quality
    d = sum((-w * x for _, x, w in signals if w < 0), np.zeros(cat.X.shape[1]))
    if d.any():
        S -= cfg.beta * np.maximum(cat.X @ (d / np.linalg.norm(d)).astype(np.float32), 0)[:, None]
    S += cfg.lam * q[:, None]

    picks = [[] for _ in tastes]

    def take(k, n):
        """Move taste k's best n eligible movies (sharing its genres) into its picks."""
        rows = _best(S[:, k], avail & (C[:, k] >= cfg.min_similarity), n)
        picks[k].extend(rows)
        avail[rows] = False
        return len(rows)

    base, extra = divmod(slots, len(tastes))
    for k in range(len(tastes)):                      # equal shares, heaviest taste first
        take(k, base + (1 if k < extra else 0))
    leftover = slots - sum(len(p) for p in picks)
    for k in range(len(tastes)):                      # a taste that ran short frees its slots
        if leftover <= 0:
            break
        leftover -= take(k, leftover)

    return {"tastes": [{
        "taste_no": k + 1,
        "label": taste_label(t["vec"], cat.genre_names),
        "because": [key[1] for key, w in sorted(t["members"], key=lambda m: (-m[1], m[0])) if key[0] == "m"][:2],
        "picks": [(int(cat.movie_ids[r]), round(float(S[r, k]), 4)) for r in picks[k]],
    } for k, t in enumerate(tastes)], "params": params}


def user_signals(cat, user, cfg):
    """[(key, unit_vector, weight)] with key ("m", movie_id) or ("g", genre_id).
    A rating overrides a like, and a like overrides saving."""
    weights = {("m", m): (stars - 3) / 2 for m, stars in user.ratings.items()}
    for m in user.liked:
        weights.setdefault(("m", m), cfg.liked_weight)
    for m in user.saved:
        weights.setdefault(("m", m), cfg.saved_weight)
    signals = []
    for key, w in weights.items():
        rows = cat.rows([key[1]])
        if w != 0 and rows.size and cat.X[rows[0]].any():
            signals.append((key, cat.X[rows[0]], w))
    if len(user.ratings) < cfg.pref_until_ratings:
        for g in user.favorite_genres:
            cols = np.flatnonzero(cat.genre_ids == g)
            if cols.size:
                v = np.zeros(cat.X.shape[1], np.float32)
                v[cols[0]] = 1.0
                signals.append((("g", g), v, cfg.pref_weight))
    return signals


def _cos(a, b):
    na, nb = np.linalg.norm(a), np.linalg.norm(b)
    return 0.0 if na == 0 or nb == 0 else float(a @ b / (na * nb))


def taste_vectors(signals, cfg):
    """Group the positive signals into tastes by direction, strongest first; merge tastes that converged;
    keep the heaviest. Each taste: {"vec", "weight", "members": [(key, weight)]}."""
    tastes = []
    for key, x, w in sorted((s for s in signals if s[2] > 0), key=lambda s: (-s[2], s[0])):
        sims = [_cos(x, t["vec"]) for t in tastes]
        best = max(range(len(sims)), key=sims.__getitem__, default=None)
        if best is not None and sims[best] >= cfg.tau:
            tastes[best]["vec"] = tastes[best]["vec"] + w * x
            tastes[best]["weight"] += w
            tastes[best]["members"].append((key, w))
        else:
            tastes.append({"vec": w * x, "weight": w, "members": [(key, w)]})

    def similar_pair():
        return next(((i, j) for i in range(len(tastes)) for j in range(i + 1, len(tastes))
                     if _cos(tastes[i]["vec"], tastes[j]["vec"]) >= cfg.tau), None)

    while (pair := similar_pair()) is not None:
        a, b = tastes[pair[0]], tastes.pop(pair[1])
        tastes[pair[0]] = {"vec": a["vec"] + b["vec"], "weight": a["weight"] + b["weight"],
                           "members": a["members"] + b["members"]}

    tastes.sort(key=lambda t: -t["weight"])
    kept = [t for t in tastes if t["weight"] >= cfg.min_taste_weight][:cfg.max_tastes]
    return kept or tastes[:1]


def quality(cat, cfg):
    """Bayesian weighted rating scaled to 0-1. Returns (q, M), M = votes needed for full credibility."""
    voted = cat.vote_count > 0
    c = cat.vote_average[voted].mean() if voted.any() else 0.0
    M = cfg.M if cfg.M is not None else float(np.percentile(cat.vote_count, 80)) if cat.vote_count.size else 0.0
    M = max(M, 1.0)
    v = cat.vote_count
    return ((v / (v + M) * cat.vote_average + M / (v + M) * c) / 10).astype(np.float32), M


def candidates(cat, user, cfg, upcoming, today):
    """Boolean mask of movies that may be recommended to this user."""
    mask = cat.X.any(axis=1) & ~cat.adult
    if upcoming:  # unreleased movies have (almost) no votes and aren't streaming yet, so the vote, rating and
        mask &= cat.release_day > today  # streaming-service filters don't apply
    else:
        mask &= cat.vote_count >= cfg.min_votes
        if user.min_rating is not None:
            mask &= cat.vote_average >= user.min_rating
        if user.on_services is not None:
            streaming = np.zeros_like(mask)
            streaming[cat.rows(user.on_services)] = True
            mask &= streaming
    if user.genre_id is not None:
        mask &= (cat.X[:, cat.genre_ids == user.genre_id] > 0).any(axis=1)
    if user.year is not None:
        mask &= (cat.release_day >= date(user.year, 1, 1).toordinal()) & \
                (cat.release_day <= date(user.year, 12, 31).toordinal())
    if user.countries:
        in_countries = np.zeros_like(mask)
        in_countries[cat.country_row[np.isin(cat.country_code, list(user.countries))]] = True
        mask &= in_countries
    mask[cat.rows(set(user.ratings) | user.saved | user.liked | user.watched | user.dismissed)] = False
    return mask


def _best(scores, mask, n):
    """Rows of the n highest scores within mask, best first (ties by row, i.e. movie id)."""
    n = min(n, int(mask.sum()))
    if n <= 0:
        return np.empty(0, np.int64)
    s = np.where(mask, scores, -np.inf)
    top = np.sort(np.argpartition(-s, n - 1)[:n])
    return top[np.argsort(-s[top], kind="stable")]


def taste_label(taste_vec, genre_names, max_genres=3):
    """Genres carrying at least half of the taste's largest weight, e.g. 'Horror · Science Fiction'."""
    order = np.argsort(-taste_vec, kind="stable")
    return " · ".join(str(genre_names[g]) for g in order[:max_genres] if taste_vec[g] >= 0.5 * taste_vec[order[0]])
