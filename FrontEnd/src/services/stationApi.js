/* ─────────────────────────────────────────────────────────────
   GridLock Station API Service
   Helpers for station-specific calls with JWT auth header.
───────────────────────────────────────────────────────────── */

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'

function authHeaders() {
  const token = localStorage.getItem('gridlock_token')
  return {
    Authorization: `Bearer ${token}`,
  }
}

/** GET /api/station/orders — fetch all pending orders for the logged-in station */
export async function getOrders() {
  const res = await fetch(`${BASE_URL}/api/station/orders`, {
    headers: authHeaders(),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.detail || 'Failed to fetch orders')
  return data
}

/** GET /api/station/profile — fetch unit stats (officers, tow vehicles, zone) */
export async function getProfile() {
  const res = await fetch(`${BASE_URL}/api/station/profile`, {
    headers: authHeaders(),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.detail || 'Failed to fetch profile')
  return data
}

/**
 * POST /api/station/orders/{orderId}/submit
 * Upload before + after images as multipart/form-data.
 * @param {number} orderId
 * @param {File}   beforeFile
 * @param {File}   afterFile
 */
export async function submitOrder(orderId, beforeFile, afterFile) {
  const formData = new FormData()
  formData.append('before_image', beforeFile)
  formData.append('after_image', afterFile)

  const res = await fetch(`${BASE_URL}/api/station/orders/${orderId}/submit`, {
    method: 'POST',
    headers: authHeaders(),   // NO Content-Type — browser sets multipart boundary
    body: formData,
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.detail || 'Submission failed')
  return data
}
