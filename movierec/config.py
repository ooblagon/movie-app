"""Settings from config.ini (written by scripts/setup_db.py). Without config.ini, MYSQL is None and every database call returns 503."""
import configparser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

_ini = configparser.ConfigParser()
_ini.read(ROOT / "config.ini")

MYSQL = None
if _ini.has_section("mysql"):
    _m = _ini["mysql"]
    MYSQL = {
        "host": _m.get("host", "localhost"),
        "port": _m.getint("port", 3306),
        "user": _m["user"],
        "password": _m["password"],
        "database": _m["database"],
    }

API_HOST = _ini.get("api", "host", fallback="0.0.0.0")
API_PORT = _ini.getint("api", "port", fallback=8000)
