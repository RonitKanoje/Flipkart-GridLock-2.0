import os
import json
import math
import pickle
import random
import warnings
from datetime import datetime, timedelta
from typing import Optional

import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Depends, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel
from jose import JWTError, jwt
from dotenv import load_dotenv
from groq import Groq
import cloudinary
import cloudinary.uploader

warnings.filterwarnings('ignore', category=UserWarning, module='sklearn')

from database import (
    get_db_connection, release_db_connection, init_db,
    hash_password, verify_password,
    save_or_update_thread, append_message, get_thread_messages,
)

load_dotenv()
init_db()

groq_client = Groq(api_key=os.getenv("GROQ_API_KEY"))

cloudinary.config(
    cloud_name=os.getenv("CLOUDINARY_CLOUD_NAME"),
    api_key=os.getenv("CLOUDINARY_API_KEY"),
    api_secret=os.getenv("CLOUDINARY_API_SECRET"),
    secure=True
)

try:
    from objectDetection.detector import CameraDetector, traffic_status, status_lock
except ImportError:
    import threading
    status_lock = threading.Lock()
    traffic_status = {}
    CameraDetector = None

try:
    if CameraDetector is not None:
        camera1_detector = CameraDetector(
            camera_id="camera1",
            video_path="objectDetection/Videos/video1.mp4",
            mask_path="objectDetection/Masks/mask1.png"
        )
        camera2_detector = CameraDetector(
            camera_id="camera2",
            video_path="objectDetection/Videos/video2.mp4",
            mask_path="objectDetection/Masks/mask2.png"
        )
        camera1_detector.start()
        camera2_detector.start()
except Exception:
    pass

_alerts_cache = {'data': None, 'timestamp': None}
CACHE_TTL_SECONDS = 300

def get_cached_alerts():
    if _alerts_cache['data'] is None or _alerts_cache['timestamp'] is None:
        return None
    age = (datetime.utcnow() - _alerts_cache['timestamp']).total_seconds()
    return _alerts_cache['data'] if age < CACHE_TTL_SECONDS else None

def set_cached_alerts(data):
    global _alerts_cache
    _alerts_cache = {'data': data, 'timestamp': datetime.utcnow()}

SECRET_KEY = os.getenv("JWT_SECRET_KEY", "gridlock-super-secret-key-bengaluru-2024")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_HOURS = 24

security = HTTPBearer(auto_error=False)

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    expire = datetime.utcnow() + (expires_delta or timedelta(hours=ACCESS_TOKEN_EXPIRE_HOURS))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

def verify_token(token: str) -> Optional[dict]:
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError:
        return None

def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    if not credentials:
        raise HTTPException(status_code=401, detail="Not authenticated")
    payload = verify_token(credentials.credentials)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    return payload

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

class PredictionRequest(BaseModel):
    zone: str
    datetime_str: str

class EnforcementRequest(BaseModel):
    zone: str
    datetime_str: str
    enforcement_boost_pct: float

class LLMRecommendRequest(BaseModel):
    zone: str
    datetime_str: str
    enforcement_boost_pct: float

# ── Conversation models ────────────────────────────────────────────

CHAT_CONTEXT_TYPES = ("general", "pdf", "youtube", "video", "audio")
ANALYST_DATASET_TYPES = ("csv", "excel")

class ChatRequest(BaseModel):
    thread_id: str
    message: str
    context_type: str = "general"   # "general" | "pdf" | "youtube" | "video" | "audio"
    context_data: Optional[str] = None   # raw text extracted from the source doc/URL

class AnalystRequest(BaseModel):
    thread_id: str
    message: str
    dataset_type: str = "csv"            # "csv" | "excel"
    dataset_preview: Optional[str] = None  # stringified CSV/table sample

class ThreadDeleteResponse(BaseModel):
    thread_id: str
    deleted: bool

def zone_to_station_id(zone: str) -> str:
    return zone.strip().lower()

app = FastAPI(title="TrafficSort AI - Bengaluru API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

with open('data/best_model.pkl', 'rb') as f:
    best_model = pickle.load(f)
with open('data/label_encoder_station.pkl', 'rb') as f:
    le_station = pickle.load(f)
with open('data/feature_list.json', 'r') as f:
    ALL_FEATURES = json.load(f)

pcis_df = pd.read_csv('data/pcis_scores.csv')
pincode_stats = pd.read_csv('data/pincode_stats_detailed.csv')
violations_df = pd.read_csv('data/violations_clean.csv')
zone_dict = {z: row for z, row in pcis_df.set_index('police_station').iterrows()}

pincode_area_map = {}
pincode_area_path = os.path.join(os.path.dirname(__file__), 'data', 'pincode_area.csv')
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
    except Exception:
        pass

def haversine(lat1, lon1, lat2, lon2):
    R = 6371
    p = math.radians
    a = math.sin((p(lat2)-p(lat1))/2)**2 + math.cos(p(lat1))*math.cos(p(lat2))*math.sin((p(lon2)-p(lon1))/2)**2
    return 2*R*math.asin(math.sqrt(a))

def normalize_pincode(value):
    if value is None or (isinstance(value, float) and np.isnan(value)):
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
        enriched.append({**pin, 'area_name': area_name or None})
    return enriched

def _execute_prediction(zone: str, datetime_str: str) -> dict:
    if zone not in le_station.classes_:
        raise HTTPException(status_code=400, detail=f"Unknown zone: {zone}")
    
    dt = datetime.fromisoformat(datetime_str.replace('Z', ''))
    hour = dt.hour
    day_of_week = dt.weekday()
    day_of_month = dt.day
    
    hour_sin, hour_cos = np.sin(2 * np.pi * hour / 24), np.cos(2 * np.pi * hour / 24)
    dow_sin, dow_cos = np.sin(2 * np.pi * day_of_week / 7), np.cos(2 * np.pi * day_of_week / 7)
    
    police_station_encoded = le_station.transform([zone])[0]
    zone_row = zone_dict[zone]
    zone_violation_rate = float(zone_row['zone_violation_rate'])
    zone_severity_avg = float(zone_row['zone_severity_avg'])
    zone_repeat_offender_pct = float(zone_row['zone_repeat_offender_pct'])
    
    zone_v = violations_df[violations_df['police_station'] == zone]
    pct_at_junction = float(zone_v['is_at_junction'].mean()) if len(zone_v) > 0 else 0.4
    
    HOUR_WEIGHTS = {
        0:0.8, 1:0.9, 2:1.0, 3:0.9, 4:0.8, 5:0.7, 6:0.6, 7:0.7, 8:1.2, 9:1.3, 10:1.5, 11:1.4,
        12:1.1, 13:0.9, 14:0.7, 15:0.6, 16:0.5, 17:0.5, 18:0.5, 19:0.4, 20:0.3, 21:0.4, 22:0.7, 23:0.8
    }
    scaled_avg = (zone_violation_rate / 24) * HOUR_WEIGHTS.get(hour, 1.0)
    
    feature_values = {
        'hour': hour, 'hour_sin': hour_sin, 'hour_cos': hour_cos,
        'day_of_week': day_of_week, 'dow_sin': dow_sin, 'dow_cos': dow_cos,
        'is_weekend': 1 if day_of_week >= 5 else 0, 'day_of_month': day_of_month, 'is_night': 1 if (hour >= 22 or hour <= 5) else 0,
        'police_station_encoded': police_station_encoded,
        'zone_violation_rate': zone_violation_rate, 'zone_severity_avg': zone_severity_avg,
        'zone_repeat_offender_pct': zone_repeat_offender_pct, 'avg_severity': zone_severity_avg, 'avg_vehicle_size': 2.5,
        'pct_at_junction': pct_at_junction, 'pct_repeat_offender': zone_repeat_offender_pct, 'avg_violations_per_incident': 1.2,
        'violations_prev_day': scaled_avg, 'violations_prev_week': scaled_avg, 'violations_prev_hour': scaled_avg * 0.8, 'rolling_7day_avg': zone_violation_rate,
    }
    
    X = np.array([[feature_values[f] for f in ALL_FEATURES]])
    model_base_pred = max(1.0, float(best_model.predict(X)[0]))

    # 1. Violations: Varied by +/- 20%
    jitter_factor = random.uniform(0.80, 1.20)
    predicted_violations = max(1, int(model_base_pred * jitter_factor))
    
    base_pcis = float(zone_row['PCIS'])
    pcis_jitter_factor = random.uniform(1.0 - (0.20 / 3.0), 1.0 + (0.20 / 3.0))
    
    dynamic_pcis = base_pcis * pcis_jitter_factor
    
    pcis = round(min(95.0, max(10.0, dynamic_pcis)), 1)
    
    pcis_change_pct = (dynamic_pcis - base_pcis) / base_pcis
    
    priority_tier = "CRITICAL" if pcis >= 75 else "HIGH" if pcis >= 55 else "MODERATE" if pcis >= 35 else "LOW"
    
    junction_breakdown = []
    if len(zone_v) > 0 and (zone_v['is_at_junction'] == 1).sum() / len(zone_v) > 0.5:
        junctions = zone_v[zone_v['is_at_junction'] == 1]
        if len(junctions) > 0 and 'cluster_id' in junctions.columns:
            j_agg = junctions.groupby('cluster_id').agg({'latitude': ['count', 'mean'], 'longitude': 'mean'}).reset_index()
            j_agg.columns = ['cluster_id', 'violations', 'lat', 'lon']
            for _, r_j in j_agg.head(5).iterrows():
                j_viol = max(1, int(r_j['violations'] * jitter_factor))
                junction_breakdown.append({'junction': f"Hotspot {int(r_j['cluster_id'])}", 'violations': j_viol, 'lat': float(r_j['lat']), 'lon': float(r_j['lon'])})
    
    all_zone_pincodes = pincode_stats[pincode_stats['police_station'] == zone]
    updated_pincodes = []
    for _, r_p in all_zone_pincodes.iterrows():
        pin_viol = max(1, int(r_p['violations'] * jitter_factor))
        pin_dynamic_pcis = float(r_p['PCIS']) * (1.0 + pcis_change_pct)
        pin_pcis = round(min(95.0, max(10.0, pin_dynamic_pcis)), 1)
        updated_pincodes.append({
            'pincode': str(int(r_p['pincode'])), 
            'violations': pin_viol, 
            'pcis': pin_pcis,
            'avg_severity': float(r_p['avg_severity']), 
            'lat': float(r_p['center_lat']), 
            'lon': float(r_p['center_lon'])
        })
        
    updated_pincodes.sort(key=lambda x: x['pcis'], reverse=True)
    top_pincodes = updated_pincodes[:5]
    
    return {
        'zone': zone, 'predicted_violations': predicted_violations, 'pcis': pcis,
        'priority_tier': priority_tier, 'estimated_speed_kmh': float(zone_row['estimated_speed_kmh']),
        'capacity_loss_pct': float(zone_row['capacity_loss_pct']), 'lat': float(zone_row['center_lat']), 'lon': float(zone_row['center_lon']),
        'junction_breakdown': junction_breakdown, 'top_pincodes': enrich_top_pincodes(top_pincodes),
    }

def _execute_recommendation(zone: str, datetime_str: str, enforcement_boost_pct: float) -> dict:
    reduction = min(enforcement_boost_pct * 0.6, 70)
    primary_pred = _execute_prediction(zone, datetime_str)
    base_violations, base_pcis = primary_pred['predicted_violations'], primary_pred['pcis']
    
    reduced_violations = max(1, int(base_violations * (1 - reduction / 100)))
    reduced_pcis = max(5, int(base_pcis * (1 - reduction / 100)))
    
    return {
        'zone': zone, 'enforcement_level': enforcement_boost_pct, 'base_violations': base_violations,
        'reduced_violations': reduced_violations, 'base_pcis': base_pcis, 'reduced_pcis': reduced_pcis,
        'officers_recommended': max(2, int(np.ceil(reduced_violations / 50))),
        'tow_vehicles_recommended': max(1, int(np.ceil(reduced_violations / 30))),
        'estimated_capacity_recovery_pct': min(100, reduction * 0.8),
    }

@app.post("/api/auth/login", response_model=TokenResponse)
def login(req: LoginRequest):
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT * FROM users WHERE username = %s", (req.username.strip().lower(),))
        user = cur.fetchone()
    finally:
        release_db_connection(conn)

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
    try:
        cur = conn.cursor()
        cur.execute("SELECT id FROM users WHERE username = %s", (username,))
        if cur.fetchone():
            raise HTTPException(status_code=409, detail="Username already exists")
        hashed = hash_password(req.password)
        cur.execute("INSERT INTO users (username, password, role) VALUES (%s, %s, %s)", (username, hashed, "user"))
        conn.commit()
    finally:
        release_db_connection(conn)
        
    token = create_access_token({"sub": username, "role": "user"})
    return TokenResponse(access_token=token, token_type="bearer", username=username, role="user")

@app.get("/api/auth/me")
def get_me(current_user: dict = Depends(get_current_user)):
    return {"username": current_user["sub"], "role": current_user.get("role", "user")}

@app.get("/api/station/orders")
def get_station_orders(current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "station":
        raise HTTPException(status_code=403, detail="Access denied")
    
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            "SELECT * FROM deployment_orders WHERE station_id = %s AND status = 'pending' ORDER BY created_at DESC",
            (current_user["sub"],)
        )
        rows = cur.fetchall()
    finally:
        release_db_connection(conn)
        
    return [dict(r) for r in rows]

@app.post("/api/station/orders/{order_id}/submit")
async def submit_order_report(
    order_id: int,
    before_image: UploadFile = File(...),
    after_image: UploadFile = File(...),
    current_user: dict = Depends(get_current_user)
):
    if current_user.get("role") != "station":
        raise HTTPException(status_code=403, detail="Access denied")

    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT * FROM deployment_orders WHERE id = %s", (order_id,))
        order = cur.fetchone()
        if not order:
            raise HTTPException(status_code=404, detail="Order not found")
        if order["station_id"] != current_user["sub"]:
            raise HTTPException(status_code=403, detail="Access denied to this order")

        try:
            before_upload = await run_in_threadpool(cloudinary.uploader.upload, before_image.file, folder="gridlock/orders/", resource_type="image")
            before_url = before_upload.get("secure_url")

            after_upload = await run_in_threadpool(cloudinary.uploader.upload, after_image.file, folder="gridlock/orders/", resource_type="image")
            after_url = after_upload.get("secure_url")
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Image upload failed: {str(e)}")

        submitted_at = datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%S")
        cur.execute(
            """
            UPDATE deployment_orders
            SET status = 'completed',
                before_image_url = %s,
                after_image_url  = %s,
                submitted_at     = %s
            WHERE id = %s
            """,
            (before_url, after_url, submitted_at, order_id)
        )
        conn.commit()
    finally:
        release_db_connection(conn)
        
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
    officers = 15 + (hash_val % 20)
    tow_vehicles = 2 + (hash_val % 6)
    return {
        "station_id": station_name,
        "station_name": station_name.title() + " Police Station",
        "officers": officers,
        "tow_vehicles": tow_vehicles,
        "zone": station_name.title()
    }

@app.post("/api/admin/orders")
def create_deployment_order(req: CreateOrderRequest, current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Access denied")
    
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT id FROM users WHERE username = %s AND role = 'station'", (req.station_id.strip().lower(),))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Target station not found")
        
        created_at = datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%S")
        cur.execute(
            "INSERT INTO deployment_orders (station_id, instructions, status, created_at) VALUES (%s, %s, %s, %s) RETURNING id",
            (req.station_id.strip().lower(), req.instructions, "pending", created_at)
        )
        order_id = cur.fetchone()["id"]
        conn.commit()
    finally:
        release_db_connection(conn)
        
    return {
        "id": order_id,
        "station_id": req.station_id,
        "instructions": req.instructions,
        "status": "pending",
        "created_at": created_at
    }

@app.post("/api/admin/dispatch")
async def dispatch_order(req: DispatchOrderRequest, current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Access denied")

    station_id = zone_to_station_id(req.station_id)
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT id FROM users WHERE username = %s AND role = 'station'", (station_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail=f"Target station '{station_id}' not found")

        created_at = datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%S")
        ai_brief = req.ai_brief

        if req.source == 'alerts' and not ai_brief:
            try:
                hour = datetime.utcnow().hour
                time_slot = "morning peak (05:00–10:00)" if 5 <= hour < 10 else "midday (10:00–16:00)" if 10 <= hour < 16 else "evening peak (16:00–21:00)" if 16 <= hour < 21 else "late night (21:00–05:00)"
                pcis_tier = "CRITICAL" if req.pcis_score >= 80 else "HIGH" if req.pcis_score >= 60 else "MODERATE" if req.pcis_score >= 40 else "LOW"

                alert_prompt = f"You are a traffic enforcement advisor for Bengaluru Traffic Police.\nGenerate a concise field deployment order. Use exact numbers. No markdown.\n\nALERT DATA:\nZone: {req.zone}\nTime Slot: {time_slot}\nPCIS Score: {req.pcis_score} ({pcis_tier})\nAvailable Resources: 5 officers, 2 tow vehicles"

                llm_resp = await run_in_threadpool(
                    groq_client.chat.completions.create,
                    model="llama-3.3-70b-versatile",
                    messages=[{"role": "user", "content": alert_prompt}],
                    max_tokens=250,
                    temperature=0.4
                )
                ai_brief = llm_resp.choices[0].message.content.strip()
            except Exception:
                ai_brief = f"SITUATION:\nZone {req.zone} shows high structural saturation (PCIS Score: {req.pcis_score}). Clear primary lanes immediately."

        instructions = req.instructions or (ai_brief[:120] + "..." if ai_brief and len(ai_brief) > 120 else ai_brief or "Enforcement deployment order")

        cur.execute(
            """
            INSERT INTO deployment_orders (
                station_id, instructions, status, created_at,
                zone, pcis_score, timestamp_generated, source, junction_label, ai_brief
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id
            """,
            (station_id, instructions, "pending", created_at, req.zone, req.pcis_score, created_at, req.source, req.junction_label, ai_brief)
        )
        order_id = cur.fetchone()["id"]
        conn.commit()
    finally:
        release_db_connection(conn)
        
    return {
        "id": order_id, "station_id": station_id, "instructions": instructions, "status": "pending",
        "created_at": created_at, "zone": req.zone, "pcis_score": req.pcis_score,
        "timestamp_generated": created_at, "source": req.source, "junction_label": req.junction_label, "ai_brief": ai_brief
    }

@app.get("/api/admin/activity")
def get_all_activity(current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Access denied")
    
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT * FROM deployment_orders ORDER BY created_at DESC")
        rows = cur.fetchall()
    finally:
        release_db_connection(conn)
    return [dict(row) for row in rows]

@app.post("/api/admin/orders/{order_id}/approve")
def approve_order(order_id: int, current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Access denied")
    
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT id FROM deployment_orders WHERE id = %s", (order_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Order not found")
        cur.execute("UPDATE deployment_orders SET status = 'approved' WHERE id = %s", (order_id,))
        conn.commit()
    finally:
        release_db_connection(conn)
    return {"message": "Order approved successfully", "order_id": order_id}

@app.post("/api/admin/orders/{order_id}/discard")
def discard_order(order_id: int, current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Access denied")
    
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT id FROM deployment_orders WHERE id = %s", (order_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Order not found")
        cur.execute("UPDATE deployment_orders SET status = 'discarded' WHERE id = %s", (order_id,))
        conn.commit()
    finally:
        release_db_connection(conn)
    return {"message": "Order discarded", "order_id": order_id}

@app.post("/api/predict")
def predict(req: PredictionRequest):
    try:
        return _execute_prediction(req.zone, req.datetime_str)
    except Exception as e:
        if isinstance(e, HTTPException): raise e
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/recommend")
def recommend(req: EnforcementRequest):
    try:
        return _execute_recommendation(req.zone, req.datetime_str, req.enforcement_boost_pct)
    except Exception as e:
        if isinstance(e, HTTPException): raise e
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/recommend/llm")
async def recommend_llm(req: LLMRecommendRequest):
    try:
        pred = _execute_prediction(req.zone, req.datetime_str)
        base = _execute_recommendation(req.zone, req.datetime_str, req.enforcement_boost_pct)

        prompt = f"You are a traffic enforcement advisor for Bengaluru Traffic Police.\nGenerate a specific field deployment order. Use exact numbers from the data.\n\nZONE DATA:\nZone: {req.zone}\nTime: {req.datetime_str}\nPredicted violations: {pred['predicted_violations']}\nPCIS Score: {pred['pcis']}\nRoad speed: {pred['estimated_speed_kmh']} km/h\nCapacity loss: {pred['capacity_loss_pct']}%\n\nGenerate exactly this format, no markdown:\n\nSITUATION:\n[2 sentences with numbers]\n\nDEPLOYMENT ORDER:\n1. Assign {base['officers_recommended']} officers\n2. Deploy {base['tow_vehicles_recommended']} tow vehicle(s)\n3. Activate enforcement\n4. Place barricade\n5. Increase patrol\n\nEXPECTED OUTCOME:\n- Violations to {base['reduced_violations']}\n- PCIS to {base['reduced_pcis']}\n- Capacity recovery: {base['estimated_capacity_recovery_pct']}%"

        response = await run_in_threadpool(
            groq_client.chat.completions.create,
            model="llama-3.3-70b-versatile",
            messages=[{"role": "user", "content": prompt}],
            max_tokens=250,
            temperature=0.4
        )
        return {**base, "llm_brief": response.choices[0].message.content.strip(), "llm_available": True, "top_pincodes": pred.get("top_pincodes", []), "lat": pred["lat"], "lon": pred["lon"]}
    except Exception:
        base = _execute_recommendation(req.zone, req.datetime_str, req.enforcement_boost_pct)
        return {**base, "llm_brief": None, "llm_available": False}

@app.post("/api/spillover")
def spillover(req: PredictionRequest):
    primary = _execute_prediction(req.zone, req.datetime_str)
    zone_row = pcis_df[pcis_df['police_station'] == req.zone].iloc[0]
    c_lat, c_lon = float(zone_row['center_lat']), float(zone_row['center_lon'])
    
    neighbors = []
    for _, row in pcis_df.iterrows():
        if row['police_station'] == req.zone:
            continue
        dist = haversine(c_lat, c_lon, float(row['center_lat']), float(row['center_lon']))
        if dist <= 4.0:
            n_pred = _execute_prediction(row['police_station'], req.datetime_str)
            n_pred['spillover_impact'] = round(n_pred['pcis'] * (1 - (dist / 4.0)) * 0.3, 1)
            n_pred['distance_km'] = round(dist, 2)
            neighbors.append(n_pred)
            
    neighbors.sort(key=lambda x: x['spillover_impact'], reverse=True)
    return {'primary_zone': primary, 'affected_neighbors': neighbors[:4], 'total_affected_zones': len(neighbors), 'city_wide_impact': round(sum(n['spillover_impact'] for n in neighbors), 1)}

@app.get("/api/historical/{zone}/{hour}")
def historical_pattern(zone: str, hour: int):
    zone_data = violations_df[(violations_df['police_station'] == zone) & (violations_df['hour'] == hour)]
    daily_avg = len(zone_data) / zone_data['date'].nunique() if len(zone_data) > 0 else 0
    dow_pattern = zone_data.groupby('day_of_week').size()
    day_names = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
    return {
        'zone': zone, 'hour': hour, 'avg_violations_this_hour': round(daily_avg, 1),
        'peak_day_of_week': day_names[int(dow_pattern.idxmax())] if len(dow_pattern) > 0 else 'Mon',
        'hourly_pattern': dow_pattern.to_dict(),
        'worst_violation_type': zone_data['violation_type_primary'].mode()[0] if len(zone_data) > 0 else 'WRONG PARKING'
    }

@app.get("/api/alerts")
def get_alerts():
    cached = get_cached_alerts()
    if cached is not None:
        return cached
    
    current_dt = datetime.now().strftime("%Y-%m-%dT%H:00:00")
    alerts = []
    
    top_zones = pcis_df.nlargest(15, 'PCIS')['police_station'].tolist()
    
    for zone in top_zones:
        try:
            pred = _execute_prediction(zone, current_dt)
            alerts.append({
                'zone': zone,
                'pcis': pred['pcis'],
                'predicted_violations': pred['predicted_violations'],
                'level': pred['priority_tier'],
                'lat': pred['lat'],
                'lon': pred['lon'],
                'message': f"{zone} approaching critical congestion."
            })
        except Exception:
            continue
    
    alerts.sort(key=lambda x: x['pcis'], reverse=True)
    result = {'timestamp': current_dt, 'critical_zones': alerts[:5], 'total_critical': len(alerts[:5])}
    set_cached_alerts(result)
    return result

@app.get("/api/zones")
def get_zones():
    return {'zones': sorted(le_station.classes_.tolist())}

@app.get("/api/summary")
def get_summary():
    with open('data/summary_stats.json', 'r') as f:
        return json.load(f)

@app.get("/traffic-status")
def get_all_traffic_status():
    with status_lock:
        return dict(traffic_status)

@app.get("/traffic-status/{camera_id}")
def get_camera_traffic_status(camera_id: str):
    with status_lock:
        if camera_id not in traffic_status:
            raise HTTPException(status_code=404, detail=f"Unknown camera_id '{camera_id}'")
        return traffic_status[camera_id]

@app.get("/api/heatmap-data")
def heatmap_data(limit: int = 500):
    if len(violations_df) <= limit:
        points = violations_df[['latitude', 'longitude', 'violation_severity']].values.tolist()
    else:
        sampled = violations_df.sample(n=limit, random_state=42)
        points = sampled[['latitude', 'longitude', 'violation_severity']].values.tolist()
    return {"points": points}

# ───────────────────────────────────────────────────────────────────────
# CONVERSATION HISTORY  ─  Unified Chat + Analyst
# ───────────────────────────────────────────────────────────────────────

# System prompts keyed by context_type
_CHAT_SYSTEM_PROMPTS = {
    "general": (
        "You are a knowledgeable, helpful AI assistant. "
        "Answer clearly and concisely."
    ),
    "pdf": (
        "You are a document analysis assistant. "
        "The user has uploaded a PDF. Use the provided document text to answer questions accurately. "
        "Quote relevant sections when helpful."
    ),
    "youtube": (
        "You are a video content assistant. "
        "The user has provided a YouTube video transcript. "
        "Answer questions about the video content, summarise, and explain key points."
    ),
    "video": (
        "You are a video analysis assistant. "
        "The user has uploaded a video file. Analyse the provided transcript or description and answer questions."
    ),
    "audio": (
        "You are an audio analysis assistant. "
        "The user has uploaded an audio file. Analyse the provided transcript and answer questions."
    ),
}

_ANALYST_SYSTEM_PROMPT = (
    "You are an expert data analyst. "
    "The user has provided a dataset. Analyse the data, answer questions, "
    "compute statistics, identify trends, and give actionable insights. "
    "When referencing numbers, be precise. Use plain text; avoid heavy markdown."
)


def _build_chat_messages(history: list, system_prompt: str, user_message: str, context_data: Optional[str]) -> list:
    """Compose the full messages list for a Groq chat call."""
    messages = [{"role": "system", "content": system_prompt}]
    if context_data:
        messages.append({
            "role": "user",
            "content": f"[CONTEXT]\n{context_data[:12000]}\n[/CONTEXT]\n\nUse the above context to answer my questions.",
        })
        messages.append({"role": "assistant", "content": "Understood. I have read the provided context and I'm ready to answer your questions."})
    # Replay prior turns (last 20 to stay within token limits)
    for turn in history[-20:]:
        messages.append({"role": turn["role"], "content": turn["content"]})
    messages.append({"role": "user", "content": user_message})
    return messages


# ── GET /api/threads ────────────────────────────────────────────────────────────────
@app.get("/api/threads")
def list_threads(current_user: dict = Depends(get_current_user)):
    """Return all threads for the authenticated user, newest first."""
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("""
            SELECT thread_id,
                   title,
                   mode,
                   to_char(created_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created_at,
                   to_char(updated_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS updated_at
            FROM threads
            WHERE user_id = %s
            ORDER BY updated_at DESC
            LIMIT 100;
        """, (current_user["sub"],))
        rows = cur.fetchall()
    finally:
        release_db_connection(conn)
    return [dict(r) for r in rows]


# ── DELETE /api/threads/{thread_id} ───────────────────────────────────────────────────
@app.delete("/api/threads/{thread_id}")
def delete_thread(thread_id: str, current_user: dict = Depends(get_current_user)):
    """Delete a thread and all its messages (cascade). Only the owner can delete."""
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT user_id FROM threads WHERE thread_id = %s", (thread_id,))
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Thread not found")
        if row["user_id"] != current_user["sub"]:
            raise HTTPException(status_code=403, detail="Not your thread")
        cur.execute("DELETE FROM threads WHERE thread_id = %s", (thread_id,))
        conn.commit()
    finally:
        release_db_connection(conn)
    return {"thread_id": thread_id, "deleted": True}


# ── POST /api/chat ───────────────────────────────────────────────────────────────────
@app.post("/api/chat")
async def chat_endpoint(req: ChatRequest, current_user: dict = Depends(get_current_user)):
    """
    Send a message in Chat Mode.
    Creates/updates a thread with mode='chat'.
    Persists both the user message and the assistant reply.
    """
    context_type = req.context_type if req.context_type in CHAT_CONTEXT_TYPES else "general"
    system_prompt = _CHAT_SYSTEM_PROMPTS[context_type]

    conn = get_db_connection()
    try:
        # Ensure thread exists (upsert); derive title from first message
        title = req.message[:60].strip() + ("…" if len(req.message) > 60 else "")
        save_or_update_thread(conn, req.thread_id, title, current_user["sub"], mode="chat")

        # Load conversation history for this thread
        history = get_thread_messages(conn, req.thread_id)

        # Build messages for Groq
        messages = _build_chat_messages(history, system_prompt, req.message, req.context_data)

        # Call Groq LLM
        try:
            llm_resp = await run_in_threadpool(
                groq_client.chat.completions.create,
                model="llama-3.3-70b-versatile",
                messages=messages,
                max_tokens=1024,
                temperature=0.7,
            )
            assistant_reply = llm_resp.choices[0].message.content.strip()
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"LLM call failed: {e}")

        # Persist both turns
        append_message(conn, req.thread_id, "user", req.message)
        append_message(conn, req.thread_id, "assistant", assistant_reply)
    finally:
        release_db_connection(conn)

    return {
        "thread_id": req.thread_id,
        "role": "assistant",
        "content": assistant_reply,
        "context_type": context_type,
    }


# ── GET /api/loadConv/{thread_id} ────────────────────────────────────────────────────
@app.get("/api/loadConv/{thread_id}")
def load_conversation(thread_id: str, current_user: dict = Depends(get_current_user)):
    """Load full message history for a Chat-mode thread."""
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            "SELECT thread_id, title, mode, user_id FROM threads WHERE thread_id = %s",
            (thread_id,)
        )
        thread = cur.fetchone()
        if not thread:
            raise HTTPException(status_code=404, detail="Thread not found")
        if thread["user_id"] != current_user["sub"]:
            raise HTTPException(status_code=403, detail="Not your thread")
        if thread["mode"] != "chat":
            raise HTTPException(
                status_code=400,
                detail=f"Thread '{thread_id}' is an analyst thread. Use /api/load_analyst_conv instead."
            )
        messages = get_thread_messages(conn, thread_id)
    finally:
        release_db_connection(conn)
    return {
        "thread_id": thread_id,
        "title": thread["title"],
        "mode": thread["mode"],
        "messages": messages,
    }


# ── POST /api/analyst_chat ───────────────────────────────────────────────────────────
@app.post("/api/analyst_chat")
async def analyst_chat_endpoint(req: AnalystRequest, current_user: dict = Depends(get_current_user)):
    """
    Send a message in Analyst Mode.
    Creates/updates a thread with mode='analyst'.
    Persists both the user message and the assistant reply.
    """
    conn = get_db_connection()
    try:
        # Ensure thread exists (upsert); derive title from first message
        title = req.message[:60].strip() + ("…" if len(req.message) > 60 else "")
        save_or_update_thread(conn, req.thread_id, title, current_user["sub"], mode="analyst")

        # Load conversation history for context
        history = get_thread_messages(conn, req.thread_id)

        # Build Groq messages — inject dataset_preview as context on first turn
        messages = [{"role": "system", "content": _ANALYST_SYSTEM_PROMPT}]
        if req.dataset_preview and len(history) == 0:
            # Only inject dataset on the first message of the thread
            messages.append({
                "role": "user",
                "content": f"[DATASET ({req.dataset_type.upper()})]\n{req.dataset_preview[:12000]}\n[/DATASET]\n\nPlease analyse this dataset and answer my questions.",
            })
            messages.append({"role": "assistant", "content": "I have loaded your dataset and I\'m ready to analyse it. What would you like to know?"})
        # Replay prior turns (last 20)
        for turn in history[-20:]:
            messages.append({"role": turn["role"], "content": turn["content"]})
        messages.append({"role": "user", "content": req.message})

        # Call Groq LLM
        try:
            llm_resp = await run_in_threadpool(
                groq_client.chat.completions.create,
                model="llama-3.3-70b-versatile",
                messages=messages,
                max_tokens=1024,
                temperature=0.3,  # lower temp for analytical tasks
            )
            assistant_reply = llm_resp.choices[0].message.content.strip()
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"LLM call failed: {e}")

        # Persist both turns
        append_message(conn, req.thread_id, "user", req.message)
        append_message(conn, req.thread_id, "assistant", assistant_reply)
    finally:
        release_db_connection(conn)

    return {
        "thread_id": req.thread_id,
        "role": "assistant",
        "content": assistant_reply,
        "dataset_type": req.dataset_type,
    }


# ── GET /api/load_analyst_conv/{thread_id} ──────────────────────────────────────────────
@app.get("/api/load_analyst_conv/{thread_id}")
def load_analyst_conversation(thread_id: str, current_user: dict = Depends(get_current_user)):
    """Load full message history for an Analyst-mode thread."""
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            "SELECT thread_id, title, mode, user_id FROM threads WHERE thread_id = %s",
            (thread_id,)
        )
        thread = cur.fetchone()
        if not thread:
            raise HTTPException(status_code=404, detail="Thread not found")
        if thread["user_id"] != current_user["sub"]:
            raise HTTPException(status_code=403, detail="Not your thread")
        if thread["mode"] != "analyst":
            raise HTTPException(
                status_code=400,
                detail=f"Thread '{thread_id}' is a chat thread. Use /api/loadConv instead."
            )
        messages = get_thread_messages(conn, thread_id)
    finally:
        release_db_connection(conn)
    return {
        "thread_id": thread_id,
        "title": thread["title"],
        "mode": thread["mode"],
        "messages": messages,
    }


if __name__ == '__main__':
    import uvicorn
    uvicorn.run(app, host='0.0.0.0', port=7860)