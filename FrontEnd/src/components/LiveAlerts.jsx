import { useState, useEffect, useRef, useCallback } from 'react'
import { useTheme } from '../ThemeContext'
import { getAlerts } from '../services/api'

const POLL_INTERVAL_MS = 3 * 60 * 1000  // 3 minutes

/* ── Toast notification ─────────────────────────────────────── */
function Toast({ message, onDismiss, theme }) {
  useEffect(() => {
    const t = setTimeout(onDismiss, 6000)
    return () => clearTimeout(t)
  }, [onDismiss])

  return (
    <div style={{
      position: 'fixed', top: '80px', right: '24px', zIndex: 200,
      background: 'linear-gradient(135deg,#ef4444,#dc2626)',
      color: '#fff', borderRadius: '12px',
      padding: '14px 18px', maxWidth: '340px',
      boxShadow: '0 8px 24px rgba(239,68,68,0.5)',
      display: 'flex', alignItems: 'flex-start', gap: '10px',
      animation: 'slideIn 0.3s ease',
    }}>
      <span style={{ fontSize: '20px', flexShrink: 0 }}>🚨</span>
      <div style={{ flex: 1 }}>
        <p style={{ fontWeight: 700, fontSize: '13px', margin: '0 0 3px 0' }}>New Critical Alert</p>
        <p style={{ fontSize: '12px', opacity: 0.9, margin: 0, lineHeight: 1.4 }}>{message}</p>
      </div>
      <button
        onClick={onDismiss}
        style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: '16px', opacity: 0.8, flexShrink: 0, lineHeight: 1 }}
      >✕</button>
    </div>
  )
}

/* ── Alert card ─────────────────────────────────────────────── */
function AlertCard({ alert, onZoneClick, theme }) {
  const tierColor = alert.pcis >= 80 ? '#ef4444' : alert.pcis >= 60 ? '#f97316' : '#eab308'

  return (
    <div
      onClick={() => onZoneClick(alert.zone)}
      style={{
        padding: '16px', borderRadius: '12px', cursor: 'pointer',
        background: theme.mode === 'dark' ? 'rgba(239,68,68,0.07)' : 'rgba(239,68,68,0.04)',
        border: '1px solid rgba(239,68,68,0.25)',
        borderLeft: '4px solid #ef4444',
        transition: 'background 0.15s ease, transform 0.15s ease',
        display: 'flex', gap: '14px', alignItems: 'flex-start',
      }}
      onMouseEnter={e => {
        e.currentTarget.style.background = theme.mode === 'dark' ? 'rgba(239,68,68,0.12)' : 'rgba(239,68,68,0.08)'
        e.currentTarget.style.transform = 'translateX(3px)'
      }}
      onMouseLeave={e => {
        e.currentTarget.style.background = theme.mode === 'dark' ? 'rgba(239,68,68,0.07)' : 'rgba(239,68,68,0.04)'
        e.currentTarget.style.transform = 'translateX(0)'
      }}
    >
      {/* Pulse dot */}
      <div style={{ paddingTop: '3px', flexShrink: 0 }}>
        <div style={{
          width: '10px', height: '10px', borderRadius: '50%',
          background: '#ef4444', boxShadow: '0 0 6px rgba(239,68,68,0.7)',
          animation: 'pulse 2s infinite',
        }} />
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
          <span style={{ color: theme.textPrimary, fontWeight: 700, fontSize: '14px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flex: 1 }}>
            {alert.zone}
          </span>
          <span style={{
            marginLeft: '10px', padding: '3px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: 700, flexShrink: 0,
            background: `${tierColor}20`, color: tierColor, border: `1px solid ${tierColor}40`,
          }}>
            {alert.level}
          </span>
        </div>

        <p style={{ color: theme.textMuted, fontSize: '12px', margin: '0 0 8px 0', lineHeight: 1.5 }}>
          {alert.message}
        </p>

        <div style={{ display: 'flex', gap: '12px' }}>
          <span style={{
            padding: '3px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: 600,
            background: 'rgba(239,68,68,0.12)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.25)',
          }}>
            PCIS {alert.pcis.toFixed(0)}
          </span>
          <span style={{
            padding: '3px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: 600,
            background: 'rgba(249,115,22,0.12)', color: '#fdba74', border: '1px solid rgba(249,115,22,0.25)',
          }}>
            {alert.predicted_violations} violations
          </span>
        </div>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════
   MAIN COMPONENT — LiveAlerts
═══════════════════════════════════════════════════════════ */
export default function LiveAlerts({ onZoneClick }) {
  const { theme }                   = useTheme()
  const [alerts, setAlerts]         = useState(null)   // null = never fetched
  const [loading, setLoading]       = useState(false)
  const [error, setError]           = useState(null)
  const [lastFetch, setLastFetch]   = useState(null)
  const [toast, setToast]           = useState(null)
  const prevZonesRef                = useRef(new Set())
  const intervalRef                 = useRef(null)

  const fetchAlerts = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await getAlerts()
      const newZones = (data.critical_zones || []).map(z => z.zone)
      const prevZones = prevZonesRef.current

      // Detect newly appearing critical zones → toast
      const brandNew = newZones.filter(z => !prevZones.has(z))
      if (brandNew.length > 0 && prevZones.size > 0) {
        const first = data.critical_zones.find(z => z.zone === brandNew[0])
        if (first) setToast(first.message)
      }
      prevZonesRef.current = new Set(newZones)

      setAlerts(data)
      setLastFetch(new Date())
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  // Start polling; first fetch happens immediately when component mounts
  useEffect(() => {
    fetchAlerts()
    intervalRef.current = setInterval(fetchAlerts, POLL_INTERVAL_MS)
    return () => clearInterval(intervalRef.current)
  }, [fetchAlerts])

  const criticalZones = alerts?.critical_zones ?? []

  return (
    <>
      {/* Toast */}
      {toast && <Toast message={toast} onDismiss={() => setToast(null)} theme={theme} />}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h2 style={{ color: theme.textPrimary, fontWeight: 700, fontSize: '20px', margin: '0 0 4px 0' }}>
              🚨 Live Alerts Feed
            </h2>
            <p style={{ color: theme.textMuted, fontSize: '13px', margin: 0 }}>
              Zones with PCIS ≥ 80 · Polling every 3 minutes
              {lastFetch && (
                <span style={{ marginLeft: '8px', color: theme.textMuted }}>
                  · Last updated: {lastFetch.toLocaleTimeString()}
                </span>
              )}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {alerts && (
              <div style={{
                padding: '6px 14px', borderRadius: '999px',
                background: criticalZones.length > 0 ? 'rgba(239,68,68,0.12)' : 'rgba(16,185,129,0.12)',
                border: `1px solid ${criticalZones.length > 0 ? 'rgba(239,68,68,0.3)' : 'rgba(16,185,129,0.3)'}`,
                display: 'flex', alignItems: 'center', gap: '6px',
              }}>
                <div style={{
                  width: '8px', height: '8px', borderRadius: '50%',
                  background: criticalZones.length > 0 ? '#ef4444' : '#10b981',
                  boxShadow: `0 0 6px ${criticalZones.length > 0 ? 'rgba(239,68,68,0.6)' : 'rgba(16,185,129,0.6)'}`,
                  animation: 'pulse 2s infinite',
                }} />
                <span style={{ color: criticalZones.length > 0 ? '#fca5a5' : '#34d399', fontWeight: 700, fontSize: '13px' }}>
                  {criticalZones.length} Critical
                </span>
              </div>
            )}

            <button
              onClick={fetchAlerts}
              disabled={loading}
              style={{
                padding: '8px 16px', borderRadius: '10px',
                border: `1px solid ${theme.cardBorder}`,
                background: 'transparent', color: theme.textSecondary,
                fontSize: '12px', fontWeight: 600, cursor: loading ? 'not-allowed' : 'pointer',
                transition: 'all 0.2s ease',
                display: 'flex', alignItems: 'center', gap: '6px',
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
        </div>
        <style>{`
          @keyframes spin { to { transform: rotate(360deg) } }
          @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }
          @keyframes slideIn { from{transform:translateX(100%);opacity:0} to{transform:translateX(0);opacity:1} }
        `}</style>

        {/* Error */}
        {error && (
          <div style={{
            padding: '12px 16px', borderRadius: '10px',
            background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
            color: '#fca5a5', fontSize: '13px',
          }}>
            ⚠ {error} — will retry in 3 minutes
          </div>
        )}

        {/* Loading skeleton */}
        {loading && !alerts && (
          <div style={{
            padding: '48px', textAlign: 'center',
            background: theme.cardBg, border: `1px solid ${theme.cardBorder}`,
            borderRadius: '16px',
          }}>
            <div style={{ width: '32px', height: '32px', borderRadius: '50%', border: '3px solid rgba(239,68,68,0.2)', borderTopColor: '#ef4444', animation: 'spin 0.8s linear infinite', margin: '0 auto 16px' }} />
            <p style={{ color: theme.textMuted, fontSize: '14px' }}>
              Analysing all zones for critical congestion… (takes 2–3 seconds)
            </p>
          </div>
        )}

        {/* All clear */}
        {alerts && criticalZones.length === 0 && (
          <div style={{
            padding: '48px', textAlign: 'center',
            background: theme.cardBg, border: `1px solid ${theme.cardBorder}`,
            borderRadius: '16px',
            boxShadow: theme.cardShadowBase,
          }}>
            <div style={{ fontSize: '40px', marginBottom: '12px' }}>✅</div>
            <p style={{ color: '#34d399', fontWeight: 700, fontSize: '16px', margin: '0 0 6px 0' }}>All Clear</p>
            <p style={{ color: theme.textMuted, fontSize: '13px' }}>No zones currently at critical PCIS ≥ 80</p>
          </div>
        )}

        {/* Alert cards */}
        {criticalZones.length > 0 && (
          <div style={{
            background: theme.cardBg, border: `1px solid ${theme.cardBorder}`,
            borderRadius: '16px', overflow: 'hidden',
            boxShadow: theme.cardShadowBase,
          }}>
            <div style={{
              padding: '12px 20px', borderBottom: `1px solid ${theme.sectionDivider}`,
              background: 'rgba(239,68,68,0.06)',
            }}>
              <span style={{ color: '#fca5a5', fontSize: '12px', fontWeight: 600 }}>
                {criticalZones.length} zone{criticalZones.length !== 1 ? 's' : ''} require immediate attention · Click any card to navigate map
              </span>
            </div>
            <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {criticalZones.map(alert => (
                <AlertCard key={alert.zone} alert={alert} onZoneClick={onZoneClick} theme={theme} />
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  )
}
