from dataclasses import dataclass


@dataclass(frozen=True)
class EngineConfig:
    """Every engine knob. The values a run used are saved with it (recommendation_run.params)."""
    tau: float = 0.5                 # cosine needed to join or merge tastes
    min_taste_weight: float = 1.5    # lighter tastes are dropped
    max_tastes: int = 5
    slots: int = 100                 # recommendations per run
    min_similarity: float = 0.2      # a taste only claims movies at least this similar
    beta: float = 0.5                # dislike penalty
    lam: float = 0.15                # quality weight
    M: float | None = None           # votes for full credibility; None = 80th percentile of vote_count
    min_votes: int = 20
    saved_weight: float = 0.5        # a saved, unrated movie
    liked_weight: float = 1.0        # a movie picked as liked (onboarding), unrated: like 5 stars, so two
                                     # similar picks make a taste on their own (min_taste_weight)
    pref_weight: float = 1.5         # each favorite genre...
    pref_until_ratings: int = 10     # ...counts only while the user has fewer ratings than this
