import { useState, useEffect, useRef } from 'react'
import { getProfile, getOrders, submitOrder } from '../services/stationApi'
import { getUsername } from '../services/auth'

/* ─── colour helpers ─────────────────────────────────────── */
function severityColor(status) {
  return status === 'pending' ? '#ef4444' : '#22c55e'
}

/* ─── Upload Drop Zone ───────────────────────────────────── */
function DropZone({ label, file, onFile }) {
  const inputRef = useRef()

  const handleDrop = (e) => {
    e.preventDefault()
    const f = e.dataTransfer.files[0]
    if (f) onFile(f)
  }

  return (
    <div
      onClick={() => inputRef.current.click()}
      onDragOver={e => e.preventDefault()}
      onDrop={handleDrop}
      style={{
        border: file ? '2px solid #22c55e' : '2px dashed rgba(255,255,255,0.2)',
        borderRadius: '12px',
        padding: '20px',
        textAlign: 'center',
        cursor: 'pointer',
        background: file ? 'rgba(34,197,94,0.08)' : 'rgba(255,255,255,0.04)',
        transition: 'all 0.2s ease',
        minHeight: '90px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px',
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={e => onFile(e.target.files[0])}
      />
      <span style={{ fontSize: '24px' }}>{file ? '✅' : '📸'}</span>
      <span style={{ color: file ? '#86efac' : '#94a3b8', fontSize: '13px', fontWeight: 500 }}>
        {file ? file.name : label}
      </span>
      {!file && (
        <span style={{ color: '#475569', fontSize: '11px' }}>
          Drag & drop or click to upload
        </span>
      )}
    </div>
  )
}

/* ─── Order Modal ─────────────────────────────────────────── */
function OrderModal({ order, onClose, onSuccess }) {
  const [beforeFile, setBeforeFile] = useState(null)
  const [afterFile, setAfterFile]   = useState(null)
  const [loading, setLoading]       = useState(false)
  const [error, setError]           = useState('')

  const canSubmit = beforeFile && afterFile && !loading

  const handleSubmit = async () => {
    setLoading(true)
    setError('')
    try {
      await submitOrder(order.id, beforeFile, afterFile)
      onSuccess(order.id)
      onClose()
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 100,
      background: 'rgba(0,0,0,0.7)',
      backdropFilter: 'blur(6px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '16px', overflowY: 'auto',
    }}>
      <div style={{
        background: 'linear-gradient(135deg,#0f172a,#1e293b)',
        border: '1px solid rgba(255,255,255,0.12)',
        borderRadius: '20px',
        width: '100%',
        maxWidth: '560px',
        maxHeight: '90vh',
        display: 'flex', flexDirection: 'column',
        overflow: 'hidden',
        boxShadow: '0 25px 60px rgba(0,0,0,0.5)',
        boxSizing: 'border-box',
      }}>
        {/* Header */}
        <div style={{
          padding: '24px 24px 16px',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          background: 'rgba(15,23,42,0.92)',
          position: 'sticky', top: 0, zIndex: 2,
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
            <div>
              <p style={{ color: '#94a3b8', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '4px' }}>
                Deployment Order #{order.id}
              </p>
              <h2 style={{ color: '#f1f5f9', fontWeight: 700, fontSize: '16px', margin: 0, lineHeight: 1.4 }}>
                {order.zone || order.station_id}
              </h2>
            </div>
            <button
              onClick={onClose}
              style={{ background: 'none', border: 'none', color: '#64748b', fontSize: '22px', cursor: 'pointer', padding: '0 4px', lineHeight: 1 }}
            >✕</button>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
            {order.source && (
              <span style={{
                fontSize: '10px', fontWeight: 700, padding: '2px 8px', borderRadius: '999px',
                background: order.source === 'alerts' ? 'rgba(239,68,68,0.15)' : 'rgba(99,102,241,0.15)',
                color: order.source === 'alerts' ? '#ef4444' : '#818cf8',
                border: `1px solid ${order.source === 'alerts' ? 'rgba(239,68,68,0.3)' : 'rgba(99,102,241,0.3)'}`,
              }}>
                {order.source === 'alerts' ? '🚨 Via Alerts' : '🚔 Via Simulator'}
              </span>
            )}
            {order.pcis_score != null && (
              <span style={{
                fontSize: '10px', fontWeight: 700, padding: '2px 8px', borderRadius: '999px',
                background: 'rgba(239,68,68,0.12)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.25)',
              }}>
                PCIS {Number(order.pcis_score).toFixed(0)}
              </span>
            )}
          </div>
          <p style={{ color: '#475569', fontSize: '12px', marginTop: '8px' }}>
            Dispatched: {new Date(((order.timestamp_generated || order.created_at) || '') + 'Z').toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
          </p>
        </div>

        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '20px 24px' }}>
          {/* AI Brief */}
          {order.ai_brief && (
            <div style={{
              background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.2)',
              borderRadius: '10px', padding: '14px', marginBottom: '16px',
            }}>
              <p style={{ color: '#818cf8', fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '8px' }}>AI Deployment Brief</p>
              <p style={{ color: '#c7d2fe', fontSize: '12px', lineHeight: 1.7, margin: 0, whiteSpace: 'pre-wrap' }}>
                {order.ai_brief}
              </p>
            </div>
          )}

          {/* Upload zones */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '16px' }}>
            <DropZone label="Before Photo — scene before action" file={beforeFile} onFile={setBeforeFile} />
            <DropZone label="After Photo — scene after action"  file={afterFile}  onFile={setAfterFile}  />
          </div>

          {error && (
            <div style={{
              background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)',
              borderRadius: '8px', padding: '10px 14px', marginBottom: '16px',
              color: '#fca5a5', fontSize: '13px',
            }}>
              ⚠️ {error}
            </div>
          )}
        </div>

        {/* Buttons */}
        <div style={{
          padding: '16px 24px 24px',
          borderTop: '1px solid rgba(255,255,255,0.08)',
          background: 'rgba(15,23,42,0.95)',
          position: 'sticky', bottom: 0, zIndex: 2,
        }}>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              onClick={onClose}
              style={{
                flex: 1, padding: '11px',
                borderRadius: '10px',
                border: '1px solid rgba(255,255,255,0.12)',
                background: 'transparent',
                color: '#94a3b8', fontSize: '13px', fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={!canSubmit}
              style={{
                flex: 2, padding: '11px',
                borderRadius: '10px',
                border: 'none',
                background: canSubmit
                  ? 'linear-gradient(135deg,#ef4444,#dc2626)'
                  : 'rgba(255,255,255,0.07)',
                color: canSubmit ? '#fff' : '#475569',
                fontSize: '13px', fontWeight: 700,
                cursor: canSubmit ? 'pointer' : 'not-allowed',
                boxShadow: canSubmit ? '0 4px 14px rgba(239,68,68,0.4)' : 'none',
                transition: 'all 0.2s ease',
              }}
            >
              {loading ? 'Uploading…' : '🚀 Submit Report'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ─── Order Card ──────────────────────────────────────────── */
function OrderCard({ order, onOpen }) {
  const pcis = order.pcis_score
  const pcisColor = pcis == null ? null
    : pcis >= 80 ? '#ef4444' : pcis >= 60 ? '#f97316' : pcis >= 40 ? '#eab308' : '#10b981'

  const sourceBadge = order.source === 'alerts'
    ? { label: '🚨 Alerts',    bg: 'rgba(239,68,68,0.12)',   color: '#ef4444',  border: 'rgba(239,68,68,0.25)' }
    : order.source === 'simulator'
      ? { label: '🚔 Simulator', bg: 'rgba(99,102,241,0.12)',  color: '#818cf8', border: 'rgba(99,102,241,0.25)' }
      : null

  const displayZone = order.zone || order.station_id
  const dispatchTime = order.timestamp_generated || order.created_at

  return (
    <div
      onClick={() => onOpen(order)}
      style={{
        background: 'rgba(255,255,255,0.04)',
        border: '1px solid rgba(255,255,255,0.09)',
        borderLeft: '4px solid #ef4444',
        borderRadius: '12px',
        padding: '16px 20px',
        cursor: 'pointer',
        transition: 'background 0.2s ease, transform 0.15s ease',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: '12px',
      }}
      onMouseEnter={e => {
        e.currentTarget.style.background = 'rgba(239,68,68,0.08)'
        e.currentTarget.style.transform  = 'translateY(-1px)'
      }}
      onMouseLeave={e => {
        e.currentTarget.style.background = 'rgba(255,255,255,0.04)'
        e.currentTarget.style.transform  = 'translateY(0)'
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        {/* Top badges row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
          <span style={{
            background: 'rgba(239,68,68,0.18)', color: '#fca5a5',
            fontSize: '10px', fontWeight: 700,
            padding: '3px 9px', borderRadius: '999px',
            border: '1px solid rgba(239,68,68,0.35)',
            textTransform: 'uppercase', letterSpacing: '0.06em', flexShrink: 0,
          }}>
            🔴 ORDER #{order.id}
          </span>
          <span style={{
            background: 'rgba(239,68,68,0.12)', color: '#fca5a5',
            fontSize: '10px', fontWeight: 600,
            padding: '2px 8px', borderRadius: '999px',
            border: '1px solid rgba(239,68,68,0.2)', flexShrink: 0,
          }}>
            {order.status}
          </span>
          {sourceBadge && (
            <span style={{
              fontSize: '10px', fontWeight: 700,
              padding: '2px 8px', borderRadius: '999px',
              background: sourceBadge.bg, color: sourceBadge.color, border: `1px solid ${sourceBadge.border}`,
              flexShrink: 0,
            }}>
              {sourceBadge.label}
            </span>
          )}
          {pcis != null && (
            <span style={{
              fontSize: '10px', fontWeight: 700,
              padding: '2px 8px', borderRadius: '999px',
              background: `${pcisColor}18`, color: pcisColor, border: `1px solid ${pcisColor}40`,
              flexShrink: 0,
            }}>
              PCIS {pcis.toFixed(0)}
            </span>
          )}
        </div>

        {/* Zone name */}
        <p style={{ color: '#e2e8f0', fontSize: '14px', fontWeight: 600, margin: '0 0 4px 0' }}>
          {displayZone}
        </p>

        {/* Instructions excerpt */}
        <p style={{
          color: '#94a3b8', fontSize: '13px', fontWeight: 400, margin: '0 0 6px 0',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }}>
          {order.instructions}
        </p>

        <p style={{ color: '#475569', fontSize: '11px', margin: 0 }}>
          Dispatched: {new Date((dispatchTime || '') + (dispatchTime?.endsWith('Z') ? '' : 'Z')).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
        </p>
      </div>
      <span style={{
        flexShrink: 0,
        background: 'linear-gradient(135deg,#ef4444,#dc2626)',
        color: '#fff', fontSize: '12px', fontWeight: 600,
        padding: '7px 14px', borderRadius: '8px',
        boxShadow: '0 3px 10px rgba(239,68,68,0.35)',
        alignSelf: 'center',
      }}>
        Open →
      </span>
    </div>
  )
}

/* ─── Stat Card ───────────────────────────────────────────── */
function StatCard({ icon, label, value, accent }) {
  return (
    <div style={{
      background: 'rgba(255,255,255,0.05)',
      border: `1px solid ${accent}30`,
      borderTop: `3px solid ${accent}`,
      borderRadius: '14px',
      padding: '20px',
      flex: 1,
      minWidth: '140px',
      position: 'relative',
      overflow: 'hidden',
    }}>
      <div style={{
        position: 'absolute', top: '-20px', right: '-20px',
        width: '70px', height: '70px', borderRadius: '50%',
        background: accent, opacity: 0.1, filter: 'blur(18px)',
      }} />
      <div style={{ fontSize: '28px', marginBottom: '8px' }}>{icon}</div>
      <p style={{ color: '#94a3b8', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', margin: '0 0 4px 0' }}>
        {label}
      </p>
      <p style={{ color: '#f1f5f9', fontSize: '26px', fontWeight: 800, margin: 0 }}>
        {value}
      </p>
    </div>
  )
}

/* ─── Toast ───────────────────────────────────────────────── */
function Toast({ message, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2800)
    return () => clearTimeout(t)
  }, [onDone])

  return (
    <div style={{
      position: 'fixed', bottom: '32px', left: '50%', transform: 'translateX(-50%)',
      zIndex: 200,
      background: 'linear-gradient(135deg,#166534,#15803d)',
      color: '#dcfce7', fontSize: '14px', fontWeight: 600,
      padding: '14px 28px', borderRadius: '12px',
      boxShadow: '0 8px 30px rgba(0,0,0,0.4)',
      display: 'flex', alignItems: 'center', gap: '10px',
      animation: 'fadeIn 0.3s ease',
    }}>
      <span>✅</span> {message}
    </div>
  )
}

/* ─── Main StationPage ────────────────────────────────────── */
export default function StationPage({ onLogout }) {
  const [profile, setProfile]       = useState(null)
  const [orders, setOrders]         = useState([])
  const [loading, setLoading]       = useState(true)
  const [selectedOrder, setSelected]= useState(null)
  const [toast, setToast]           = useState('')

  const stationName = getUsername()

  useEffect(() => {
    Promise.all([getProfile(), getOrders()])
      .then(([p, o]) => { setProfile(p); setOrders(o) })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  const handleOrderSuccess = (completedId) => {
    setOrders(prev => prev.filter(o => o.id !== completedId))
    setToast('Report submitted successfully! Order closed.')
  }

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh',
        background: 'linear-gradient(135deg,#020617,#0f172a)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: '#94a3b8', fontSize: '16px', fontWeight: 500,
        gap: '12px',
      }}>
        <span style={{ animation: 'spin 1s linear infinite', display: 'inline-block' }}>⚙️</span>
        Loading Station Portal…
      </div>
    )
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg,#020617 0%,#0f172a 50%,#1e1b4b 100%)',
      fontFamily: "'Inter','Segoe UI',sans-serif",
      color: '#f1f5f9',
    }}>
      <style>{`
        @keyframes fadeIn { from { opacity:0; transform:translateY(8px) translateX(-50%) } to { opacity:1; transform:translateY(0) translateX(-50%) } }
        @keyframes spin { to { transform: rotate(360deg) } }
        * { box-sizing: border-box; margin: 0; padding: 0 }
      `}</style>

      {/* ── HEADER ─────────────────────────────────────────── */}
      <header style={{
        background: 'rgba(2,6,23,0.85)',
        backdropFilter: 'blur(20px)',
        borderBottom: '1px solid rgba(255,255,255,0.07)',
        padding: '0 24px',
        height: '64px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        position: 'sticky', top: 0, zIndex: 50,
      }}>
        {/* Logo + station name */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '40px', height: '40px', borderRadius: '10px',
            background: 'linear-gradient(135deg,#1d4ed8,#7c3aed)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '20px',
            boxShadow: '0 4px 14px rgba(124,58,237,0.4)',
          }}>🛡️</div>
          <div>
            <p style={{ color: '#64748b', fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
              Bengaluru Traffic Police
            </p>
            <p style={{ color: '#f1f5f9', fontSize: '15px', fontWeight: 700, letterSpacing: '0.01em' }}>
              {profile?.station_name || stationName?.toUpperCase()}
            </p>
          </div>
        </div>

        {/* Logout */}
        <button
          onClick={onLogout}
          style={{
            padding: '8px 18px',
            borderRadius: '8px',
            border: '1px solid rgba(255,255,255,0.12)',
            background: 'rgba(255,255,255,0.05)',
            color: '#94a3b8', fontSize: '13px', fontWeight: 600,
            cursor: 'pointer',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = 'rgba(239,68,68,0.15)'; e.currentTarget.style.color = '#fca5a5' }}
          onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; e.currentTarget.style.color = '#94a3b8' }}
        >
          Logout →
        </button>
      </header>

      {/* ── BODY ───────────────────────────────────────────── */}
      <main style={{ maxWidth: '900px', margin: '0 auto', padding: '32px 20px' }}>

        {/* Unit Overview Cards */}
        <section style={{ marginBottom: '36px' }}>
          <h2 style={{ color: '#94a3b8', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '16px' }}>
            Unit Overview
          </h2>
          <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
            <StatCard icon="👮" label="Officers On Duty" value={profile?.officers ?? '—'} accent="#3b82f6" />
            <StatCard icon="🚛" label="Tow Vehicles"     value={profile?.tow_vehicles ?? '—'} accent="#f97316" />
            <StatCard icon="📍" label="Zone"             value={profile?.zone ?? '—'} accent="#8b5cf6" />
            <StatCard icon="📋" label="Pending Orders"   value={orders.length} accent="#ef4444" />
          </div>
        </section>

        {/* Deployment Orders */}
        <section>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <h2 style={{ color: '#94a3b8', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
              Deployment Orders
            </h2>
            {orders.length > 0 && (
              <span style={{
                background: 'rgba(239,68,68,0.15)', color: '#fca5a5',
                fontSize: '11px', fontWeight: 700,
                padding: '3px 10px', borderRadius: '999px',
                border: '1px solid rgba(239,68,68,0.3)',
              }}>
                {orders.length} pending
              </span>
            )}
          </div>

          {orders.length === 0 ? (
            <div style={{
              background: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.07)',
              borderRadius: '14px',
              padding: '48px 20px',
              textAlign: 'center',
            }}>
              <p style={{ fontSize: '40px', marginBottom: '12px' }}>✅</p>
              <p style={{ color: '#94a3b8', fontSize: '15px', fontWeight: 500 }}>All clear — no pending orders</p>
              <p style={{ color: '#475569', fontSize: '13px', marginTop: '4px' }}>New orders from admin will appear here</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {orders.map(order => (
                <OrderCard key={order.id} order={order} onOpen={setSelected} />
              ))}
            </div>
          )}
        </section>
      </main>

      {/* ── ORDER MODAL ────────────────────────────────────── */}
      {selectedOrder && (
        <OrderModal
          order={selectedOrder}
          onClose={() => setSelected(null)}
          onSuccess={handleOrderSuccess}
        />
      )}

      {/* ── SUCCESS TOAST ──────────────────────────────────── */}
      {toast && <Toast message={toast} onDone={() => setToast('')} />}
    </div>
  )
}
