import { useState, useEffect, useCallback, useRef } from 'react'
import { useTheme } from '../ThemeContext'

// Maps the backend's status string to a display colour that matches
// the severity palette used across the rest of the app.
const STATUS_COLOR = {
  CONGESTED:  '#ef4444',   // red  — critical
  SLOW:       '#eab308',   // yellow — moderate
  NORMAL:     '#10b981',   // green — low
}

function statusLabel(status) {
  if (status === 'CONGESTED') return 'CONGESTED'
  if (status === 'SLOW')      return 'SLOW TRAFFIC'
  return 'NORMAL'
}

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'
const POLL_MS  = 5 * 60 * 1000   // 5 minutes

export default function CameraMonitor() {
  const { theme } = useTheme()
  const [cameras, setCameras]       = useState([])
  const [lastUpdated, setLastUpdated] = useState(null)
  const [loading, setLoading]       = useState(true)
  const [error, setError]           = useState(null)
  const intervalRef                 = useRef(null)

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch(`${BASE_URL}/traffic-status`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()

      // Backend returns: { camera1: { vehicle_count, slow_vehicle_count, status, officer_required }, camera2: {...} }
      // Convert to an array for easy rendering.
      const arr = Object.entries(json).map(([id, data]) => ({
        id,
        label: id === 'camera1' ? 'MG Road Junction — CCTV 01' : 'Silk Board Flyover — CCTV 02',
        vehicle_count:      data.vehicle_count      ?? 0,
        slow_vehicle_count: data.slow_vehicle_count ?? 0,
        status:             data.status             ?? 'NORMAL',
        officer_required:   data.officer_required   ?? false,
      }))

      setCameras(arr)
      setLastUpdated(new Date())
      setError(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
    intervalRef.current = setInterval(fetchData, POLL_MS)
    return () => clearInterval(intervalRef.current)
  }, [fetchData])

  const cardStyle = {
    background: theme.cardBg,
    border: `1px solid ${theme.cardBorder}`,
    borderRadius: '16px',
    padding: '24px',
    boxShadow: theme.cardShadowBase,
  }

  return (
    <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } } @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }`}</style>

      {/* ── Header ────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ color: theme.textPrimary, fontWeight: 700, fontSize: '20px', margin: '0 0 4px 0' }}>
            📷 Camera Detection
          </h2>
          <p style={{ color: theme.textMuted, fontSize: '13px', margin: 0 }}>
            Live YOLO vehicle detection · Polling every 5 minutes
            {lastUpdated && (
              <span style={{ marginLeft: '8px' }}>
                · Last updated: {lastUpdated.toLocaleTimeString()}
              </span>
            )}
          </p>
        </div>

        <button
          onClick={fetchData}
          disabled={loading}
          style={{
            padding: '8px 16px', borderRadius: '10px',
            border: `1px solid ${theme.cardBorder}`,
            background: 'transparent', color: theme.textSecondary,
            fontSize: '12px', fontWeight: 600, cursor: loading ? 'not-allowed' : 'pointer',
            transition: 'all 0.2s ease', display: 'flex', alignItems: 'center', gap: '6px',
          }}
        >
          {loading ? (
            <>
              <div style={{ width: '12px', height: '12px', borderRadius: '50%', border: '2px solid rgba(107,114,128,0.4)', borderTopColor: '#9ca3af', animation: 'spin 0.8s linear infinite' }} />
              Refreshing…
            </>
          ) : '↻ Refresh'}
        </button>
      </div>

      {/* ── Error ─────────────────────────────────────────── */}
      {error && (
        <div style={{
          padding: '12px 16px', borderRadius: '10px',
          background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
          color: '#fca5a5', fontSize: '13px',
        }}>
          ⚠ {error} — make sure the backend is running and YOLO threads have started.
        </div>
      )}

      {/* ── Loading skeleton ──────────────────────────────── */}
      {loading && cameras.length === 0 && (
        <div style={{ ...cardStyle, textAlign: 'center', padding: '60px' }}>
          <div style={{ width: '32px', height: '32px', borderRadius: '50%', border: '3px solid rgba(239,68,68,0.2)', borderTopColor: '#ef4444', animation: 'spin 0.8s linear infinite', margin: '0 auto 16px' }} />
          <p style={{ color: theme.textMuted, fontSize: '14px' }}>Starting YOLO detection pipeline…</p>
        </div>
      )}

      {/* ── Camera cards ──────────────────────────────────── */}
      {cameras.map((cam) => {
        const color = STATUS_COLOR[cam.status] ?? '#6b7280'
        return (
          <div key={cam.id} style={{
            ...cardStyle,
            borderLeft: `4px solid ${color}`,
            display: 'flex', flexDirection: 'column', gap: '16px',
          }}>
            {/* Top row: label + status badge */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {/* Pulse dot */}
                <div style={{
                  width: '10px', height: '10px', borderRadius: '50%',
                  background: color, boxShadow: `0 0 6px ${color}70`,
                  animation: 'pulse 2s infinite', flexShrink: 0,
                }} />
                <div>
                  <p style={{ color: theme.textPrimary, fontWeight: 700, fontSize: '16px', margin: 0 }}>
                    {cam.label}
                  </p>
                  <p style={{ color: theme.textMuted, fontSize: '11px', margin: '2px 0 0 0' }}>
                    Bengaluru Traffic Police · Live Feed
                  </p>
                </div>
              </div>
              <span style={{
                padding: '4px 14px', borderRadius: '999px', fontSize: '12px', fontWeight: 700,
                background: `${color}20`, color, border: `1px solid ${color}40`,
              }}>
                {statusLabel(cam.status)}
              </span>
            </div>

            {/* Stats row */}
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              {[
                { label: 'Total Vehicles',   value: cam.vehicle_count,      color: '#6366f1' },
                { label: 'Slow / Stopped',   value: cam.slow_vehicle_count, color: '#f97316' },
                { label: 'Officer Required', value: cam.officer_required ? 'Yes' : 'No', color: cam.officer_required ? '#ef4444' : '#10b981' },
              ].map(({ label, value, color: c }) => (
                <div key={label} style={{
                  flex: '1 1 120px', padding: '14px 16px', borderRadius: '12px',
                  background: theme.mode === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
                  border: `1px solid ${theme.sectionDivider}`,
                  display: 'flex', flexDirection: 'column', gap: '4px',
                }}>
                  <span style={{ color: theme.textMuted, fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                    {label}
                  </span>
                  <span style={{ color: c, fontWeight: 800, fontSize: '28px', lineHeight: 1 }}>
                    {value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )
      })}

      {/* ── Empty state (no cameras yet) ──────────────────── */}
      {!loading && cameras.length === 0 && !error && (
        <div style={{ ...cardStyle, textAlign: 'center', padding: '60px' }}>
          <div style={{ fontSize: '40px', marginBottom: '12px' }}>📷</div>
          <p style={{ color: theme.textPrimary, fontWeight: 700, fontSize: '16px', margin: '0 0 6px 0' }}>No Camera Data</p>
          <p style={{ color: theme.textMuted, fontSize: '13px' }}>
            The /traffic-status endpoint returned an empty response. Check that YOLO detection threads started on the backend.
          </p>
        </div>
      )}

      {/* ── Disclaimer ────────────────────────────────────── */}
      <div style={{
        marginTop: '12px',
        padding: '14px 16px',
        borderRadius: '12px',
        background: theme.mode === 'dark' ? 'rgba(239, 68, 68, 0.05)' : 'rgba(239, 68, 68, 0.03)',
        border: `1px solid ${theme.mode === 'dark' ? 'rgba(239, 68, 68, 0.2)' : 'rgba(239, 68, 68, 0.15)'}`,
        color: theme.textSecondary,
        fontSize: '13px',
        lineHeight: '1.5',
      }}>
        ⚠️ <strong>Demo Mode:</strong> This page currently processes 2 sample CCTV recordings to demonstrate the detection pipeline. Once connected to live traffic cameras, this same system will automatically switch to real-time city-wide monitoring — no architecture changes required.
      </div>
    </div>
  )
}