/* ─────────────────────────────────────────────────────────────
   TrafficSort AI API Client
   Base URL: http://localhost:8000  (FastAPI / uvicorn)
   One exported function per endpoint — no mock data here.
───────────────────────────────────────────────────────────── */

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'

async function post(path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const detail = await res.text()
    throw new Error(`POST ${path} failed (${res.status}): ${detail}`)
  }
  return res.json()
}

async function get(path) {
  const res = await fetch(`${BASE_URL}${path}`)
  if (!res.ok) {
    const detail = await res.text()
    throw new Error(`GET ${path} failed (${res.status}): ${detail}`)
  }
  return res.json()
}

// ── 1. GET /api/summary ──────────────────────────────────────
// Returns: { total_violations, critical_hotspots, top_zone,
//            top_zone_pcis, n_zones, n_pincodes, n_clusters,
//            best_model, model_r2 }
export async function getSummary() {
  return get('/api/summary')
}

// ── 2. GET /api/zones ────────────────────────────────────────
// Returns: { zones: string[] }
export async function getZones() {
  return get('/api/zones')
}

// ── 3. POST /api/predict ─────────────────────────────────────
// Returns: { zone, predicted_violations, pcis, priority_tier,
//            estimated_speed_kmh, capacity_loss_pct,
//            lat, lon, junction_breakdown[], top_pincodes[] }
export async function predict(zone, datetime_str) {
  return post('/api/predict', { zone, datetime_str })
}

// ── 4. POST /api/recommend ───────────────────────────────────
// Returns: { zone, enforcement_level, base_violations,
//            reduced_violations, base_pcis, reduced_pcis,
//            officers_recommended, tow_vehicles_recommended,
//            estimated_capacity_recovery_pct }
export async function recommend(zone, datetime_str, enforcement_boost_pct) {
  return post('/api/recommend', { zone, datetime_str, enforcement_boost_pct })
}

// ── 5. POST /api/recommend/llm ───────────────────────────────
// Returns: above + { llm_brief, llm_available, top_pincodes, lat, lon }
export async function recommendLLM(zone, datetime_str, enforcement_boost_pct) {
  return post('/api/recommend/llm', { zone, datetime_str, enforcement_boost_pct })
}

// ── 6. POST /api/spillover ───────────────────────────────────
// Returns: { primary_zone, affected_neighbors[],
//            total_affected_zones, city_wide_impact }
export async function spillover(zone, datetime_str) {
  return post('/api/spillover', { zone, datetime_str })
}

// ── 7. GET /api/historical/{zone}/{hour} ─────────────────────
// Returns: { zone, hour, avg_violations_this_hour,
//            peak_day_of_week, hourly_pattern, worst_violation_type }
export async function getHistorical(zone, hour) {
  return get(`/api/historical/${encodeURIComponent(zone)}/${hour}`)
}

// ── 8. GET /api/alerts ───────────────────────────────────────
// Returns: { timestamp, critical_zones[], total_critical }
export async function getAlerts() {
  return get('/api/alerts')
}

// ── 9. GET /api/heatmap-data ─────────────────────────────────
// Returns: { points: [number, number, number][] }
export async function getHeatmapData() {
  return get('/api/heatmap-data')
}

// ── Auth helpers for Admin Operations ─────────────────────────
function authHeaders() {
  const token = localStorage.getItem('gridlock_token')
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
  }
}

async function postAuth(path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const detail = await res.text()
    throw new Error(`POST ${path} failed (${res.status}): ${detail}`)
  }
  return res.json()
}

async function getAuth(path) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: {
      'Authorization': `Bearer ${localStorage.getItem('gridlock_token')}`
    }
  })
  if (!res.ok) {
    const detail = await res.text()
    throw new Error(`GET ${path} failed (${res.status}): ${detail}`)
  }
  return res.json()
}

async function deleteAuth(path) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${localStorage.getItem('gridlock_token')}`
    }
  })
  if (!res.ok) {
    const detail = await res.text()
    throw new Error(`DELETE ${path} failed (${res.status}): ${detail}`)
  }
  return res.json()
}

// ── 10. POST /api/admin/dispatch ─────────────────────────────
// Accepts: { station_id, zone, pcis_score, instructions?, source, junction_label?, ai_brief? }
export async function dispatchOrder(payload) {
  return postAuth('/api/admin/dispatch', payload)
}

// ── 11. GET /api/admin/activity ───────────────────────────────
// Returns all deployment_orders ordered by created_at desc
export async function getActivity() {
  return getAuth('/api/admin/activity')
}

// ── 12. POST /api/admin/orders/{orderId}/approve ──────────────
export async function approveOrder(orderId) {
  return postAuth(`/api/admin/orders/${orderId}/approve`, {})
}

// ── 13. POST /api/admin/orders/{orderId}/discard ──────────────
export async function discardOrder(orderId) {
  return postAuth(`/api/admin/orders/${orderId}/discard`, {})
}

// ─────────────────────────────────────────────────────────────
// CONVERSATION HISTORY — Unified Threads, Chat & Analyst
// ─────────────────────────────────────────────────────────────

// ── 14. GET /api/threads ─────────────────────────────────────
// Returns: [{ thread_id, title, mode, created_at, updated_at }]
export async function getThreads() {
  return getAuth('/api/threads')
}

// ── 15. DELETE /api/threads/{thread_id} ──────────────────────
// Returns: { thread_id, deleted: true }
export async function deleteThread(threadId) {
  return deleteAuth(`/api/threads/${encodeURIComponent(threadId)}`)
}

// ── 16. POST /api/chat ───────────────────────────────────────
// Sends a chat message; returns { thread_id, role, content, context_type }
// contextType: "general" | "pdf" | "youtube" | "video" | "audio"
// contextData: raw text/transcript from the source (optional)
export async function sendChat(threadId, message, contextType = 'general', contextData = null) {
  return postAuth('/api/chat', {
    thread_id: threadId,
    message,
    context_type: contextType,
    context_data: contextData,
  })
}

// ── 17. GET /api/loadConv/{thread_id} ────────────────────────
// Returns: { thread_id, title, mode, messages: [{role, content, created_at}] }
export async function loadConversation(threadId) {
  return getAuth(`/api/loadConv/${encodeURIComponent(threadId)}`)
}

// ── 18. POST /api/analyst_chat ───────────────────────────────
// Sends an analyst message; returns { thread_id, role, content, dataset_type }
// datasetPreview: stringified CSV/Excel sample (optional, first turn only)
export async function sendAnalystChat(threadId, message, datasetType = 'csv', datasetPreview = null) {
  return postAuth('/api/analyst_chat', {
    thread_id: threadId,
    message,
    dataset_type: datasetType,
    dataset_preview: datasetPreview,
  })
}

// ── 19. GET /api/load_analyst_conv/{thread_id} ───────────────
// Returns: { thread_id, title, mode, messages: [{role, content, created_at}] }
export async function loadAnalystConversation(threadId) {
  return getAuth(`/api/load_analyst_conv/${encodeURIComponent(threadId)}`)
}