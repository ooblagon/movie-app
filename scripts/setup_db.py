"""setup_db.py: build the MySQL database from db/ and data/, create the app's login and write config.ini.

    python scripts/setup_db.py                                          # the app's database, movie_rec
    python scripts/setup_db.py --database movie_rec_test --sample --reset   # the test database

Steps, in order:
  1. Ask for a MySQL admin login (used only here, never saved).
  2. Create the database, dropping it first if it exists (asks unless --reset).
  3. Run db/01_schema.sql, load data/*.csv.gz, then run db/02_views_procs.sql. Procedures and triggers come
     after the bulk load so they don't fire on it. Then seed the fake users (seed_fake_users.py).
  4. Create the movie_app login with SELECT, INSERT, UPDATE, DELETE and EXECUTE on this database only.
  5. Write config.ini, which the API and seed_fake_users.py read.
"""
import argparse
import configparser
import csv
import getpass
import gzip
import re
import secrets
import sys
from datetime import date
from pathlib import Path

import pymysql
from pymysql.cursors import DictCursor

from seed_fake_users import seed  # same folder

ROOT = Path(__file__).resolve().parent.parent
DB_DIR = ROOT / "db"
DATA = ROOT / "data"
CONFIG = ROOT / "config.ini"

TABLES = ["genre", "country", "dataset_meta", "movie", "movie_genre", "movie_country",
          "provider", "movie_provider"]  # parents first
# Streaming data comes from a separate pull (scripts/import_providers.py); without its files the tables stay empty
OPTIONAL = {"provider", "movie_provider"}
APP_USER = "movie_app"
BATCH = 5000
SAMPLE_RELEASED, SAMPLE_UPCOMING = 300, 30  # movies kept by --sample


def run_sql_file(conn, path):
    """Run a .sql file that may use DELIMITER (a mysql-client command, not SQL)."""
    delimiter, buf = ";", []
    with open(path, encoding="utf-8") as f:
        for line in f:
            if line.strip().upper().startswith("DELIMITER "):
                delimiter = line.split()[1]
                continue
            buf.append(line)
            if line.rstrip().endswith(delimiter):
                stmt = "".join(buf).rstrip()[: -len(delimiter)].strip()
                if stmt:
                    with conn.cursor() as cur:
                        cur.execute(stmt)
                buf = []
    conn.commit()


def read_csv(table):
    """The header row and every row of data/<table>.csv.gz. An empty cell becomes NULL."""
    if table in OPTIONAL and not (DATA / f"{table}.csv.gz").exists():
        print(f"  data/{table}.csv.gz not found: {table} stays empty (see scripts/import_providers.py)")
        return [], []
    with gzip.open(DATA / f"{table}.csv.gz", "rt", newline="", encoding="utf-8") as f:
        reader = csv.reader(f)
        columns = next(reader)
        return columns, [[None if value == "" else value for value in row] for row in reader]


def sample(data):
    """Keep the first released and upcoming movies (the CSV is most popular first) and the rows that point at
    them. The snapshot version gets a suffix so the engine's catalog cache never mixes the two databases."""
    columns, movies = data["movie"]
    released_at = columns.index("release_date")
    today = date.today().isoformat()
    released = [m for m in movies if m[released_at] is None or m[released_at] <= today][:SAMPLE_RELEASED]
    upcoming = [m for m in movies if m[released_at] is not None and m[released_at] > today][:SAMPLE_UPCOMING]
    data["movie"] = (columns, released + upcoming)
    keep = {m[columns.index("movie_id")] for m in released + upcoming}
    for table in ("movie_genre", "movie_country", "movie_provider"):
        cols, rows = data[table]
        data[table] = (cols, [r for r in rows if r[cols.index("movie_id")] in keep])
    cols, rows = data["dataset_meta"]
    data["dataset_meta"] = (cols, [[name, f"{value}-sample" if name == "snapshot_version" else value]
                                   for name, value in rows])


def load(conn, data):
    with conn.cursor() as cur:
        for table in TABLES:
            columns, rows = data[table]
            if not columns:
                continue
            names = ", ".join(f"`{c}`" for c in columns)
            sql = f"INSERT INTO `{table}` ({names}) VALUES ({', '.join(['%s'] * len(columns))})"
            for start in range(0, len(rows), BATCH):
                cur.executemany(sql, rows[start:start + BATCH])
            print(f"  {table}: {len(rows)} rows")
    conn.commit()


def app_password():
    """Reuse the password already in config.ini, so building a second database (the test one) doesn't break the
    login the app already uses. Otherwise make a new random one."""
    ini = configparser.ConfigParser()
    ini.read(CONFIG)
    return ini.get("mysql", "password", fallback="") or secrets.token_urlsafe(24)


def create_app_user(conn, database, host, password):
    with conn.cursor() as cur:
        cur.execute("CREATE USER IF NOT EXISTS %s@%s IDENTIFIED BY %s", (APP_USER, host, password))
        cur.execute("ALTER USER %s@%s IDENTIFIED BY %s", (APP_USER, host, password))
        cur.execute(f"GRANT SELECT, INSERT, UPDATE, DELETE, EXECUTE ON `{database}`.* TO %s@%s", (APP_USER, host))
    conn.commit()


def write_config(args, password):
    """Write config.ini. A --sample run leaves an existing config.ini pointing at the app's database."""
    ini = configparser.ConfigParser()
    ini.read(CONFIG)
    database = ini.get("mysql", "database", fallback=args.database) if args.sample else args.database
    ini["mysql"] = {"host": args.host, "port": str(args.port), "user": APP_USER, "password": password,
                    "database": database}
    if not ini.has_section("api"):
        ini["api"] = {"host": "0.0.0.0", "port": "8000"}
    with open(CONFIG, "w") as f:
        f.write("# Written by scripts/setup_db.py.\n")
        ini.write(f)
    return database


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--database", default="movie_rec")
    parser.add_argument("--reset", action="store_true", help="drop the database without asking")
    parser.add_argument("--sample", action="store_true",
                        help=f"load only {SAMPLE_RELEASED} released and {SAMPLE_UPCOMING} upcoming movies")
    parser.add_argument("--no-seed", action="store_true", help="skip the fake users and reviews")
    parser.add_argument("--host", default="localhost")
    parser.add_argument("--port", type=int, default=3306)
    parser.add_argument("--docker", action="store_true",
                        help="MySQL runs in Docker: let movie_app log in from any host ('%%')")
    args = parser.parse_args()
    if not re.fullmatch(r"[A-Za-z0-9_]{1,64}", args.database):  # it goes into SQL as an identifier
        sys.exit("--database may only use letters, digits and underscores")

    data = {table: read_csv(table) for table in TABLES}  # read first, so a missing file fails before any change
    if args.sample:
        sample(data)

    admin = input("MySQL admin user [root]: ") or "root"
    try:
        conn = pymysql.connect(host=args.host, port=args.port, user=admin,
                               password=getpass.getpass(f"Password for {admin}: "), charset="utf8mb4",
                               cursorclass=DictCursor)
    except pymysql.MySQLError as exc:
        sys.exit(f"Can't log in to MySQL at {args.host}:{args.port}: {exc.args[-1]}")

    with conn:
        with conn.cursor() as cur:
            cur.execute("SELECT 1 FROM information_schema.schemata WHERE schema_name = %s", (args.database,))
            if cur.fetchone():
                answer = "y" if args.reset else input(f"Database {args.database} exists. Drop and rebuild it? [y/N] ")
                if answer.strip().lower() != "y":
                    sys.exit("Nothing changed.")
                cur.execute(f"DROP DATABASE `{args.database}`")
            cur.execute(f"CREATE DATABASE `{args.database}` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci")
        conn.select_db(args.database)

        print(f"Building {args.database}:")
        run_sql_file(conn, DB_DIR / "01_schema.sql")
        load(conn, data)
        run_sql_file(conn, DB_DIR / "02_views_procs.sql")
        if not args.no_seed:
            seed(conn)

        password = app_password()
        create_app_user(conn, args.database, "%" if args.docker else "localhost", password)

    configured = write_config(args, password)
    print(f"Done. config.ini points the API at {configured}. Start it with: python -m movierec")


if __name__ == "__main__":
    main()
