import { useState, useEffect, useRef, useCallback } from 'react'
import { useTheme } from '../ThemeContext'
import { getActivity, approveOrder, discardOrder } from '../services/api'

/* ── Helpers ─────────────────────────────────────────────────── */
function pcisColor(score) {
  if (score == null) return '#6b7280'
  if (score >= 80) return '#ef4444'
  if (score >= 60) return '#f97316'
  if (score >= 40) return '#eab308'
  return '#10b981'
}

function statusBadge(status) {
  switch (status) {
    case 'pending':   return { bg: 'rgba(234,179,8,0.15)',   color: '#facc15', border: 'rgba(234,179,8,0.3)',   label: '⏳ Pending'   }
    case 'completed': return { bg: 'rgba(59,130,246,0.15)',  color: '#60a5fa', border: 'rgba(59,130,246,0.3)',  label: '📬 Completed' }
    case 'approved':  return { bg: 'rgba(16,185,129,0.15)',  color: '#34d399', border: 'rgba(16,185,129,0.3)',  label: '✅ Approved'  }
    case 'discarded': return { bg: 'rgba(107,114,128,0.15)', color: '#9ca3af', border: 'rgba(107,114,128,0.3)', label: '🗑 Discarded' }
    default:          return { bg: 'rgba(107,114,128,0.15)', color: '#9ca3af', border: 'rgba(107,114,128,0.3)', label: status }
  }
}

function formatLocalTime(isoStr) {
  if (!isoStr) return '—'
  try {
    const d = new Date(isoStr.endsWith('Z') ? isoStr : isoStr + 'Z')
    return d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
  } catch { return isoStr }
}

/* ── Submission View Modal ──────────────────────────────────── */
function SubmissionModal({ order, theme, onApprove, onDiscard, onClose }) {
  const [acting, setActing] = useState(null) // 'approve' | 'discard' | null

  async function handleApprove() {
    setActing('approve')
    try {
      await approveOrder(order.id)
      onApprove(order.id)
      onClose()
    } catch (e) {
      console.error(e)
    } finally { setActing(null) }
  }

  async function handleDiscard() {
    setActing('discard')
    try {
      await discardOrder(order.id)
      onDiscard(order.id)
      onClose()
    } catch (e) {
      console.error(e)
    } finally { setActing(null) }
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 200,
        background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px',
      }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div style={{
        background: theme.mode === 'dark' ? '#0f172a' : '#fff',
        border: `1px solid ${theme.cardBorder}`,
        borderRadius: '20px', padding: '28px',
        maxWidth: '700px', width: '100%',
        maxHeight: '90vh', overflowY: 'auto',
        boxShadow: '0 30px 70px rgba(0,0,0,0.6)',
      }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
          <div>
            <p style={{ color: theme.textMuted, fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '4px' }}>
              Submission Review — Order #{order.id}
            </p>
            <h2 style={{ color: theme.textPrimary, fontWeight: 800, fontSize: '18px', margin: 0 }}>
              {order.zone || order.station_id}
            </h2>
            <p style={{ color: theme.textMuted, fontSize: '12px', marginTop: '4px' }}>
              Submitted: {formatLocalTime(order.submitted_at)}
            </p>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: theme.textMuted, fontSize: '22px', cursor: 'pointer', padding: '2px 6px' }}
          >✕</button>
        </div>

        {/* Images */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '20px' }}>
          {[
            { label: 'Before', url: order.before_image_url },
            { label: 'After',  url: order.after_image_url  },
          ].map(({ label, url }) => (
            <div key={label} style={{
              borderRadius: '12px', overflow: 'hidden',
              border: `1px solid ${theme.cardBorder}`,
              background: theme.mode === 'dark' ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)',
            }}>
              <p style={{ color: theme.textMuted, fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', padding: '10px 14px 0' }}>
                {label}
              </p>
              {url ? (
                <img
                  src={url} alt={label}
                  style={{ width: '100%', height: '200px', objectFit: 'cover', display: 'block', marginTop: '8px' }}
                />
              ) : (
                <div style={{ height: '200px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: theme.textMuted, fontSize: '13px' }}>
                  No image
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Action buttons */}
        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            id={`btn-approve-order-${order.id}`}
            onClick={handleApprove}
            disabled={!!acting}
            style={{
              flex: 1, padding: '12px',
              borderRadius: '10px', border: 'none',
              background: acting === 'approve' ? 'rgba(16,185,129,0.3)' : 'linear-gradient(135deg,#10b981,#059669)',
              color: '#fff', fontWeight: 700, fontSize: '14px',
              cursor: acting ? 'not-allowed' : 'pointer',
              boxShadow: acting ? 'none' : '0 4px 14px rgba(16,185,129,0.35)',
              transition: 'all 0.2s ease',
            }}
          >
            {acting === 'approve' ? 'Approving…' : '✅ Accept'}
          </button>
          <button
            id={`btn-discard-order-${order.id}`}
            onClick={handleDiscard}
            disabled={!!acting}
            style={{
              flex: 1, padding: '12px',
              borderRadius: '10px', border: 'none',
              background: acting === 'discard' ? 'rgba(107,114,128,0.3)' : 'rgba(239,68,68,0.15)',
              color: acting === 'discard' ? '#9ca3af' : '#fca5a5',
              fontWeight: 700, fontSize: '14px',
              cursor: acting ? 'not-allowed' : 'pointer',
              border: '1px solid rgba(239,68,68,0.3)',
              transition: 'all 0.2s ease',
            }}
          >
            {acting === 'discard' ? 'Discarding…' : '🗑 Discard'}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ── Activity Card ───────────────────────────────────────────── */
function ActivityCard({ order, theme, onViewSubmission, onLocalApprove, onLocalDiscard }) {
  const color  = pcisColor(order.pcis_score)
  const badge  = statusBadge(order.status)
  const source = order.source

  const sourceBadge = source === 'alerts'
    ? { label: '🚨 Alerts',    bg: 'rgba(239,68,68,0.12)',  color: '#ef4444',  border: 'rgba(239,68,68,0.25)' }
    : source === 'simulator'
      ? { label: '🚔 Simulator', bg: 'rgba(99,102,241,0.12)', color: '#818cf8', border: 'rgba(99,102,241,0.25)' }
      : null

  const isFinal = order.status === 'approved' || order.status === 'discarded'

  return (
    <div style={{
      background: theme.cardBg,
      border: `1px solid ${theme.cardBorder}`,
      borderLeft: `4px solid ${color}`,
      borderRadius: '14px', padding: '18px 20px',
      transition: 'background 0.2s ease',
      display: 'flex', flexDirection: 'column', gap: '10px',
    }}>
      {/* Top row */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ color: theme.textPrimary, fontWeight: 700, fontSize: '15px', margin: '0 0 6px 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {order.zone || order.station_id || '—'}
          </p>
          <div style={{ display: 'flex', gap: '7px', flexWrap: 'wrap', alignItems: 'center' }}>
            {/* Status badge */}
            <span style={{
              padding: '3px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: 700,
              background: badge.bg, color: badge.color, border: `1px solid ${badge.border}`,
            }}>
              {badge.label}
            </span>
            {/* Source badge */}
            {sourceBadge && (
              <span style={{
                padding: '3px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: 700,
                background: sourceBadge.bg, color: sourceBadge.color, border: `1px solid ${sourceBadge.border}`,
              }}>
                {sourceBadge.label}
              </span>
            )}
            {/* PCIS badge */}
            {order.pcis_score != null && (
              <span style={{
                padding: '3px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: 700,
                background: `${color}18`, color: color, border: `1px solid ${color}40`,
              }}>
                PCIS {Number(order.pcis_score).toFixed(0)}
              </span>
            )}
          </div>
        </div>
        {/* Timestamps */}
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <p style={{ color: theme.textMuted, fontSize: '11px', margin: '0 0 2px 0' }}>
            {formatLocalTime(order.timestamp_generated || order.created_at)}
          </p>
          <p style={{ color: theme.textMuted, fontSize: '10px' }}>
            Station: {order.station_id}
          </p>
        </div>
      </div>

      {/* AI Brief excerpt */}
      {order.ai_brief && (
        <p style={{
          color: theme.textMuted, fontSize: '12px', lineHeight: 1.5, margin: 0,
          overflow: 'hidden', textOverflow: 'ellipsis',
          display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
        }}>
          {order.ai_brief}
        </p>
      )}

      {/* View Submission button — only for completed orders */}
      {order.status === 'completed' && !isFinal && (
        <button
          id={`btn-view-submission-${order.id}`}
          onClick={() => onViewSubmission(order)}
          style={{
            alignSelf: 'flex-start', padding: '7px 16px',
            borderRadius: '8px', border: 'none', cursor: 'pointer',
            background: 'linear-gradient(135deg,#3b82f6,#2563eb)',
            color: '#fff', fontWeight: 700, fontSize: '12px',
            boxShadow: '0 3px 10px rgba(59,130,246,0.35)',
            transition: 'all 0.2s ease',
          }}
        >
          📬 View Submission
        </button>
      )}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════
   MAIN COMPONENT — ActivityPage
═══════════════════════════════════════════════════════════ */
export default function ActivityPage() {
  const { theme } = useTheme()
  const [orders, setOrders]               = useState([])
  const [loading, setLoading]             = useState(true)
  const [error, setError]                 = useState(null)
  const [lastFetch, setLastFetch]         = useState(null)
  const [viewingOrder, setViewingOrder]   = useState(null)
  const intervalRef                       = useRef(null)

  const fetchActivity = useCallback(async () => {
    try {
      const data = await getActivity()
      setOrders(Array.isArray(data) ? data : [])
      setLastFetch(new Date())
      setError(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchActivity()
    intervalRef.current = setInterval(fetchActivity, 60_000) // 60s poll
    return () => clearInterval(intervalRef.current)
  }, [fetchActivity])

  function handleLocalStatusUpdate(orderId, newStatus) {
    setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: newStatus } : o))
  }

  const cardStyle = {
    background: theme.cardBg, border: `1px solid ${theme.cardBorder}`,
    borderRadius: '16px', padding: '24px',
    boxShadow: `0 4px 20px ${theme.cardShadowBase}`,
  }

  return (
    <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ color: theme.textPrimary, fontWeight: 700, fontSize: '20px', margin: '0 0 4px 0' }}>
            📋 Activity Review
          </h2>
          <p style={{ color: theme.textMuted, fontSize: '13px', margin: 0 }}>
            All deployment orders · Auto-refreshes every 60 seconds
            {lastFetch && (
              <span style={{ marginLeft: '8px' }}>
                · Last updated: {lastFetch.toLocaleTimeString()}
              </span>
            )}
          </p>
        </div>
        <button
          onClick={fetchActivity}
          disabled={loading}
          style={{
            padding: '8px 16px', borderRadius: '10px',
            border: `1px solid ${theme.cardBorder}`,
            background: 'transparent', color: theme.textSecondary,
            fontSize: '12px', fontWeight: 600, cursor: loading ? 'not-allowed' : 'pointer',
            transition: 'all 0.2s ease',
          }}
        >
          {loading ? (
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '12px', height: '12px', borderRadius: '50%', border: '2px solid rgba(107,114,128,0.4)', borderTopColor: '#9ca3af', animation: 'spin 0.8s linear infinite' }} />
              Refreshing…
            </span>
          ) : '↻ Refresh'}
        </button>
      </div>

      {/* Summary chips */}
      {orders.length > 0 && (() => {
        const counts = { pending: 0, completed: 0, approved: 0, discarded: 0 }
        orders.forEach(o => { if (counts[o.status] !== undefined) counts[o.status]++ })
        return (
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {[
              { key: 'pending',   label: 'Pending',   color: '#facc15' },
              { key: 'completed', label: 'Completed',  color: '#60a5fa' },
              { key: 'approved',  label: 'Approved',   color: '#34d399' },
              { key: 'discarded', label: 'Discarded',  color: '#9ca3af' },
            ].map(({ key, label, color }) => counts[key] > 0 && (
              <span key={key} style={{
                padding: '5px 14px', borderRadius: '999px', fontSize: '12px', fontWeight: 700,
                background: `${color}18`, color, border: `1px solid ${color}40`,
              }}>
                {counts[key]} {label}
              </span>
            ))}
          </div>
        )
      })()}

      {/* Error */}
      {error && (
        <div style={{
          padding: '12px 16px', borderRadius: '10px',
          background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
          color: '#fca5a5', fontSize: '13px',
        }}>
          ⚠ {error}
        </div>
      )}

      {/* Loading skeleton */}
      {loading && orders.length === 0 && (
        <div style={{ ...cardStyle, textAlign: 'center', padding: '60px' }}>
          <div style={{ width: '32px', height: '32px', borderRadius: '50%', border: '3px solid rgba(99,102,241,0.2)', borderTopColor: '#6366f1', animation: 'spin 0.8s linear infinite', margin: '0 auto 16px' }} />
          <p style={{ color: theme.textMuted, fontSize: '14px' }}>Loading activity…</p>
        </div>
      )}

      {/* Empty state */}
      {!loading && orders.length === 0 && !error && (
        <div style={{ ...cardStyle, textAlign: 'center', padding: '60px' }}>
          <div style={{ fontSize: '40px', marginBottom: '12px' }}>📭</div>
          <p style={{ color: theme.textPrimary, fontWeight: 700, fontSize: '16px', margin: '0 0 6px 0' }}>No Activity Yet</p>
          <p style={{ color: theme.textMuted, fontSize: '13px' }}>
            Dispatch enforcement orders from the Alerts or Simulator tabs to see them here.
          </p>
        </div>
      )}

      {/* Order cards */}
      {orders.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {orders.map(order => (
            <ActivityCard
              key={order.id}
              order={order}
              theme={theme}
              onViewSubmission={setViewingOrder}
              onLocalApprove={id => handleLocalStatusUpdate(id, 'approved')}
              onLocalDiscard={id => handleLocalStatusUpdate(id, 'discarded')}
            />
          ))}
        </div>
      )}

      {/* Submission modal */}
      {viewingOrder && (
        <SubmissionModal
          order={viewingOrder}
          theme={theme}
          onApprove={id => handleLocalStatusUpdate(id, 'approved')}
          onDiscard={id => handleLocalStatusUpdate(id, 'discarded')}
          onClose={() => setViewingOrder(null)}
        />
      )}
    </div>
  )
}
