import os
from dotenv import load_dotenv

# Load environment variables from .env file if present
load_dotenv()

from sqlmodel import create_engine, Session, SQLModel
from sqlalchemy import event, text

# Support custom DATABASE_URL, or /data/grocery.db in Docker, or ./data/grocery.db locally
default_db_path = "/data/grocery.db" if os.path.exists("/data") or (os.name != "nt" and os.path.isdir("/data")) else "./data/grocery.db"
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{default_db_path}")

# Receipts storage directory
RECEIPTS_DIR = os.getenv("RECEIPTS_DIR", "/data/receipts" if os.path.exists("/data") or (os.name != "nt" and os.path.isdir("/data")) else "./data/receipts")
os.makedirs(RECEIPTS_DIR, exist_ok=True)

# Ensure directory exists for SQLite
if DATABASE_URL.startswith("sqlite:///"):
    raw_path = DATABASE_URL.replace("sqlite:///", "")
    dir_name = os.path.dirname(raw_path)
    if dir_name:
        os.makedirs(dir_name, exist_ok=True)

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
    echo=False
)

# Configurable journal mode: default to DELETE in container/Docker mounts, WAL locally
SQLITE_JOURNAL_MODE = os.getenv(
    "SQLITE_JOURNAL_MODE",
    "DELETE" if (os.path.exists("/data") or (os.name != "nt" and os.path.isdir("/data"))) else "WAL"
)

# Configure SQLite pragmas safely
@event.listens_for(engine, "connect")
def set_sqlite_pragma(dbapi_connection, connection_record):
    cursor = dbapi_connection.cursor()
    # WAL mode requires shared memory primitives (mmap) that fail on Docker Windows bind mounts.
    # Attempt configured journal mode, fallback to DELETE if unsupported.
    try:
        cursor.execute(f"PRAGMA journal_mode={SQLITE_JOURNAL_MODE}")
    except Exception:
        try:
            cursor.execute("PRAGMA journal_mode=DELETE")
        except Exception:
            pass
    try:
        cursor.execute("PRAGMA synchronous=NORMAL")
    except Exception:
        pass
    try:
        cursor.execute("PRAGMA busy_timeout=5000")
    except Exception:
        pass
    cursor.close()

def run_migrations():
    """
    Lightweight startup migration:
    Adds generic_name, brand, and last_store columns to items table if missing,
    preserving all existing Phase 1 data.
    """
    with engine.begin() as conn:
        res = conn.exec_driver_sql("SELECT name FROM sqlite_master WHERE type='table' AND name='items';").fetchone()
        if res:
            cols = [row[1] for row in conn.exec_driver_sql("PRAGMA table_info(items);").fetchall()]
            if "generic_name" not in cols:
                conn.exec_driver_sql("ALTER TABLE items ADD COLUMN generic_name TEXT DEFAULT '';")
                conn.exec_driver_sql("CREATE INDEX IF NOT EXISTS ix_items_generic_name ON items (generic_name);")
            if "brand" not in cols:
                conn.exec_driver_sql("ALTER TABLE items ADD COLUMN brand TEXT DEFAULT 'Unbranded';")
            if "last_store" not in cols:
                conn.exec_driver_sql("ALTER TABLE items ADD COLUMN last_store TEXT;")
            
            # Backfill generic_name where empty
            conn.exec_driver_sql("UPDATE items SET generic_name = name WHERE generic_name IS NULL OR generic_name = '';")
            conn.exec_driver_sql("UPDATE items SET brand = 'Unbranded' WHERE brand IS NULL OR brand = '';")

def init_db():
    run_migrations()
    SQLModel.metadata.create_all(engine)

def get_session():
    with Session(engine) as session:
        yield session
