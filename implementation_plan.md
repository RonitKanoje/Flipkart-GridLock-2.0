# Police Station Portal — Implementation Plan

## Overview

When a user logs in with a **station** role, they get routed to a brand-new `StationPage` (not the admin Landing/Dashboard). The page shows their unit stats, live deployment order notifications pushed by admin, and allows uploading before/after images via Cloudinary to close out each order.

---

## Backend — `BackEnd/main.py`

### 1. New DB table — `deployment_orders`

Added to `init_db()` alongside the existing `users` table:

```sql
CREATE TABLE IF NOT EXISTS deployment_orders (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    station_id       TEXT NOT NULL,          -- username of the target station
    instructions     TEXT NOT NULL,          -- e.g. "Clear congestion at MG Road Crossroad 4"
    status           TEXT DEFAULT 'pending', -- 'pending' | 'completed'
    before_image_url TEXT,                   -- Cloudinary URL (set after submission)
    after_image_url  TEXT,                   -- Cloudinary URL (set after submission)
    created_at       TEXT NOT NULL,
    submitted_at     TEXT                    -- set when officer submits
)
```

### 2. Cloudinary setup

Install `cloudinary` into venv. Configure from `.env`:
- `CLOUDINARY_CLOUD_NAME=dc6fe68xu`
- `CLOUDINARY_API_KEY=237446997816369`
- `CLOUDINARY_API_SECRET=W33Am8t-esOYAsqiQhf2HxzjXS8`

### 3. New API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/api/station/orders` | Station JWT | Get all pending orders for logged-in station |
| `POST` | `/api/station/orders/{order_id}/submit` | Station JWT | Upload before+after images to Cloudinary, mark order completed |
| `GET` | `/api/station/profile` | Station JWT | Return unit stats (officers count, tow vehicles, station name) |
| `POST` | `/api/admin/orders` | Admin JWT | Admin creates a deployment order for a station *(stub — returns order id)* |

> `POST /api/station/orders/{order_id}/submit` accepts `multipart/form-data` with `before_image` and `after_image` files. Uploads both to Cloudinary folder `gridlock/orders/`, saves URLs to DB, sets `status='completed'` and `submitted_at`.

---

## Frontend

### [MODIFY] [App.jsx](file:///c:/Game%20Changer/grid_lock/FrontEnd/src/App.jsx)

After auth, check the role stored in localStorage:
- `role === 'admin'` → existing `LandingPage` → `Dashboard` flow (unchanged)
- `role === 'station'` → new `StationPage` directly

### [NEW] `FrontEnd/src/pages/StationPage.jsx`

**Layout (dark glassmorphism, matching brand):**

```
┌─────────────────────────────────────────────────┐
│  [Bengaluru Police Logo]  Station: "adugodi"    │
│                                    [Logout btn] │
├─────────────────────────────────────────────────┤
│  UNIT OVERVIEW CARDS (3 cards)                  │
│  👮 Officers: 24 | 🚛 Tow Vehicles: 6 | 📍 Zone │
├─────────────────────────────────────────────────┤
│  DEPLOYMENT ORDERS  (notification list)         │
│  ┌─────────────────────────────────────────┐   │
│  │ 🔴 ORDER #12  [pending]                │   │
│  │ "Clear congestion at MG Road Cross..."  │   │
│  │ Issued: 20 Jun 2026, 08:30 AM   [Open] │   │
│  └─────────────────────────────────────────┘   │
│  (empty state if no pending orders)             │
└─────────────────────────────────────────────────┘
```

**On clicking an order → Modal popup:**

```
┌──────────────────────────────────────┐
│  Deployment Order #12                │
│  "Clear congestion at MG Road..."    │
│                                      │
│  📸 Before Photo                     │
│  [Drag & Drop / Click to Upload]     │
│                                      │
│  📸 After Photo                      │
│  [Drag & Drop / Click to Upload]     │
│                                      │
│  [Cancel]           [Submit Report]  │
└──────────────────────────────────────┘
```

On **Submit**:
1. `POST /api/station/orders/{id}/submit` with `multipart/form-data`
2. Backend uploads to Cloudinary, marks order `completed`
3. Modal closes, order card disappears from the notification list
4. Success toast appears briefly

### [NEW] `FrontEnd/src/services/stationApi.js`

API helpers for station-specific calls with JWT auth header:
- `getOrders()` — fetch pending orders
- `getProfile()` — fetch unit stats
- `submitOrder(orderId, beforeFile, afterFile)` — multipart upload

---

## Python Package to Install

```
cloudinary
python-multipart   ← already installed (for FastAPI file uploads)
```

---

## Open Questions

> [!IMPORTANT]
> **Unit stats (officers/tow vehicles):** These are static mock values per station for now (since there's no real HR database). I'll use a hardcoded map of station → `{officers, tow_vehicles}` derived from the ML model's zone data. Confirm if this is OK or if you have real data.

> [!NOTE]
> **Admin sending orders:** The `POST /api/admin/orders` endpoint is created as a stub. For now I'll also add a **test order seeder** (optional) so you can see orders appearing on the station page without building the admin UI yet. Let me know if you want this.

---

## Verification Plan

1. Login as `adugodi` → lands on `StationPage` (not LandingPage)
2. Login as `admin` → lands on existing `LandingPage` (unchanged)
3. Create a test order via `POST /api/admin/orders` → appears as notification
4. Click order → modal opens with upload fields
5. Upload two images → Cloudinary URLs saved in DB, order disappears from list
