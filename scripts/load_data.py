"""
load_data.py: load the CSVs in data/ into your local movie_rec database.

Run from the repo folder, after db/01_schema.sql has created the tables:
    pip install "PyMySQL[rsa]"
    python scripts/load_data.py

Safe to rerun: it empties the movie tables first, then loads them again.
"""
import csv
import getpass
import gzip
from pathlib import Path

import pymysql

DATA = Path(__file__).resolve().parent.parent / "data"

# Parents before children, so every foreign key has a row to point at.
TABLES = ["genre", "country", "dataset_meta", "movie", "movie_genre", "movie_country"]


def read_csv(table):
    """Column names from the header row, then every row. An empty cell becomes NULL."""
    with gzip.open(DATA / f"{table}.csv.gz", "rt", newline="", encoding="utf-8") as f:
        reader = csv.reader(f)
        columns = next(reader)
        rows = [[None if value == "" else value for value in row] for row in reader]
    return columns, rows


def main():
    user = input("MySQL user [root]: ") or "root"
    password = getpass.getpass("MySQL password: ")
    conn = pymysql.connect(host="localhost", user=user, password=password,
                           database="movie_rec", charset="utf8mb4")
    with conn:
        try:
            with conn.cursor() as cur:
                # Empty the tables, children first
                for table in reversed(TABLES):
                    cur.execute(f"DELETE FROM `{table}`")

                # Load each table in batches of 5,000 rows
                for table in TABLES:
                    columns, rows = read_csv(table)
                    names = ", ".join(f"`{c}`" for c in columns)
                    placeholders = ", ".join(["%s"] * len(columns))
                    sql = f"INSERT INTO `{table}` ({names}) VALUES ({placeholders})"
                    for start in range(0, len(rows), 5000):
                        cur.executemany(sql, rows[start:start + 5000])
                    print(f"  {table}: {len(rows)} rows")
            conn.commit()
            print("Done. Check it in Workbench: SELECT * FROM movie LIMIT 10;")
        except Exception:
            conn.rollback()   # nothing is half-loaded if something fails
            raise


if __name__ == "__main__":
    main() 

    #cZ#*fSry=3ad!