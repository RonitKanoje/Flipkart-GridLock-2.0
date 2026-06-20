# pyrefly: ignore [missing-import]
from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel
from datetime import datetime, timedelta
import pickle, json, pandas as pd, numpy as np
from scipy.spatial import cKDTree
import os, sqlite3
from dotenv import load_dotenv
from groq import Groq
from objectDetection.detector import (
    CameraDetector,
    traffic_status,
    status_lock
)
from jose import JWTError, jwt
from typing import Optional
import bcrypt as _bcrypt_lib


load_dotenv()
groq_client = Groq(api_key=os.getenv("GROQ_API_KEY"))

import cloudinary
import cloudinary.uploader
from fastapi import File, UploadFile

# Configure Cloudinary from .env
cloudinary.config(
    cloud_name=os.getenv("CLOUDINARY_CLOUD_NAME"),
    api_key=os.getenv("CLOUDINARY_API_KEY"),
    api_secret=os.getenv("CLOUDINARY_API_SECRET"),
    secure=True
)


# ─────────────────────────────────────────────────────────────
# AUTH CONFIG
# ─────────────────────────────────────────────────────────────
SECRET_KEY = os.getenv("JWT_SECRET_KEY", "gridlock-super-secret-key-bengaluru-2024")
ALGORITHM  = "HS256"
ACCESS_TOKEN_EXPIRE_HOURS = 24

# Use bcrypt directly (compatible with bcrypt 4.x and 5.x)
def hash_password(plain: str) -> str:
    return _bcrypt_lib.hashpw(plain.encode(), _bcrypt_lib.gensalt()).decode()

def verify_password(plain: str, hashed: str) -> bool:
    return _bcrypt_lib.checkpw(plain.encode(), hashed.encode())

security = HTTPBearer(auto_error=False)

# ─────────────────────────────────────────────────────────────
# SQLITE DB — Users
# ─────────────────────────────────────────────────────────────
DB_PATH = os.path.join(os.path.dirname(__file__), "data", "users.db")

POLICE_STATIONS = [
    "adugodi", "ashok nagar", "banashankari", "banaswadi", "basavanagudi",
    "bellandur", "byatarayanapura", "chamarajpet", "chikkabanavara", "chikkajala",
    "city market", "cubbon park", "devanahalli airport", "electronic city",
    "hal old airport", "hsr layout", "halasur", "halasuru gate", "hebbala",
    "hennuru", "high ground", "hulimavu", "j.p. nagar", "jalahalli",
    "jayanagara", "jeevanbheemanagar", "jnanabharathi", "k.g. halli", "k.r. pura",
    "k.s. layout", "kamakshipalya", "kengeri", "kodigehalli", "madiwala",
    "magadi road", "mahadevapura", "malleshwaram", "mico layout", "peenya",
    "pulikeshinagar(f.town)", "r.t. nagar", "rajajinagar", "sadashivanagar",
    "sheshadripuram", "shivajinagar", "thalagattapura", "upparpet",
    "v.v.puram (c.pet)", "vijayanagara", "whitefield", "wilson garden",
    "yelahanka", "yeshwanthpura"
]

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    """Create users table and seed default accounts on first run."""
    conn = get_db_connection()
    cur  = conn.cursor()
    cur.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id       INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            role     TEXT NOT NULL DEFAULT 'station'
        )
    """)

    conn.commit()

    default_password = hash_password("123456")

    # Seed admin
    cur.execute("SELECT id FROM users WHERE username = ?", ("admin",))
    if not cur.fetchone():
        cur.execute(
            "INSERT INTO users (username, password, role) VALUES (?, ?, ?)",
            ("admin", default_password, "admin")
        )

    # Seed 53 police stations
    for station in POLICE_STATIONS:
        cur.execute("SELECT id FROM users WHERE username = ?", (station,))
        if not cur.fetchone():
            cur.execute(
                "INSERT INTO users (username, password, role) VALUES (?, ?, ?)",
                (station, default_password, "station")
            )
    cur.execute("""
        CREATE TABLE IF NOT EXISTS deployment_orders (
            id               INTEGER PRIMARY KEY AUTOINCREMENT,
            station_id       TEXT NOT NULL,
            instructions     TEXT NOT NULL,
            status           TEXT DEFAULT 'pending',
            before_image_url TEXT,
            after_image_url  TEXT,
            created_at       TEXT NOT NULL,
            submitted_at     TEXT
        )
    """)

    # Dynamic schema migration — adds new columns if not present
    cur.execute("PRAGMA table_info(deployment_orders)")
    existing_columns = [row["name"] for row in cur.fetchall()]
    new_cols = {
        "zone":               "TEXT",
        "pcis_score":         "REAL",
        "timestamp_generated": "TEXT",
        "source":             "TEXT",
        "junction_label":     "TEXT",
        "ai_brief":           "TEXT",
    }
    for col_name, col_type in new_cols.items():
        if col_name not in existing_columns:
            cur.execute(f"ALTER TABLE deployment_orders ADD COLUMN {col_name} {col_type}")

    conn.commit()
    conn.close()
    print("[AUTH] Database initialised & users seeded.")

# Run DB init at startup
init_db()

# ─────────────────────────────────────────────────────────────
# JWT HELPERS
# ─────────────────────────────────────────────────────────────
def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    expire = datetime.utcnow() + (expires_delta or timedelta(hours=ACCESS_TOKEN_EXPIRE_HOURS))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

def verify_token(token: str) -> Optional[dict]:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except JWTError:
        return None

def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    if not credentials:
        raise HTTPException(status_code=401, detail="Not authenticated")
    payload = verify_token(credentials.credentials)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    return payload

# ─────────────────────────────────────────────────────────────
# AUTH PYDANTIC MODELS
# ─────────────────────────────────────────────────────────────
class LoginRequest(BaseModel):
    username: str
    password: str

class SignupRequest(BaseModel):
    username: str
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    username: str
    role: str

class CreateOrderRequest(BaseModel):
    station_id: str
    instructions: str

class DispatchOrderRequest(BaseModel):
    station_id: str
    zone: str
    pcis_score: float
    instructions: Optional[str] = None
    source: str
    junction_label: Optional[str] = None
    ai_brief: Optional[str] = None

def zone_to_station_id(zone: str) -> str:
    return zone.strip().lower()

app = FastAPI(title="ParkSense Bengaluru API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

# ─────────────────────────────────────────────────────────────
# AUTH ENDPOINTS
# ─────────────────────────────────────────────────────────────
@app.post("/api/auth/login", response_model=TokenResponse)
def login(req: LoginRequest):
    conn = get_db_connection()
    cur  = conn.cursor()
    cur.execute("SELECT * FROM users WHERE username = ?", (req.username.strip().lower(),))
    user = cur.fetchone()
    conn.close()
    if not user or not verify_password(req.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    token = create_access_token({"sub": user["username"], "role": user["role"]})
    return TokenResponse(access_token=token, token_type="bearer", username=user["username"], role=user["role"])

@app.post("/api/auth/signup", response_model=TokenResponse)
def signup(req: SignupRequest):
    username = req.username.strip().lower()
    if len(username) < 3:
        raise HTTPException(status_code=400, detail="Username must be at least 3 characters")
    if len(req.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    conn = get_db_connection()
    cur  = conn.cursor()
    cur.execute("SELECT id FROM users WHERE username = ?", (username,))
    if cur.fetchone():
        conn.close()
        raise HTTPException(status_code=409, detail="Username already exists")
    hashed = hash_password(req.password)
    cur.execute("INSERT INTO users (username, password, role) VALUES (?, ?, ?)", (username, hashed, "user"))
    conn.commit()
    conn.close()
    token = create_access_token({"sub": username, "role": "user"})
    return TokenResponse(access_token=token, token_type="bearer", username=username, role="user")

@app.get("/api/auth/me")
def get_me(current_user: dict = Depends(get_current_user)):
    return {"username": current_user["sub"], "role": current_user.get("role", "user")}

# ─────────────────────────────────────────────────────────────
# STATION ENDPOINTS
# ─────────────────────────────────────────────────────────────

@app.get("/api/station/orders")
def get_station_orders(current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "station":
        raise HTTPException(status_code=403, detail="Access denied")
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute(
        "SELECT * FROM deployment_orders WHERE station_id = ? AND status = 'pending' ORDER BY created_at DESC",
        (current_user["sub"],)
    )
    rows = cur.fetchall()
    conn.close()
    return [
        {
            "id": r["id"],
            "station_id": r["station_id"],
            "instructions": r["instructions"],
            "status": r["status"],
            "before_image_url": r["before_image_url"],
            "after_image_url": r["after_image_url"],
            "created_at": r["created_at"],
            "submitted_at": r["submitted_at"],
            "zone": r["zone"] if "zone" in r.keys() else None,
            "pcis_score": r["pcis_score"] if "pcis_score" in r.keys() else None,
            "source": r["source"] if "source" in r.keys() else None,
            "timestamp_generated": r["timestamp_generated"] if "timestamp_generated" in r.keys() else None,
            "ai_brief": r["ai_brief"] if "ai_brief" in r.keys() else None,
        }
        for r in rows
    ]

@app.post("/api/station/orders/{order_id}/submit")
def submit_order_report(
    order_id: int,
    before_image: UploadFile = File(...),
    after_image: UploadFile = File(...),
    current_user: dict = Depends(get_current_user)
):
    if current_user.get("role") != "station":
        raise HTTPException(status_code=403, detail="Access denied")

    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute("SELECT * FROM deployment_orders WHERE id = ?", (order_id,))
    order = cur.fetchone()
    if not order:
        conn.close()
        raise HTTPException(status_code=404, detail="Order not found")
    if order["station_id"] != current_user["sub"]:
        conn.close()
        raise HTTPException(status_code=403, detail="Access denied to this order")

    try:
        before_upload = cloudinary.uploader.upload(
            before_image.file,
            folder="gridlock/orders/",
            resource_type="image"
        )
        before_url = before_upload.get("secure_url")

        after_upload = cloudinary.uploader.upload(
            after_image.file,
            folder="gridlock/orders/",
            resource_type="image"
        )
        after_url = after_upload.get("secure_url")
    except Exception as e:
        conn.close()
        raise HTTPException(status_code=500, detail=f"Image upload failed: {str(e)}")

    submitted_at = datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%S")
    cur.execute(
        """
        UPDATE deployment_orders
        SET status = 'completed',
            before_image_url = ?,
            after_image_url  = ?,
            submitted_at     = ?
        WHERE id = ?
        """,
        (before_url, after_url, submitted_at, order_id)
    )
    conn.commit()
    conn.close()
    return {
        "message": "Order completed successfully",
        "order_id": order_id,
        "before_image_url": before_url,
        "after_image_url": after_url,
        "submitted_at": submitted_at
    }

@app.get("/api/station/profile")
def get_station_profile(current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "station":
        raise HTTPException(status_code=403, detail="Access denied")
    station_name = current_user["sub"]
    hash_val = sum(ord(c) for c in station_name)
    officers     = 15 + (hash_val % 20)   # 15–34
    tow_vehicles = 2  + (hash_val % 6)    # 2–7
    return {
        "station_id":   station_name,
        "station_name": station_name.title() + " Police Station",
        "officers":     officers,
        "tow_vehicles": tow_vehicles,
        "zone":         station_name.title()
    }

# ─────────────────────────────────────────────────────────────
# ADMIN ENDPOINTS
# ─────────────────────────────────────────────────────────────

@app.post("/api/admin/orders")
def create_deployment_order(req: CreateOrderRequest, current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Access denied")
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute("SELECT id FROM users WHERE username = ? AND role = 'station'", (req.station_id.strip().lower(),))
    if not cur.fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="Target station not found")
    created_at = datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%S")
    cur.execute(
        "INSERT INTO deployment_orders (station_id, instructions, status, created_at) VALUES (?, ?, ?, ?)",
        (req.station_id.strip().lower(), req.instructions, "pending", created_at)
    )
    order_id = cur.lastrowid
    conn.commit()
    conn.close()
    return {
        "id": order_id,
        "station_id": req.station_id,
        "instructions": req.instructions,
        "status": "pending",
        "created_at": created_at
    }

@app.post("/api/admin/dispatch")
def dispatch_order(req: DispatchOrderRequest, current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Access denied")

    station_id = zone_to_station_id(req.station_id)
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute("SELECT id FROM users WHERE username = ? AND role = 'station'", (station_id,))
    if not cur.fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail=f"Target station '{station_id}' not found")

    created_at = datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%S")

    # Determine ai_brief
    ai_brief = req.ai_brief
    if req.source == 'alerts':
        # Generate brief via Groq; fall back to plaintext if LLM fails
        try:
            hour = datetime.utcnow().hour
            if 5 <= hour < 10:
                time_slot = "morning peak (05:00–10:00)"
            elif 10 <= hour < 16:
                time_slot = "midday (10:00–16:00)"
            elif 16 <= hour < 21:
                time_slot = "evening peak (16:00–21:00)"
            else:
                time_slot = "late night (21:00–05:00)"

            pcis_tier = "CRITICAL" if req.pcis_score >= 80 else "HIGH" if req.pcis_score >= 60 else "MODERATE" if req.pcis_score >= 40 else "LOW"

            alert_prompt = f"""You are a traffic enforcement advisor for Bengaluru Traffic Police.
Generate a concise field deployment order. Use exact numbers. No markdown.

ALERT DATA:
Zone: {req.zone}
Time Slot: {time_slot}
PCIS Score: {req.pcis_score} ({pcis_tier})
Available Resources: 5 officers, 2 tow vehicles

Generate exactly this format:

SITUATION:
[2 sentences describing the congestion situation in {req.zone} with PCIS {req.pcis_score}]

DEPLOYMENT ORDER:
1. Assign 5 officers to {req.zone} main junction for the {time_slot}
2. Deploy 2 tow vehicles targeting illegally parked vehicles
3. Activate no-parking enforcement on main arterial roads
4. Place barricade at primary junction entry point
5. Report back within 30 minutes with situation update

EXPECTED OUTCOME:
- PCIS should drop from {req.pcis_score} toward acceptable levels
- Clear primary junction within 20 minutes"""

            llm_resp = groq_client.chat.completions.create(
                model="llama-3.3-70b-versatile",
                messages=[{"role": "user", "content": alert_prompt}],
                max_tokens=250,
                temperature=0.4
            )
            ai_brief = llm_resp.choices[0].message.content.strip()
        except Exception as llm_err:
            print(f"[DISPATCH] Groq failed, using fallback brief: {llm_err}")
            pcis_tier = "CRITICAL" if req.pcis_score >= 80 else "HIGH" if req.pcis_score >= 60 else "MODERATE" if req.pcis_score >= 40 else "LOW"
            ai_brief = (
                f"SITUATION:\n"
                f"Zone {req.zone} is experiencing {pcis_tier} congestion with PCIS score {req.pcis_score}. "
                f"Immediate enforcement action is required.\n\n"
                f"DEPLOYMENT ORDER:\n"
                f"1. Assign 5 officers to {req.zone} main junction immediately\n"
                f"2. Deploy 2 tow vehicles to clear illegally parked vehicles\n"
                f"3. Activate no-parking enforcement on main roads\n"
                f"4. Place barricade at primary junction entry point\n"
                f"5. Report situation update within 30 minutes\n\n"
                f"EXPECTED OUTCOME:\n"
                f"- Reduce congestion from PCIS {req.pcis_score} to acceptable levels\n"
                f"- Clear primary junction within 20 minutes"
            )

    instructions = req.instructions or (ai_brief[:120] + "..." if ai_brief and len(ai_brief) > 120 else ai_brief or "Enforcement deployment order")

    cur.execute(
        """
        INSERT INTO deployment_orders (
            station_id, instructions, status, created_at,
            zone, pcis_score, timestamp_generated, source, junction_label, ai_brief
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            station_id, instructions, "pending", created_at,
            req.zone, req.pcis_score, created_at, req.source, req.junction_label, ai_brief
        )
    )
    order_id = cur.lastrowid
    conn.commit()
    conn.close()
    return {
        "id": order_id,
        "station_id": station_id,
        "instructions": instructions,
        "status": "pending",
        "created_at": created_at,
        "zone": req.zone,
        "pcis_score": req.pcis_score,
        "timestamp_generated": created_at,
        "source": req.source,
        "junction_label": req.junction_label,
        "ai_brief": ai_brief,
    }


@app.get("/api/admin/activity")
def get_all_activity(current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Access denied")
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute("SELECT * FROM deployment_orders ORDER BY created_at DESC")
    rows = cur.fetchall()
    conn.close()
    return [dict(row) for row in rows]


@app.post("/api/admin/orders/{order_id}/approve")
def approve_order(order_id: int, current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Access denied")
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute("SELECT id, status FROM deployment_orders WHERE id = ?", (order_id,))
    row = cur.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Order not found")
    cur.execute("UPDATE deployment_orders SET status = 'approved' WHERE id = ?", (order_id,))
    conn.commit()
    conn.close()
    return {"message": "Order approved successfully", "order_id": order_id}


@app.post("/api/admin/orders/{order_id}/discard")
def discard_order(order_id: int, current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Access denied")
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute("SELECT id FROM deployment_orders WHERE id = ?", (order_id,))
    row = cur.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Order not found")
    # Status update only — row is never deleted
    cur.execute("UPDATE deployment_orders SET status = 'discarded' WHERE id = ?", (order_id,))
    conn.commit()
    conn.close()
    return {"message": "Order discarded", "order_id": order_id}


with open('data/best_model.pkl', 'rb') as f:
    best_model = pickle.load(f)
with open('data/label_encoder_station.pkl', 'rb') as f:
    le_station = pickle.load(f)
with open('data/feature_list.json', 'r') as f:
    ALL_FEATURES = json.load(f)

pcis_df = pd.read_csv('data/pcis_scores.csv')
pincode_stats = pd.read_csv('data/pincode_stats_detailed.csv')
violations_df = pd.read_csv('data/violations_clean.csv')

pincode_area_path = os.path.join(os.path.dirname(__file__), 'data', 'pincode_area.csv')
pincode_area_map = {}
if os.path.exists(pincode_area_path):
    try:
        pincode_area_df = pd.read_csv(pincode_area_path)
        pincode_area_df['pincode'] = pincode_area_df['pincode'].astype(str).str.strip()
        pincode_area_df['area_name'] = pincode_area_df['area_name'].fillna('').astype(str).str.strip()
        pincode_area_map = {
            row['pincode']: row['area_name']
            for _, row in pincode_area_df.iterrows()
            if row['pincode'] and row['area_name']
        }
    except Exception as e:
        print(f"[DATA] Failed to load pincode area mapping: {e}")

zone_dict = {z: row for z, row in pcis_df.set_index('police_station').iterrows()}

import math

def haversine(lat1, lon1, lat2, lon2):
    R = 6371
    p = math.radians
    a = math.sin((p(lat2)-p(lat1))/2)**2 + \
        math.cos(p(lat1))*math.cos(p(lat2))*math.sin((p(lon2)-p(lon1))/2)**2
    return 2*R*math.asin(math.sqrt(a))


def normalize_pincode(value):
    if value is None:
        return None
    if isinstance(value, float) and np.isnan(value):
        return None
    try:
        return str(int(float(str(value).strip())))
    except Exception:
        return str(value).strip()


def enrich_top_pincodes(top_pincodes):
    enriched = []
    for pin in top_pincodes:
        pincode_key = normalize_pincode(pin.get('pincode'))
        area_name = pincode_area_map.get(pincode_key) if pincode_key else None
        enriched.append({
            **pin,
            'area_name': area_name or None,
        })
    return enriched


class PredictionRequest(BaseModel):
    zone: str
    datetime_str: str   # IST time, e.g. "2024-03-15T23:00:00"

class EnforcementRequest(BaseModel):
    zone: str
    datetime_str: str   # IST time
    enforcement_boost_pct: float

class LLMRecommendRequest(BaseModel):
    zone: str
    datetime_str: str
    enforcement_boost_pct: float

# 1st Api endpoint for the prediction
@app.post("/api/predict")
def predict(req: PredictionRequest):
    try:
        if req.zone not in le_station.classes_:
            raise HTTPException(status_code=400, detail=f"Unknown zone: {req.zone}")
        
        # Parse as IST directly — no timezone conversion needed
        dt = datetime.fromisoformat(req.datetime_str.replace('Z', ''))
        hour = dt.hour
        day_of_week = dt.weekday()
        day_of_month = dt.day
        hour_sin = np.sin(2 * np.pi * hour / 24)
        hour_cos = np.cos(2 * np.pi * hour / 24)
        dow_sin = np.sin(2 * np.pi * day_of_week / 7)
        dow_cos = np.cos(2 * np.pi * day_of_week / 7)
        is_weekend = 1 if day_of_week >= 5 else 0
        is_night = 1 if (hour >= 22 or hour <= 5) else 0
        
        police_station_encoded = le_station.transform([req.zone])[0]
        zone_row = zone_dict[req.zone]
        zone_violation_rate = float(zone_row['zone_violation_rate'])
        zone_severity_avg = float(zone_row['zone_severity_avg'])
        zone_repeat_offender_pct = float(zone_row['zone_repeat_offender_pct'])
        
        zone_v = violations_df[violations_df['police_station'] == req.zone]
        pct_at_junction = float(zone_v['is_at_junction'].mean()) if len(zone_v) > 0 else 0.4
        avg_violations_per_incident = 1.2
        
        HOUR_WEIGHTS = {
            0:0.8, 1:0.9, 2:1.0, 3:0.9, 4:0.8, 5:0.7,
            6:0.6, 7:0.7, 8:1.2, 9:1.3, 10:1.5, 11:1.4,
            12:1.1, 13:0.9, 14:0.7, 15:0.6, 16:0.5, 17:0.5,
            18:0.5, 19:0.4, 20:0.3, 21:0.4, 22:0.7, 23:0.8
        }

        avg_hourly = zone_violation_rate / 24
        hourly_weight = HOUR_WEIGHTS.get(hour, 1.0)
        scaled_avg = avg_hourly * hourly_weight
        feature_values = {
            'hour': hour, 'hour_sin': hour_sin, 'hour_cos': hour_cos,
            'day_of_week': day_of_week, 'dow_sin': dow_sin, 'dow_cos': dow_cos,
            'is_weekend': is_weekend, 'day_of_month': day_of_month, 'is_night': is_night,
            'police_station_encoded': police_station_encoded,
            'zone_violation_rate': zone_violation_rate, 'zone_severity_avg': zone_severity_avg,
            'zone_repeat_offender_pct': zone_repeat_offender_pct,
            'avg_severity': zone_severity_avg, 'avg_vehicle_size': 2.5,
            'pct_at_junction': pct_at_junction, 'pct_repeat_offender': zone_repeat_offender_pct,
            'avg_violations_per_incident': avg_violations_per_incident,
            'violations_prev_day': scaled_avg, 'violations_prev_week': scaled_avg,
            'violations_prev_hour': scaled_avg * 0.8, 'rolling_7day_avg': zone_violation_rate,
        }
        
        X = np.array([[feature_values[f] for f in ALL_FEATURES]])
        predicted_violations = max(3, int(best_model.predict(X)[0]))
        
        pcis = float(zone_row['PCIS'])
        priority_tier = str(zone_row['priority_tier'])
        estimated_speed_kmh = float(zone_row['estimated_speed_kmh'])
        capacity_loss_pct = float(zone_row['capacity_loss_pct'])
        lat = float(zone_row['center_lat'])
        lon = float(zone_row['center_lon'])
        
        zone_violations = violations_df[violations_df['police_station'] == req.zone]
        junction_breakdown = []
        if len(zone_violations) > 0:
            pct_junction = (zone_violations['is_at_junction'] == 1).sum() / len(zone_violations)
            if pct_junction > 0.5:
                junctions = zone_violations[zone_violations['is_at_junction'] == 1]
                if len(junctions) > 0 and 'cluster_id' in junctions.columns:
                    j_agg = junctions.groupby('cluster_id').agg({
                        'latitude': ['count', 'mean'], 'longitude': 'mean'
                    }).reset_index()
                    j_agg.columns = ['cluster_id', 'violations', 'lat', 'lon']
                    for _, row in j_agg.head(5).iterrows():
                        junction_breakdown.append({
                            'junction': f"Hotspot {int(row['cluster_id'])}", 'violations': int(row['violations']),
                            'lat': float(row['lat']), 'lon': float(row['lon']),
                        })
        
        zone_pincodes = pincode_stats[pincode_stats['police_station'] == req.zone].sort_values('PCIS', ascending=False).head(5)
        top_pincodes = []
        for _, row in zone_pincodes.iterrows():
            top_pincodes.append({
                'pincode': str(int(row['pincode'])),
                'violations': int(row['violations']),
                'pcis': float(row['PCIS']),
                'avg_severity': float(row['avg_severity']),
                'lat': float(row['center_lat']),
                'lon': float(row['center_lon'])
            })
        top_pincodes = enrich_top_pincodes(top_pincodes)
        
        return {
            'zone': req.zone, 'predicted_violations': predicted_violations, 'pcis': pcis,
            'priority_tier': priority_tier, 'estimated_speed_kmh': estimated_speed_kmh,
            'capacity_loss_pct': capacity_loss_pct, 'lat': lat, 'lon': lon,
            'junction_breakdown': junction_breakdown, 'top_pincodes': top_pincodes,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/recommend")
def recommend(req: EnforcementRequest):
    try:
        enforcement_boost = req.enforcement_boost_pct
        reduction = min(enforcement_boost * 0.6, 70)
        primary_pred = predict(PredictionRequest(zone=req.zone, datetime_str=req.datetime_str))
        base_violations = primary_pred['predicted_violations']
        base_pcis = primary_pred['pcis']
        reduced_violations = max(1, int(base_violations * (1 - reduction / 100)))
        reduced_pcis = max(5, int(base_pcis * (1 - reduction / 100)))
        officers_required = max(2, int(np.ceil(reduced_violations / 50)))
        tow_vehicles_required = max(1, int(np.ceil(reduced_violations / 30)))
        return {
            'zone': req.zone, 'enforcement_level': enforcement_boost, 'base_violations': base_violations,
            'reduced_violations': reduced_violations, 'base_pcis': base_pcis, 'reduced_pcis': reduced_pcis,
            'officers_recommended': officers_required, 'tow_vehicles_recommended': tow_vehicles_required,
            'estimated_capacity_recovery_pct': min(100, reduction * 0.8),
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# 2nd api endpoint for the llm recommendation system
@app.post("/api/recommend/llm")
def recommend_llm(req: LLMRecommendRequest):
    try:
        # Reuse existing endpoints
        pred = predict(PredictionRequest(zone=req.zone, datetime_str=req.datetime_str))
        base = recommend(EnforcementRequest(
            zone=req.zone,
            datetime_str=req.datetime_str,
            enforcement_boost_pct=req.enforcement_boost_pct
        ))

        prompt = f"""You are a traffic enforcement advisor for Bengaluru Traffic Police.
Generate a specific field deployment order. Use exact numbers from the data.
Do not use generic phrases like "focus on enforcement" or "deploy resources".

ZONE DATA:
Zone: {req.zone}
Time: {req.datetime_str}
Predicted violations this hour: {pred['predicted_violations']}
PCIS Score: {pred['pcis']} ({pred['priority_tier']})
Road speed: {pred['estimated_speed_kmh']} km/h (normal: 40 km/h)
Capacity loss: {pred['capacity_loss_pct']}%
After {req.enforcement_boost_pct}% enforcement:
  Violations reduced to: {base['reduced_violations']}
  PCIS reduced to: {base['reduced_pcis']}
Officers available: {base['officers_recommended']}
Tow vehicles available: {base['tow_vehicles_recommended']}

Generate exactly this format, no markdown, no extra text:

SITUATION:
[2 sentences with specific numbers about current congestion in {req.zone}]

DEPLOYMENT ORDER:
1. Assign {base['officers_recommended']} officers to {req.zone} main junction from [derive time window from {req.datetime_str}]
2. Deploy {base['tow_vehicles_recommended']} tow vehicle(s) targeting [suggest specific vehicle type based on zone - buses/autos/trucks]
3. Activate no-parking enforcement on [suggest main road type for this zone]
4. Place barricade at primary junction entry point
5. Increase patrol frequency to every [suggest interval] minutes

EXPECTED OUTCOME:
- Violations drop from {pred['predicted_violations']} to {base['reduced_violations']} this hour
- PCIS improves from {pred['pcis']} to {base['reduced_pcis']}
- Estimated capacity recovery: {base['estimated_capacity_recovery_pct']}%
- Road speed projected to recover to {round(40 * (1 - base['reduced_pcis']/200), 1)} km/h"""

        print("Calling Gemini...")
        response = groq_client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[{"role": "user", "content": prompt}],
            max_tokens=250,
            temperature=0.4
        )
        llm_brief = response.choices[0].message.content.strip()
        print("Groq response:", llm_brief[:100])

        return {
            **base,
            "llm_brief": llm_brief,
            "llm_available": True,
            "top_pincodes": pred.get("top_pincodes", []),
            "lat": pred["lat"],
            "lon": pred["lon"]
        }

    except Exception as e:
        print("LLM ERROR:", str(e))
        # Always fall back to static recommendation — never break the demo
        try:
            base = recommend(EnforcementRequest(
                zone=req.zone,
                datetime_str=req.datetime_str,
                enforcement_boost_pct=req.enforcement_boost_pct
            ))
            return {**base, "llm_brief": None, "llm_available": False}
        except Exception as e2:
            raise HTTPException(status_code=500, detail=str(e2))



# 3rd api endpoint for spillover
@app.post("/api/spillover")
def spillover(req: PredictionRequest):
    primary = predict(req)
    
    zone_row = pcis_df[pcis_df['police_station'] == req.zone].iloc[0]
    center_lat = float(zone_row['center_lat'])
    center_lon = float(zone_row['center_lon'])
    
    neighbors = []
    for _, row in pcis_df.iterrows():
        if row['police_station'] == req.zone:
            continue
        dist = haversine(center_lat, center_lon, 
                        float(row['center_lat']), float(row['center_lon']))
        if dist <= 4.0:
            neighbor_pred = predict(PredictionRequest(
                zone=row['police_station'],
                datetime_str=req.datetime_str
            ))
            spillover_factor = max(0, 1 - (dist / 4.0))
            neighbor_pred['spillover_impact'] = round(
                neighbor_pred['pcis'] * spillover_factor * 0.3, 1)
            neighbor_pred['distance_km'] = round(dist, 2)
            neighbors.append(neighbor_pred)
    
    neighbors.sort(key=lambda x: x['spillover_impact'], reverse=True)
    
    return {
        'primary_zone': primary,
        'affected_neighbors': neighbors[:4],
        'total_affected_zones': len(neighbors),
        'city_wide_impact': round(
            sum(n['spillover_impact'] for n in neighbors), 1)
    }


# 4th api endpoint for comparison of the historical avg vs the given date
@app.get("/api/historical/{zone}/{hour}")
def historical_pattern(zone: str, hour: int):
    zone_violations = pd.read_csv('data/violations_clean.csv')
    zone_data = zone_violations[
        (zone_violations['police_station'] == zone) &
        (zone_violations['hour'] == hour)
    ]
    
    daily_avg = len(zone_data) / zone_data['date'].nunique() if len(zone_data) > 0 else 0
    
    dow_pattern = zone_data.groupby('day_of_week').size()
    peak_day = int(dow_pattern.idxmax()) if len(dow_pattern) > 0 else 0
    
    day_names = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
    
    return {
        'zone': zone,
        'hour': hour,
        'avg_violations_this_hour': round(daily_avg, 1),
        'peak_day_of_week': day_names[peak_day],
        'hourly_pattern': dow_pattern.to_dict(),
        'worst_violation_type': zone_data['violation_type_primary'].mode()[0] 
                                if len(zone_data) > 0 else 'WRONG PARKING'
    }


# 5th api endpoint for the alerts in 15 min polling intervals
@app.get("/api/alerts")
def get_alerts():
    from datetime import datetime
    current_hour = datetime.now().hour
    current_dt = datetime.now().strftime("%Y-%m-%dT%H:00:00")
    
    alerts = []
    for _, row in pcis_df.iterrows():
        zone = row['police_station']
        pred = predict(PredictionRequest(
            zone=zone,
            datetime_str=current_dt
        ))
        alerts.append({
            'zone': zone,
            'pcis': pred['pcis'],
            'predicted_violations': pred['predicted_violations'],
            'level': pred['priority_tier'],
            'lat': pred['lat'],
            'lon': pred['lon'],
            'message': f"{zone} is approaching critical congestion — {pred['predicted_violations']} violations predicted this hour"
        })
    
    alerts.sort(key=lambda x: x['pcis'], reverse=True)
    top_5 = alerts[:5]
    return {
        'timestamp': current_dt,
        'critical_zones': top_5,
        'total_critical': len(top_5)
    }


# 6th api endpoint for the zones 
@app.get("/api/zones")
def get_zones():
    return {'zones': sorted(le_station.classes_.tolist())}



# 7th api endpoint for the summary
@app.get("/api/summary")
def get_summary():
    with open('data/summary_stats.json', 'r') as f:
        return json.load(f)

## OBJECT DETECTION 
@app.get("/traffic-status")
def get_all_traffic_status():
    with status_lock:
        # shallow copy is enough - inner dicts are replaced wholesale on each update
        return dict(traffic_status)


@app.get("/traffic-status/{camera_id}")
def get_camera_traffic_status(camera_id: str):
    with status_lock:
        if camera_id not in traffic_status:
            raise HTTPException(status_code=404, detail=f"Unknown camera_id '{camera_id}'")
        return traffic_status[camera_id]

if __name__ == '__main__':
    import uvicorn
    uvicorn.run(app, host='0.0.0.0', port=7860)


@app.get("/api/heatmap-data")
def heatmap_data():
    violations_df = pd.read_csv('data/violations_clean.csv')
    points = violations_df[['latitude', 'longitude', 'violation_severity']].values.tolist()
    return {"points": points}
