# GridLock - ParkSense Bengaluru

GridLock is a     traffic intelligence platform for Bengaluru that combines a React-based frontend, a FastAPI backend, and machine-learning-based forecasting to help police and traffic operators identify parking-related congestion, simulate enforcement actions, and manage field deployment orders.

This README documents the current implementation in the repository, including all of the major frontend pages, interactive dashboard features, alerting flows, simulator logic, station portal actions, and backend integration points. It intentionally excludes the object-detection folder, virtual environments, node modules, environment files, cache folders, and Git-specific files.

## What the project does

The application is designed to help traffic operators answer three practical questions:

- Where is congestion likely to happen next?
- What happens if enforcement intensity increases?
- Which zones need urgent attention or dispatch support?

It combines:

- machine-learning-based prediction of violations and congestion risk
- map-based visualization of hotspots and spillover impact
- enforcement simulation and resource estimation
- live critical alert monitoring
- station-side deployment and evidence upload workflow

## Overall architecture

- Frontend: React + Vite
- Backend: FastAPI
- Data layer: SQLite for users and orders, plus CSV/model files for analysis logic
- External services: Groq LLM for generated deployment briefs and Cloudinary for image uploads

## Frontend pages and features

### 1. Authentication page
The authentication experience is handled by the auth screen.

Current features:
- sign-in and sign-up modes
- username and password input
- password visibility toggle
- form validation for sign-up and sign-in
- role-based routing after successful authentication
- error message display for failed login or signup

### 2. Landing page
The landing page is the entry screen for regular users.

Current features:
- branded hero-style welcome view
- large call-to-action button to enter the dashboard
- logout option from the top-right corner
- polished visual layout with background imagery and animation

### 3. Dashboard and main analysis workspace
The dashboard is the main application experience. It is built around a navigation bar and multiple tabs.

#### Shared dashboard features
- initial loading state while summary data and zone data are fetched
- error state when the backend cannot be reached
- top navigation bar with:
  - Overview tab
  - Simulator tab
  - Alerts tab
  - Visuals tab
  - live status indicator
  - light/dark theme toggle

#### Overview tab
This is the main analysis page and is the central place for zone-based forecasting.

Features:
- zone and datetime selection panel
- zone dropdown listing available police station zones
- date and time inputs for the analysis target
- analysis button to send the prediction request
- map panel showing the selected zone, hotspot points, spillover behavior, and zone coverage area
- hotspot list showing ranked pincode-level locations for the selected zone
- spillover panel showing surrounding zones affected by nearby congestion
- KPI cards summarizing high-level metrics and system status
- clicking a map zone or alert can switch the analysis context to that zone

Key components used here:
- MapFilterPanel
- MapView
- HotspotList
- SpilloverPanel
- KPICards
- Navbar

#### Simulator tab
The simulator page lets users test the impact of stronger enforcement.

Features:
- enforcement slider from low to high intensity
- before-and-after estimate of congestion score and violations
- officer recommendation estimate
- tow-vehicle recommendation estimate
- estimated road-capacity recovery percentage
- optional AI-generated deployment brief using the Groq API
- modal-based display of the generated briefing content
- fallback handling if LLM generation is unavailable

Key components used here:
- EnforcementSimulator
- Navbar

#### Alerts tab
The alerts tab monitors critical congestion conditions.

Features:
- polling the backend for critical zones
- alert cards displaying zone name, congestion score, violation estimates, and severity information
- pulsing alert indicators for critical hotspots
- toast notification when a new critical zone appears
- ability to click an alert and jump to the corresponding zone on the map

Key components used here:
- LiveAlerts
- Navbar

#### Visuals tab
The visuals tab provides historical and predictive breakdowns for a selected zone.

Features:
- prediction summary cards showing current congestion score and key metrics
- historical pattern chart by day of week
- comparison between historical averages and current prediction
- chart-based visualization of violation trends
- support for understanding whether the current selected hour is above or below historical expectations

Key components used here:
- VisualsPage
- TimeChart
- Navbar

### 4. Station portal
The station portal is used for police-station accounts.

Current features:
- station-specific profile summary
- pending deployment orders list
- order card display with status and instruction details
- order modal for viewing deployment instructions
- drag-and-drop upload areas for before/after evidence images
- file selection from the system dialog when drag-and-drop is not used
- validation indicators for uploaded files
- order submission workflow that uploads evidence and marks the order as completed
- success and error feedback for submission events

Key components used here:
- StationPage
- DropZone-based upload UI
- order modal and order card UI

## Shared UI and supporting features

These features are used across the app and improve the overall experience:

- theme support through a theme context with dark and light modes
- glass-like card styling and animated UI elements
- responsive dashboard layout for different screen sizes
- map view selector for switching between hotspot and heatmap-style presentation
- map legend and zone-based visual indicators
- floating panel and modal-based interaction patterns
- loading, empty-state, and error-state displays throughout the app

Additional reusable components present in the UI layer include:
- MapViewSelector
- VehicleChart
- ZoneDetailPanel
- TimeChart
- Navbar

## Backend services and API flow

The backend is implemented in FastAPI and exposes the following major capabilities:

- authentication with login, signup, and JWT-based session validation
- zone listing and citywide summary retrieval
- congestion prediction for a selected zone and timestamp
- spillover analysis for neighboring zones within a local impact range
- enforcement recommendation logic for simulation scenarios
- optional LLM-generated deployment brief generation
- historical data lookup for a selected zone and hour
- critical-alert evaluation for high-risk zones
- station order retrieval and submission
- admin order creation and storage

The prediction flow works like this:

1. The frontend loads initial summary and zone data from the backend.
2. The user selects a zone and date/time.
3. The frontend calls the prediction and spillover APIs.
4. The returned values are displayed on the map, in hotspot lists, in visuals, and in the simulator.
5. The alerts tab polls the alerts endpoint to monitor critical zones.
6. The station portal uses authenticated endpoints to fetch and submit deployment orders.

## Project folders

- FrontEnd/src/pages: page-level screens such as AuthPage, LandingPage, Dashboard, and StationPage
- FrontEnd/src/components: reusable UI building blocks for the map, alerts, simulator, charts, panels, and navigation
- FrontEnd/src/services: API and authentication service wrappers
- BackEnd: FastAPI server logic, data files, and backend workflows

## Setup

### Backend

```powershell
cd BackEnd
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
```

Create a local environment file with values for:
- JWT_SECRET_KEY
- GROQ_API_KEY
- CLOUDINARY_CLOUD_NAME
- CLOUDINARY_API_KEY
- CLOUDINARY_API_SECRET

Then start the API:

```powershell
uvicorn main:app --reload --port 8000
```

### Frontend

```powershell
cd FrontEnd
npm install
npm run dev
```

The frontend is expected to connect to the backend at localhost:8000 unless a different base URL is configured.

## Current feature summary

The current implementation includes:
- authentication and role-based routing
- landing experience and dashboard entry flow
- overview analysis with map-based zone inspection
- hotspot and spillover visualization
- enforcement simulator with resource estimation
- live critical alerts and polling
- historical and predictive visuals
- station-side deployment and evidence upload workflow
- light/dark theme support and modern dashboard UI

## Notes

The project is focused on operational traffic intelligence rather than a generic dashboard. Its purpose is to support proactive enforcement planning, zone prioritization, and field deployment coordination for Bengaluru traffic management.
