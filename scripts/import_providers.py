"""
import_providers.py: download which streaming services carry each movie of the snapshot in data/.

Run from the repo folder, after import_tmdb.py (it reads data/movie.csv.gz and keeps those movies):
    python scripts/import_providers.py              # US
    python scripts/import_providers.py --region GB  # another region, added next to the rows already there

Needs TMDB_TOKEN in .env. One request per movie (about 2,200, roughly 1.5 minutes). Writes:
    data/provider.csv.gz        provider_id, name, logo_path  (only services that carry a snapshot movie)
    data/movie_provider.csv.gz  movie_id, provider_id, region
Only subscription streaming counts (TMDb's "flatrate"), not rent, buy or free-with-ads. An ad-supported tier
("Netflix Standard with Ads") is stored as its main service ("Netflix"). Re-running a region replaces its rows.
"""
import argparse
import csv
import gzip
import re

import requests

from import_tmdb import DATA, get, save_csv   # TMDB_TOKEN check, rate limiting and the CSV format

AD_TIER = re.compile(r"\s+(Standard|Basic)?\s*with Ads$", re.IGNORECASE)


def read_csv(table):
    path = DATA / f"{table}.csv.gz"
    if not path.exists():
        return []
    with gzip.open(path, "rt", newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def provider_list(region):
    """Every movie streaming service TMDb knows in the region: {provider_id: {provider_id, name, logo_path}}.
    Ad tiers map to their main service when TMDb lists one by the plain name."""
    raw = get("/watch/providers/movie", language="en-US", watch_region=region)["results"]
    by_name = {p["provider_name"]: p["provider_id"] for p in raw}
    providers, alias = {}, {}
    for p in raw:
        main = by_name.get(AD_TIER.sub("", p["provider_name"]))
        if main is not None and main != p["provider_id"]:
            alias[p["provider_id"]] = main
        else:
            providers[p["provider_id"]] = {"provider_id": p["provider_id"], "name": p["provider_name"],
                                           "logo_path": p.get("logo_path") or None}
    return providers, alias


def main():
    parser = argparse.ArgumentParser(description=__doc__.strip().split("\n")[0])
    parser.add_argument("--region", default="US", help="ISO 3166-1 country code (default US)")
    region = parser.parse_args().region.upper()

    movie_ids = [int(m["movie_id"]) for m in read_csv("movie")]
    if not movie_ids:
        raise SystemExit("data/movie.csv.gz is missing: run scripts/import_tmdb.py first.")
    if region not in {c["code"] for c in read_csv("country")}:
        raise SystemExit(f"{region} isn't in data/country.csv.gz")

    print(f"Streaming services in {region}...")
    providers, alias = provider_list(region)

    print(f"Which services carry each of {len(movie_ids)} movies...")
    rows = set()
    for n, movie_id in enumerate(movie_ids, start=1):
        try:
            result = get(f"/movie/{movie_id}/watch/providers")["results"].get(region, {})
        except requests.HTTPError as e:
            print(f"  skipped movie {movie_id}: {e}")
            continue
        for p in result.get("flatrate", []):
            provider_id = alias.get(p["provider_id"], p["provider_id"])
            if provider_id not in providers:   # a service missing from the region's list: keep it anyway
                providers[provider_id] = {"provider_id": provider_id, "name": p["provider_name"],
                                          "logo_path": p.get("logo_path") or None}
            rows.add((movie_id, provider_id))
        if n % 200 == 0:
            print(f"  {n}/{len(movie_ids)}")

    # Keep other regions' rows from earlier runs; this region's rows are replaced
    kept = [r for r in read_csv("movie_provider") if r["region"] != region]
    movie_providers = kept + [{"movie_id": m, "provider_id": p, "region": region} for m, p in sorted(rows)]
    used = {int(r["provider_id"]) for r in movie_providers}
    known = {int(p["provider_id"]): p for p in read_csv("provider")}
    known.update(providers)
    print("Saving CSVs to data/...")
    save_csv("provider", ["provider_id", "name", "logo_path"],
             [known[p] for p in sorted(used)])
    save_csv("movie_provider", ["movie_id", "provider_id", "region"], movie_providers)

    # Record the pull in SNAPSHOT.md, replacing an earlier provider section
    snapshot = DATA / "SNAPSHOT.md"
    text = snapshot.read_text(encoding="utf-8") if snapshot.exists() else "# TMDb snapshot\n"
    text = re.sub(r"## Streaming services\n.*?(?=This product uses|\Z)", "", text, flags=re.S)
    regions = sorted({r["region"] for r in movie_providers})
    section = (f"## Streaming services\n\n"
               f"Pulled with scripts/import_providers.py (TMDb watch providers, subscription only, regions: "
               f"{', '.join(regions)}).\n\n"
               f"| Table | Rows |\n|---|---|\n| provider | {len(used)} |\n"
               f"| movie_provider | {len(movie_providers)} |\n\n"
               f"Streaming data is provided by JustWatch through TMDb.\n\n")
    credit = "This product uses the TMDB API"
    text = text.replace(credit, section + credit, 1) if credit in text else text.rstrip("\n") + "\n\n" + section
    snapshot.write_text(text, encoding="utf-8")
    print(f"Done: {len(rows)} movie-service pairs in {region}, {len(used)} services.")


if __name__ == "__main__":
    main()
