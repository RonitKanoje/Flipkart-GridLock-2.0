import os
import bcrypt as _bcrypt_lib
import psycopg2
from psycopg2.pool import ThreadedConnectionPool
from psycopg2.extras import RealDictCursor
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")

db_pool = ThreadedConnectionPool(1, 20, DATABASE_URL, cursor_factory=RealDictCursor)

POLICE_STATIONS = [
    "hal old airport", "shivajinagar", "upparpet", "malleshwaram", "city market",
    "vijayanagara", "rajajinagar", "jeevanbheemanagar", "mahadevapura", "chikkajala",
    "kodigehalli", "halasur", "k.r. pura", "banaswadi", "chamarajpet", "ashok nagar",
    "mico layout", "magadi road", "whitefield", "high ground", "yeshwanthpura",
    "hebbala", "madiwala", "electronic city", "jayanagara", "jalahalli", "k.s. layout",
    "kengeri", "sheshadripuram", "byatarayanapura", "hulimavu", "pulikeshinagar(f.town)",
    "k.g. halli", "halasuru gate", "cubbon park", "adugodi", "peenya", "bellandur",
    "banashankari", "hsr layout", "sadashivanagar", "hennuru", "wilson garden",
    "devanahalli airport", "basavanagudi", "jnanabharathi", "j.p. nagar", "v.v.puram (c.pet)",
    "yelahanka", "chikkabanavara", "thalagattapura", "r.t. nagar", "kamakshipalya"
]

def hash_password(plain: str) -> str:
    return _bcrypt_lib.hashpw(plain.encode(), _bcrypt_lib.gensalt()).decode()

def verify_password(plain: str, hashed: str) -> bool:
    return _bcrypt_lib.checkpw(plain.encode(), hashed.encode())

def get_db_connection():
    conn = db_pool.getconn()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT 1")
    except (psycopg2.OperationalError, psycopg2.InterfaceError):
        db_pool.putconn(conn, close=True)
        conn = db_pool.getconn()
    return conn

def release_db_connection(conn):
    db_pool.putconn(conn)

def init_db():
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        
        cur.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id       SERIAL PRIMARY KEY,
                username TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                role     TEXT NOT NULL DEFAULT 'station'
            );
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS deployment_orders (
                id                   SERIAL PRIMARY KEY,
                station_id           TEXT NOT NULL,
                instructions         TEXT NOT NULL,
                status               TEXT DEFAULT 'pending',
                before_image_url     TEXT,
                after_image_url      TEXT,
                created_at           TEXT NOT NULL,
                submitted_at         TEXT,
                zone                 TEXT,
                pcis_score           REAL,
                timestamp_generated  TEXT,
                source               TEXT,
                junction_label       TEXT,
                ai_brief             TEXT
            );
        """)

        cur.execute("""
            CREATE INDEX IF NOT EXISTS idx_deployment_orders_station_status 
            ON deployment_orders(station_id, status);
        """)

        cur.execute("""
            CREATE INDEX IF NOT EXISTS idx_deployment_orders_created_at 
            ON deployment_orders(created_at DESC);
        """)

        conn.commit()
        cur.close()
    finally:
        release_db_connection(conn)

def seed_static_data():
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        default_password = hash_password("123456")

        cur.execute("SELECT id FROM users WHERE username = %s", ("admin",))
        if not cur.fetchone():
            cur.execute(
                "INSERT INTO users (username, password, role) VALUES (%s, %s, %s)",
                ("admin", default_password, "admin")
            )

        for station in POLICE_STATIONS:
            cur.execute("SELECT id FROM users WHERE username = %s", (station,))
            if not cur.fetchone():
                cur.execute(
                    "INSERT INTO users (username, password, role) VALUES (%s, %s, %s)",
                    (station, default_password, "station")
                )

        conn.commit()
        cur.close()
    finally:
        release_db_connection(conn)