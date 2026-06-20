# GridLock (ParkSense Bengaluru) — Traffic Congestion & Enforcement Intelligence System

Welcome to **GridLock (ParkSense Bengaluru)**, a hybrid machine learning, geospatial analysis, and generative AI decision-support system designed for the Bengaluru Traffic Police. The platform targets **parking-induced traffic congestion**, allowing traffic authorities to transition from reactive enforcement to proactive, simulated, and data-driven resource dispatch.

This document provides a highly detailed explanation of all implemented features across the entire stack (both FrontEnd and BackEnd), excluding the legacy object detection code.

---

## 🏛️ Project Architecture Overview

```mermaid
graph TD
    subgraph Frontend [React SPA (Vite)]
        UI[Glassmorphic UI] --> Auth[Auth Service]
        UI --> MapCanvas[MapLibre GL Map]
        UI --> Charts[Recharts Analytics]
        UI --> StationPortal[Station Page Portal]
    end

    subgraph Backend [FastAPI Server]
        API[FastAPI Router] --> AuthCtrl[JWT & Crypt Auth]
        API --> MLCtrl[ML Predict & Proximity Search]
        API --> RecCtrl[Simulator & Groq LLM]
        API --> StationCtrl[Station Order Management]
    end

    subgraph Storage [Data & Media Storage]
        DB[(SQLite3 Users & Orders DB)]
        CSV[(CSV Data - PCIS, Violations, Pincodes)]
        PKL[(PKL Models & Encoders)]
        Cloudinary[Cloudinary Media Storage]
    end

    Auth --> API
    MapCanvas --> API
    Charts --> API
    StationPortal --> API
    AuthCtrl --> DB
    StationCtrl --> DB
    StationCtrl --> Cloudinary
    MLCtrl --> CSV
    MLCtrl --> PKL
    RecCtrl --> Groq[Groq Llama 3.3 API]
```

---

## 🔒 Authentication & Database System

### 1. SQLite3 Database (`users.db`)
Located under `BackEnd/data/users.db`, the database houses two primary tables:
*   **`users`**: Manages credential records for platform operators.
    *   `id` (INTEGER, Primary Key)
    *   `username` (TEXT, Unique)
    *   `password` (TEXT, hashed via Bcrypt)
    *   `role` (TEXT, default: `'station'` | admin: `'admin'`)
*   **`deployment_orders`**: Tracks field operations issued by administration.
    *   `id` (INTEGER, Primary Key)
    *   `station_id` (TEXT, target police station username)
    *   `instructions` (TEXT, operational text e.g., "Clear MG Road bottleneck")
    *   `status` (TEXT, default: `'pending'` | `'completed'`)
    *   `before_image_url` (TEXT, remote Cloudinary link)
    *   `after_image_url` (TEXT, remote Cloudinary link)
    *   `created_at` (TEXT, UTC ISO timestamp)
    *   `submitted_at` (TEXT, UTC ISO timestamp set on completion)

### 2. Automatic Seeding at Startup
On server startup, `init_db()` is invoked to guarantee:
*   An administrator account is created: `admin` (password: `123456`).
*   **53 distinct Bengaluru police station accounts** matching key zones are seeded (password: `123456`):
    > *adugodi, ashok nagar, banashankari, banaswadi, basavanagudi, bellandur, byatarayanapura, chamarajpet, chikkabanavara, chikkajala, city market, cubbon park, devanahalli airport, electronic city, hal old airport, hsr layout, halasur, halasuru gate, hebbala, hennuru, high ground, hulimavu, j.p. nagar, jalahalli, jayanagara, jeevanbheemanagar, jnanabharathi, k.g. halli, k.r. pura, k.s. layout, kamakshipalya, kengeri, kodigehalli, madiwala, magadi road, mahadevapura, malleshwaram, mico layout, peenya, pulikeshinagar(f.town), r.t. nagar, rajajinagar, sadashivanagar, sheshadripuram, shivajinagar, thalagattapura, upparpet, v.v.puram (c.pet), vijayanagara, whitefield, wilson garden, yelahanka, yeshwanthpura*

### 3. JWT Security & Password Hashing
*   **Password Encryption**: Utilizes direct `bcrypt` hashing rounds to avoid plaintext storage in SQLite.
*   **Token Verification**: Signs payload parameters `sub` (username) and `role` under `HS256` encryption using a unique secret key. Access tokens have a 24-hour expiration lifespan.

---

## ⚙️ Backend API Reference (`main.py`)

All endpoints are built using **FastAPI** with CORS middleware enabled to accept all origins (`*`).

### Authentication Routes

*   **`POST /api/auth/signup`**
    *   Accepts: `{ username, password }`
    *   Behavior: Registers a new general user (default role: `user`) and generates a signed JWT access token.
*   **`POST /api/auth/login`**
    *   Accepts: `{ username, password }`
    *   Behavior: Validates credentials, returning the session token, username, and role.
*   **`GET /api/auth/me`**
    *   Headers: `Bearer <JWT_Token>`
    *   Behavior: Returns authenticated user's profile detail (username and role).

### Traffic Intelligence & Machine Learning Routes

*   **`GET /api/zones`**
    *   Behavior: Returns an alphabetically sorted array of all 53 police station zones.
*   **`GET /api/summary`**
    *   Behavior: Returns city-wide summary indicators (cumulative violations, total critical hotspots, top zone name, base model metrics, etc.).
*   **`POST /api/predict`**
    *   Accepts: `{ zone, datetime_str }` (e.g., `"2026-06-20T18:00:00"`)
    *   Behavior:
        1.  Extracts time attributes: hour, day of week, day of month, weekend flag, and night-time indicators.
        2.  Applies cyclic mathematical encoding ($sin$ and $cos$ transformations for hours and weekdays).
        3.  Loads ML parameters (`best_model.pkl`, `label_encoder_station.pkl`, and features schema) to run an inference forecast.
        4.  Queries local dataset stores (`pcis_scores.csv`, `violations_clean.csv`, and `pincode_stats_detailed.csv`).
        5.  Returns a data package:
            *   `predicted_violations`: Floored at a minimum of `1` to maintain logical real-world consistency.
            *   `pcis`: Bounded/clipped PCIS score between `5` and `95`.
            *   `priority_tier`: `'CRITICAL'` (score $\ge 80$), `'HIGH'` ($60-79$), `'MODERATE'` ($40-59$), or `'LOW'` ($< 40$).
            *   `estimated_speed_kmh` and `capacity_loss_pct`.
            *   `junction_breakdown`: Up to 5 geospatial coordinates inside the zone flagged as clustering points.
            *   `top_pincodes`: Spatial sub-areas within the zone with coordinate centers, PCIS, and average severities.
*   **`POST /api/spillover`**
    *   Accepts: `{ zone, datetime_str }`
    *   Behavior: Uses a `cKDTree` spatial query or mathematical Haversine calculations to identify adjacent zones within a **4km radius**. Computes distance-decayed spillover impact scores for up to 4 neighbors.
*   **`POST /api/recommend`**
    *   Accepts: `{ zone, datetime_str, enforcement_boost_pct }`
    *   Behavior: Simulates intervention strength. An enforcement boost of $X\%$ reduces violations and PCIS by a factor of $0.6X\%$ (capped at 70% reduction). Recommends officers (scaled by PCIS) and towing assets (scaled by violations), and computes road capacity recovery.
*   **`POST /api/recommend/llm`**
    *   Accepts: `{ zone, datetime_str, enforcement_boost_pct }`
    *   Behavior: Queries the **Groq API** using Llama 3.3. Passes the prediction context and enforcement parameters to generate a highly detailed, data-driven deployment brief formatted with `SITUATION`, `DEPLOYMENT ORDER`, and `EXPECTED OUTCOME`.
*   **`GET /api/historical/{zone}/{hour}`**
    *   Behavior: Pulls historical weekday trends and peak days from clean violation logs for the specified zone and hour.
*   **`GET /api/alerts`**
    *   Behavior: Evaluates hourly forecasts for all 53 zones and returns an immediate threat alert list for zones where the PCIS score is $\ge 80$.

### Police Station Operations Routes (JWT Protected)

*   **`GET /api/station/orders`**
    *   Behavior: Retrieves pending deployment orders for the authenticated station.
*   **`POST /api/station/orders/{order_id}/submit`**
    *   Accepts: `multipart/form-data` containing two images: `before_image` and `after_image`.
    *   Behavior:
        1.  Authenticates the station role.
        2.  Uploads both images to Cloudinary (stored under directory `gridlock/orders/`).
        3.  Saves Cloudinary secure URLs and the submission time to `deployment_orders`.
        4.  Sets status to `'completed'`.
*   **`GET /api/station/profile`**
    *   Behavior: Generates dynamic station profile statistics (officers count, tow vehicles) based on a hash of the station's username.

### Admin Operations Routes (JWT Protected)

*   **`POST /api/admin/orders`**
    *   Accepts: `{ station_id, instructions }`
    *   Behavior: Creates and saves a new deployment order inside the database, making it immediately visible to the target station.

---

## 🎨 FrontEnd Features & Page Views

The user interface is designed with a **dark glassmorphism theme**, utilizing subtle micro-animations, glass border rendering, and Outfit/Inter fonts.

### 1. Unified Application Hub & Protected Router (`App.jsx`)
*   Manages user states via local storage validation (`gridlock_token`, `gridlock_username`, `gridlock_role`).
*   Implements role-based routing:
    *   Unauthenticated users $\rightarrow$ **AuthPage**
    *   Role: `'station'` $\rightarrow$ Redirects directly to the **StationPage** portal.
    *   Role: `'admin'` or `'user'` $\rightarrow$ **LandingPage** (Hero portal) $\rightarrow$ **Dashboard**.

### 2. Interactive Analysis Dashboard (`Dashboard.jsx`)
Splits analytical operations across four modular views accessible from a header navigation bar:

#### A. Overview Tab (Central Workspace)
*   **Filter Panel (`MapFilterPanel.jsx`)**: Contains a searchable zone dropdown, standard HTML date-time selectors, and a trigger button to execute predictions.
*   **Geospatial Map (`MapView.jsx`)**:
    *   Built using **MapLibre GL** with CartoDB dark matter vectors.
    *   Centers on the selected zone using camera flight transitions.
    *   Plots the primary zone, orange junction hotspots, and pincode diamonds color-coded by severity.
    *   Visualizes adjacent spillover effects by drawing dashed connection lines and circles to nearby stations (scaled in diameter and opacity by impact level).
    *   Displays hover cards for nearby zones and a floating key legend.
*   **KPI Summary Footer (`KPICards.jsx`)**: Visualizes core stats, such as total analyzed violations, critical zones, and model R² metrics.

#### B. Enforcement Simulator Tab (`EnforcementSimulator.jsx`)
*   Features an interactive slider to boost enforcement from **0% to 100%**.
*   Displays a side-by-side comparison of **Before vs. After** metrics:
    *   Gauges showing PCIS score reductions.
    *   Visual numbers comparing baseline vs. reduced violations.
    *   Dynamic resource chips calculating needed Officers, Tow Vehicles, and Road Capacity Recovery.
*   **GenAI Dispatch Brief**: Clicking the **"Generate Brief"** button queries the Groq Llama 3.3 model, rendering a custom modal with instructions for field officers.

#### C. Analytics & Visuals Tab (`VisualsPage.jsx` & `TimeChart.jsx`)
*   Presents a detailed look at the current zone prediction and speed stats.
*   Plots a day-of-week bar chart using **Recharts**, highlighting days with high violation counts.
*   Draws reference lines comparing the selected date's forecast against the historical hourly average.

#### D. Live Alerts Feed (`LiveAlerts.jsx`)
*   Runs background polling every **3 minutes** to query `/api/alerts`.
*   Displays critical hotspots (PCIS $\ge 80$) with pulsing red indicator dots.
*   Triggers a top-right slide-in Toast notification when a new zone reaches critical status.
*   Clicking an alert navigates the map to that zone.

---

## 🛡️ Police Station Portal (`StationPage.jsx`)

When a user logs in with a station account (e.g., `adugodi`), they are redirected to a dedicated portal instead of the admin dashboard.

```
┌────────────────────────────────────────────────────────┐
│  🛡️ Adugodi Police Station                [ Logout ]  │
├────────────────────────────────────────────────────────┤
│                                                        │
│  UNIT OVERVIEW                                         │
│  ┌────────────┐  ┌────────────┐  ┌──────────┐  ┌─────┐ │
│  │ 👮 28      │  │ 🚛 4       │  │ 📍 Zone  │  │ 📋  │ │
│  │ Officers   │  │ Tow Trucks │  │ Adugodi  │  │ 2   │ │
│  └────────────┘  └────────────┘  └──────────┘  └─────┘ │
│                                                        │
│  DEPLOYMENT ORDERS                                     │
│  ┌──────────────────────────────────────────────────┐  │
│  │ 🔴 ORDER #4  [pending]                           │  │
│  │ Clear wrong parking along MG Road Crossroad 4    │  │
│  │ Issued: 20 Jun 2026, 11:30 AM         [ Open → ] │  │
│  └──────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────┘
```

### Key Portal Features:
1.  **Station Profile Summary**: Fetches the station's profile details and displays dedicated KPI blocks.
2.  **Order Feed**: Retrieves pending deployment orders assigned by administrators. Displays an all-clear checkmark screen if no orders are pending.
3.  **Action Modal & Evidence Upload**:
    *   Clicking **"Open"** on an order card launches a modal showing the deployment instructions.
    *   **Drag-and-Drop Dropzones**: Includes before and after image upload zones.
    *   Supports drag-and-drop or file-dialog selection. Once loaded, the system displays green validation indicators and the file name.
4.  **Submission & Auto-Cleanup**: Dispatches a multipart payload to `/api/station/orders/{id}/submit`. On success:
    *   The modal closes.
    *   The completed order card is removed from the active feed.
    *   A bottom-center success Toast is displayed.

---

## 🛠️ Setup & Installation

### Prerequisites
*   Python 3.10+
*   Node.js 18+

### 1. Backend Setup
Navigate to the `BackEnd` directory, create a virtual environment, and install dependencies:
```powershell
cd BackEnd
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
```
*Note: Ensure packages `fastapi`, `uvicorn`, `cloudinary`, `python-multipart`, `bcrypt`, `python-jose`, `groq`, `pandas`, `scipy`, `numpy`, and `scikit-learn` are installed.*

#### Environment Variables (`BackEnd/.env`)
Create a `.env` file in the `BackEnd` directory:
```env
JWT_SECRET_KEY=your-jwt-secret-key-string
GROQ_API_KEY=your-groq-api-key
CLOUDINARY_CLOUD_NAME=your-cloudinary-cloud-name
CLOUDINARY_API_KEY=your-cloudinary-api-key
CLOUDINARY_API_SECRET=your-cloudinary-api-secret
```

Start the backend server:
```powershell
uvicorn main:app --reload --port 8000
```

### 2. Frontend Setup
Navigate to the `FrontEnd` directory, install packages, and start the development server:
```powershell
cd FrontEnd
npm install
npm run dev
```

*Note: The frontend dev server runs on `http://localhost:5173`. The backend base URL defaults to `http://localhost:8000`.*
