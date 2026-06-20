/* ─────────────────────────────────────────────────────────────
   GridLock Auth Service
   Handles JWT token storage, login, signup, logout via FastAPI.
───────────────────────────────────────────────────────────── */

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'
const TOKEN_KEY    = 'gridlock_token'
const USERNAME_KEY = 'gridlock_username'
const ROLE_KEY     = 'gridlock_role'

// ── Token storage helpers ────────────────────────────────────
export function getToken()    { return localStorage.getItem(TOKEN_KEY) }
export function getUsername() { return localStorage.getItem(USERNAME_KEY) }
export function getRole()     { return localStorage.getItem(ROLE_KEY) }

export function isAuthenticated() {
  const token = getToken()
  if (!token) return false
  try {
    // Decode JWT payload (no verification — server verifies on protected routes)
    const payload = JSON.parse(atob(token.split('.')[1]))
    return payload.exp * 1000 > Date.now()
  } catch {
    return false
  }
}

function storeSession(data) {
  localStorage.setItem(TOKEN_KEY,    data.access_token)
  localStorage.setItem(USERNAME_KEY, data.username)
  localStorage.setItem(ROLE_KEY,     data.role)
}

export function logout() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USERNAME_KEY)
  localStorage.removeItem(ROLE_KEY)
}

// ── API calls ────────────────────────────────────────────────
export async function login(username, password) {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ username, password }),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.detail || 'Login failed')
  storeSession(data)
  return data
}

export async function signup(username, password) {
  const res = await fetch(`${BASE_URL}/api/auth/signup`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ username, password }),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.detail || 'Sign up failed')
  storeSession(data)
  return data
}
