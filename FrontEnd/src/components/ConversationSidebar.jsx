/* ─────────────────────────────────────────────────────────────
   ConversationSidebar — Unified sidebar for Chat & Analyst threads
   Similar to ChatGPT's conversation list, but mode-aware.
───────────────────────────────────────────────────────────── */
import { useState, useEffect, useCallback, useRef, forwardRef, useImperativeHandle } from 'react'
import { getThreads, deleteThread } from '../services/api'

// ── Icons ────────────────────────────────────────────────────
const ChatIcon    = () => <span style={{ fontSize: '15px' }}>📄</span>
const AnalystIcon = () => <span style={{ fontSize: '15px' }}>📊</span>
const TrashIcon   = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/>
    <path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>
  </svg>
)
const PlusIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
  </svg>
)

// ── Helpers ──────────────────────────────────────────────────
function groupByDate(threads) {
  const now   = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yest  = new Date(today); yest.setDate(yest.getDate() - 1)

  const groups = { Today: [], Yesterday: [], Older: [] }
  for (const t of threads) {
    const d = new Date(t.updated_at || t.created_at)
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate())
    if (day >= today)         groups.Today.push(t)
    else if (day >= yest)     groups.Yesterday.push(t)
    else                      groups.Older.push(t)
  }
  return groups
}

function relativeTime(isoStr) {
  const diff = Date.now() - new Date(isoStr).getTime()
  const mins  = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days  = Math.floor(diff / 86400000)
  if (mins < 1)    return 'just now'
  if (mins < 60)   return `${mins}m ago`
  if (hours < 24)  return `${hours}h ago`
  return `${days}d ago`
}

// ── Main Component ───────────────────────────────────────────
const ConversationSidebar = forwardRef(function ConversationSidebar({
  activeThreadId,
  onThreadClick,        // (thread) => void
  onNewChat,            // () => void
  onNewAnalyst,         // () => void
  isOpen,
  onClose,
  theme,
}, ref) {
  const [threads,    setThreads]    = useState([])
  const [loading,    setLoading]    = useState(true)
  const [error,      setError]      = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  const [newMenuOpen, setNewMenuOpen] = useState(false)
  const newMenuRef = useRef(null)

  // ── Fetch threads ──────────────────────────────────────────
  const fetchThreads = useCallback(() => {
    setLoading(true)
    setError(null)
    getThreads()
      .then(data => { setThreads(data); setLoading(false) })
      .catch(err => { setError(err.message); setLoading(false) })
  }, [])

  useEffect(() => { fetchThreads() }, [fetchThreads])

  // Expose refresh() to parent via ref
  useImperativeHandle(ref, () => ({ refresh: fetchThreads }), [fetchThreads])

  // Close new-menu on outside click
  useEffect(() => {
    const handler = (e) => {
      if (newMenuRef.current && !newMenuRef.current.contains(e.target)) {
        setNewMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  // ── Delete thread ──────────────────────────────────────────
  const handleDelete = useCallback(async (e, threadId) => {
    e.stopPropagation()
    setDeletingId(threadId)
    try {
      await deleteThread(threadId)
      setThreads(prev => prev.filter(t => t.thread_id !== threadId))
    } catch (err) {
      console.error('Delete failed:', err)
    } finally {
      setDeletingId(null)
    }
  }, [])

  // ── Click thread ──────────────────────────────────────────
  const handleThreadClick = useCallback((thread) => {
    onThreadClick(thread)
    if (window.innerWidth < 768) onClose?.()
  }, [onThreadClick, onClose])

  // ── Styles ────────────────────────────────────────────────
  const bg         = theme?.cardBg        || '#1a1f2e'
  const border     = theme?.border        || 'rgba(255,255,255,0.07)'
  const textPrimary  = theme?.textPrimary  || '#f1f5f9'
  const textSecondary = theme?.textSecondary || 'rgba(255,255,255,0.45)'
  const accent     = theme?.accent        || '#ef4444'

  const sidebarStyle = {
    position:       'fixed',
    top:            0,
    left:           0,
    height:         '100vh',
    width:          '280px',
    background:     bg,
    borderRight:    `1px solid ${border}`,
    display:        'flex',
    flexDirection:  'column',
    zIndex:         200,
    transform:      isOpen ? 'translateX(0)' : 'translateX(-100%)',
    transition:     'transform 0.28s cubic-bezier(0.4,0,0.2,1)',
    boxShadow:      isOpen ? '4px 0 24px rgba(0,0,0,0.4)' : 'none',
    overflowY:      'hidden',
  }

  const groups = groupByDate(threads)

  return (
    <>
      {/* Backdrop on mobile */}
      {isOpen && (
        <div
          onClick={onClose}
          style={{
            position: 'fixed', inset: 0, zIndex: 199,
            background: 'rgba(0,0,0,0.5)',
            backdropFilter: 'blur(2px)',
            display: window.innerWidth < 768 ? 'block' : 'none',
          }}
        />
      )}

      <aside style={sidebarStyle}>
        {/* ── Header ──────────────────────────────────── */}
        <div style={{
          padding: '16px 16px 12px',
          borderBottom: `1px solid ${border}`,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          flexShrink: 0,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '18px' }}>💬</span>
            <span style={{ fontWeight: 700, fontSize: '15px', color: textPrimary }}>
              Conversations
            </span>
          </div>
          {/* Close button */}
          <button
            onClick={onClose}
            title="Close sidebar"
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: textSecondary, fontSize: '20px', lineHeight: 1,
              padding: '2px 4px', borderRadius: '4px',
              transition: 'color 0.15s',
            }}
            onMouseEnter={e => { e.currentTarget.style.color = textPrimary }}
            onMouseLeave={e => { e.currentTarget.style.color = textSecondary }}
          >
            ×
          </button>
        </div>

        {/* ── New Conversation Button ───────────────── */}
        <div style={{ padding: '12px 12px 8px', flexShrink: 0 }} ref={newMenuRef}>
          <button
            id="sidebar-new-conv-btn"
            onClick={() => setNewMenuOpen(o => !o)}
            style={{
              width: '100%', display: 'flex', alignItems: 'center',
              gap: '8px', padding: '9px 14px', borderRadius: '10px',
              border: `1px solid ${border}`,
              background: newMenuOpen ? 'rgba(239,68,68,0.12)' : 'rgba(255,255,255,0.04)',
              color: textPrimary, cursor: 'pointer', fontSize: '13.5px', fontWeight: 600,
              transition: 'all 0.15s',
            }}
            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(239,68,68,0.1)' }}
            onMouseLeave={e => { e.currentTarget.style.background = newMenuOpen ? 'rgba(239,68,68,0.12)' : 'rgba(255,255,255,0.04)' }}
          >
            <PlusIcon />
            New Conversation
            <span style={{ marginLeft: 'auto', fontSize: '11px', opacity: 0.5 }}>
              {newMenuOpen ? '▲' : '▼'}
            </span>
          </button>

          {/* Dropdown */}
          {newMenuOpen && (
            <div style={{
              marginTop: '6px', borderRadius: '10px',
              border: `1px solid ${border}`,
              background: 'rgba(0,0,0,0.4)',
              backdropFilter: 'blur(12px)',
              overflow: 'hidden',
            }}>
              <button
                id="sidebar-new-chat-btn"
                onClick={() => { setNewMenuOpen(false); onNewChat?.() }}
                style={{
                  width: '100%', padding: '10px 14px', display: 'flex',
                  alignItems: 'center', gap: '10px',
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: textPrimary, fontSize: '13px', textAlign: 'left',
                  transition: 'background 0.12s',
                }}
                onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)' }}
                onMouseLeave={e => { e.currentTarget.style.background = 'none' }}
              >
                <ChatIcon /> Chat Mode
                <span style={{ marginLeft: 'auto', fontSize: '11px', color: textSecondary }}>
                  PDF, YT, Audio, General
                </span>
              </button>
              <div style={{ height: '1px', background: border, margin: '0 12px' }} />
              <button
                id="sidebar-new-analyst-btn"
                onClick={() => { setNewMenuOpen(false); onNewAnalyst?.() }}
                style={{
                  width: '100%', padding: '10px 14px', display: 'flex',
                  alignItems: 'center', gap: '10px',
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: textPrimary, fontSize: '13px', textAlign: 'left',
                  transition: 'background 0.12s',
                }}
                onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)' }}
                onMouseLeave={e => { e.currentTarget.style.background = 'none' }}
              >
                <AnalystIcon /> Analyst Mode
                <span style={{ marginLeft: 'auto', fontSize: '11px', color: textSecondary }}>
                  CSV, Excel
                </span>
              </button>
            </div>
          )}
        </div>

        {/* ── Thread List ──────────────────────────────── */}
        <div style={{
          flex: 1, overflowY: 'auto', padding: '0 8px 16px',
          scrollbarWidth: 'thin',
          scrollbarColor: `${border} transparent`,
        }}>
          {loading && (
            <div style={{ padding: '24px', textAlign: 'center', color: textSecondary, fontSize: '13px' }}>
              <div style={{
                width: '20px', height: '20px', borderRadius: '50%',
                border: `2px solid ${border}`, borderTopColor: accent,
                animation: 'spin 0.7s linear infinite', margin: '0 auto 10px',
              }} />
              Loading conversations…
              <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
            </div>
          )}

          {!loading && error && (
            <div style={{
              margin: '12px 8px', padding: '12px', borderRadius: '8px',
              background: 'rgba(239,68,68,0.1)', border: `1px solid rgba(239,68,68,0.25)`,
              color: '#fca5a5', fontSize: '12px', lineHeight: 1.5,
            }}>
              ⚠ {error}
              <br />
              <button
                onClick={fetchThreads}
                style={{
                  marginTop: '8px', padding: '4px 10px', borderRadius: '6px',
                  background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)',
                  color: '#fca5a5', fontSize: '11px', cursor: 'pointer',
                }}
              >
                Retry
              </button>
            </div>
          )}

          {!loading && !error && threads.length === 0 && (
            <div style={{
              padding: '32px 16px', textAlign: 'center',
              color: textSecondary, fontSize: '13px', lineHeight: 1.6,
            }}>
              <div style={{ fontSize: '28px', marginBottom: '8px' }}>🗨️</div>
              No conversations yet.
              <br />
              Start a new chat or analysis above.
            </div>
          )}

          {!loading && !error && Object.entries(groups).map(([label, items]) => {
            if (items.length === 0) return null
            return (
              <div key={label}>
                <div style={{
                  padding: '14px 8px 6px',
                  fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.08em',
                  textTransform: 'uppercase', color: textSecondary,
                }}>
                  {label}
                </div>
                {items.map(thread => (
                  <ThreadItem
                    key={thread.thread_id}
                    thread={thread}
                    isActive={thread.thread_id === activeThreadId}
                    isDeleting={deletingId === thread.thread_id}
                    onSelect={handleThreadClick}
                    onDelete={handleDelete}
                    textPrimary={textPrimary}
                    textSecondary={textSecondary}
                    border={border}
                    accent={accent}
                  />
                ))}
              </div>
            )
          })}
        </div>

        {/* ── Footer ──────────────────────────────────── */}
        <div style={{
          padding: '10px 16px 12px',
          borderTop: `1px solid ${border}`,
          fontSize: '11px', color: textSecondary,
          display: 'flex', alignItems: 'center', gap: '6px',
          flexShrink: 0,
        }}>
          <span style={{ opacity: 0.6 }}>📄 Chat</span>
          <span style={{ opacity: 0.3 }}>·</span>
          <span style={{ opacity: 0.6 }}>📊 Analyst</span>
          <span style={{ marginLeft: 'auto', opacity: 0.4 }}>GridLock AI</span>
        </div>
      </aside>
    </>
  )
})

export default ConversationSidebar

// ── Thread Item ───────────────────────────────────────────────
function ThreadItem({ thread, isActive, isDeleting, onSelect, onDelete,
  textPrimary, textSecondary, border, accent }) {
  const [hovered, setHovered] = useState(false)

  const modeIcon  = thread.mode === 'analyst' ? '📊' : '📄'
  const modeColor = thread.mode === 'analyst'
    ? 'rgba(99,179,237,0.15)'
    : 'rgba(239,68,68,0.10)'
  const modeBorder = thread.mode === 'analyst'
    ? 'rgba(99,179,237,0.3)'
    : 'rgba(239,68,68,0.3)'

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Thread: ${thread.title}`}
      onClick={() => onSelect(thread)}
      onKeyDown={e => e.key === 'Enter' && onSelect(thread)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: '8px',
        padding: '8px 10px', borderRadius: '9px', cursor: 'pointer',
        marginBottom: '2px',
        background: isActive
          ? 'rgba(239,68,68,0.13)'
          : hovered ? 'rgba(255,255,255,0.05)' : 'transparent',
        border: `1px solid ${isActive ? 'rgba(239,68,68,0.28)' : 'transparent'}`,
        transition: 'all 0.12s',
        opacity: isDeleting ? 0.4 : 1,
      }}
    >
      {/* Mode badge */}
      <div style={{
        flexShrink: 0, width: '26px', height: '26px',
        borderRadius: '6px', display: 'flex', alignItems: 'center',
        justifyContent: 'center', fontSize: '14px',
        background: modeColor, border: `1px solid ${modeBorder}`,
      }}>
        {modeIcon}
      </div>

      {/* Title + timestamp */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          fontSize: '13px', fontWeight: isActive ? 600 : 400,
          color: textPrimary,
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }}>
          {thread.title}
        </div>
        <div style={{ fontSize: '10.5px', color: textSecondary, marginTop: '1px' }}>
          {thread.mode === 'analyst' ? 'Analyst' : 'Chat'} · {relativeTime(thread.updated_at || thread.created_at)}
        </div>
      </div>

      {/* Delete button */}
      {(hovered || isActive) && !isDeleting && (
        <button
          id={`delete-thread-${thread.thread_id}`}
          onClick={(e) => onDelete(e, thread.thread_id)}
          title="Delete conversation"
          style={{
            flexShrink: 0, background: 'none', border: 'none', cursor: 'pointer',
            color: textSecondary, padding: '3px', borderRadius: '4px',
            display: 'flex', alignItems: 'center',
            transition: 'color 0.12s',
          }}
          onMouseEnter={e => { e.currentTarget.style.color = '#ef4444' }}
          onMouseLeave={e => { e.currentTarget.style.color = textSecondary }}
        >
          <TrashIcon />
        </button>
      )}

      {isDeleting && (
        <div style={{
          width: '12px', height: '12px', borderRadius: '50%',
          border: `1.5px solid ${border}`, borderTopColor: accent,
          animation: 'spin 0.6s linear infinite', flexShrink: 0,
        }} />
      )}
    </div>
  )
}
