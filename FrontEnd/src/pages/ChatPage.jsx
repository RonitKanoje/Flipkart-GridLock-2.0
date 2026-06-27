/* ─────────────────────────────────────────────────────────────
   ChatPage — Chat Mode
   Supports: General · PDF · YouTube · Video · Audio
   Calls: POST /api/chat  |  GET /api/loadConv/{thread_id}
───────────────────────────────────────────────────────────── */
import { useState, useEffect, useRef, useCallback } from 'react'
import { sendChat, loadConversation } from '../services/api'

// ── Context type metadata ────────────────────────────────────
const CONTEXT_TYPES = [
  { id: 'general',  label: 'General',   icon: '💬', desc: 'Open-ended conversation' },
  { id: 'pdf',      label: 'PDF Q&A',   icon: '📄', desc: 'Ask questions about a PDF' },
  { id: 'youtube',  label: 'YouTube',   icon: '▶️', desc: 'Discuss a YouTube video' },
  { id: 'video',    label: 'Video',     icon: '🎥', desc: 'Analyse a video file' },
  { id: 'audio',    label: 'Audio',     icon: '🎙️', desc: 'Analyse an audio file' },
]

// ── Small utilities ──────────────────────────────────────────
function formatTime(isoStr) {
  if (!isoStr) return ''
  return new Date(isoStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function TypingDots() {
  return (
    <div style={{ display: 'flex', gap: '5px', alignItems: 'center', padding: '4px 0' }}>
      {[0, 1, 2].map(i => (
        <span key={i} style={{
          width: '7px', height: '7px', borderRadius: '50%',
          background: 'rgba(255,255,255,0.4)',
          animation: `chatBounce 1.2s ${i * 0.2}s ease-in-out infinite`,
        }} />
      ))}
      <style>{`
        @keyframes chatBounce {
          0%, 80%, 100% { transform: scale(0.7); opacity: 0.4; }
          40% { transform: scale(1); opacity: 1; }
        }
      `}</style>
    </div>
  )
}

// ── Message Bubble ───────────────────────────────────────────
function MessageBubble({ message, theme }) {
  const isUser = message.role === 'user'
  return (
    <div style={{
      display: 'flex', justifyContent: isUser ? 'flex-end' : 'flex-start',
      marginBottom: '14px', gap: '10px', alignItems: 'flex-end',
    }}>
      {!isUser && (
        <div style={{
          width: '30px', height: '30px', borderRadius: '50%', flexShrink: 0,
          background: 'linear-gradient(135deg, #ef4444, #f97316)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '14px',
        }}>🤖</div>
      )}
      <div style={{ maxWidth: '72%' }}>
        <div style={{
          padding: '12px 16px', borderRadius: isUser ? '18px 18px 6px 18px' : '18px 18px 18px 6px',
          background: isUser
            ? 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)'
            : (theme?.cardBg || '#1e2332'),
          border: isUser ? 'none' : `1px solid ${theme?.border || 'rgba(255,255,255,0.08)'}`,
          color: theme?.textPrimary || '#f1f5f9',
          fontSize: '14px', lineHeight: 1.6,
          whiteSpace: 'pre-wrap', wordBreak: 'break-word',
          boxShadow: isUser ? '0 4px 14px rgba(239,68,68,0.2)' : '0 2px 8px rgba(0,0,0,0.2)',
        }}>
          {message.content}
        </div>
        <div style={{
          fontSize: '10.5px', color: theme?.textSecondary || 'rgba(255,255,255,0.35)',
          marginTop: '4px', textAlign: isUser ? 'right' : 'left',
        }}>
          {formatTime(message.created_at)}
        </div>
      </div>
      {isUser && (
        <div style={{
          width: '30px', height: '30px', borderRadius: '50%', flexShrink: 0,
          background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px',
        }}>👤</div>
      )}
    </div>
  )
}

// ── Main ChatPage ────────────────────────────────────────────
export default function ChatPage({ threadId: propThreadId, theme, onNewThread }) {
  const [threadId,     setThreadId]     = useState(propThreadId || crypto.randomUUID())
  const [messages,     setMessages]     = useState([])
  const [input,        setInput]        = useState('')
  const [contextType,  setContextType]  = useState('general')
  const [contextData,  setContextData]  = useState('')
  const [showCtxPanel, setShowCtxPanel] = useState(false)
  const [sending,      setSending]      = useState(false)
  const [loading,      setLoading]      = useState(false)
  const [error,        setError]        = useState(null)
  const messagesEndRef = useRef(null)
  const textareaRef    = useRef(null)

  const bg            = theme?.pageBg        || '#0f1117'
  const cardBg        = theme?.cardBg        || '#1a1f2e'
  const border        = theme?.border        || 'rgba(255,255,255,0.07)'
  const textPrimary   = theme?.textPrimary   || '#f1f5f9'
  const textSecondary = theme?.textSecondary || 'rgba(255,255,255,0.45)'

  // ── Load existing conversation ──────────────────────────────
  useEffect(() => {
    if (!propThreadId) return
    setLoading(true)
    setError(null)
    loadConversation(propThreadId)
      .then(data => {
        setThreadId(data.thread_id)
        setMessages(data.messages || [])
        setLoading(false)
      })
      .catch(err => {
        setError(err.message)
        setLoading(false)
      })
  }, [propThreadId])

  // ── Reset when starting fresh ────────────────────────────────
  useEffect(() => {
    if (!propThreadId) {
      const newId = crypto.randomUUID()
      setThreadId(newId)
      setMessages([])
      setInput('')
      setContextData('')
      setContextType('general')
      setShowCtxPanel(false)
    }
  }, [propThreadId])

  // ── Auto-scroll ───────────────────────────────────────────
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, sending])

  // ── Auto-resize textarea ──────────────────────────────────
  useEffect(() => {
    const ta = textareaRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = Math.min(ta.scrollHeight, 140) + 'px'
  }, [input])

  // ── Send message ──────────────────────────────────────────
  const handleSend = useCallback(async () => {
    const msg = input.trim()
    if (!msg || sending) return
    setInput('')
    setSending(true)
    setError(null)

    const optimistic = { role: 'user', content: msg, created_at: new Date().toISOString() }
    setMessages(prev => [...prev, optimistic])

    try {
      const res = await sendChat(
        threadId, msg, contextType,
        contextData.trim() || null,
      )
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: res.content,
        created_at: new Date().toISOString(),
      }])
      // Notify parent so sidebar can refresh
      onNewThread?.(threadId)
    } catch (err) {
      setError(err.message)
      // Remove optimistic message
      setMessages(prev => prev.slice(0, -1))
    } finally {
      setSending(false)
    }
  }, [input, sending, threadId, contextType, contextData, onNewThread])

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const currentCtx = CONTEXT_TYPES.find(c => c.id === contextType) || CONTEXT_TYPES[0]

  // ── Render ────────────────────────────────────────────────
  if (loading) return (
    <div style={{
      height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
      flexDirection: 'column', gap: '14px', color: textSecondary,
    }}>
      <div style={{
        width: '28px', height: '28px', borderRadius: '50%',
        border: `2px solid ${border}`, borderTopColor: '#ef4444',
        animation: 'spin 0.7s linear infinite',
      }} />
      <span style={{ fontSize: '14px' }}>Loading conversation…</span>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </div>
  )

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', height: '100%',
      background: bg, overflow: 'hidden',
    }}>
      {/* ── Header ──────────────────────────────── */}
      <div style={{
        padding: '14px 20px', borderBottom: `1px solid ${border}`,
        display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0,
        background: cardBg,
      }}>
        <div style={{
          width: '34px', height: '34px', borderRadius: '10px', flexShrink: 0,
          background: 'linear-gradient(135deg, #ef4444, #f97316)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px',
        }}>
          {currentCtx.icon}
        </div>
        <div>
          <div style={{ fontWeight: 700, fontSize: '15px', color: textPrimary }}>
            Chat Mode — {currentCtx.label}
          </div>
          <div style={{ fontSize: '11.5px', color: textSecondary }}>
            {currentCtx.desc}
          </div>
        </div>
        {/* Context type pills */}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {CONTEXT_TYPES.map(ct => (
            <button
              key={ct.id}
              id={`chat-ctx-${ct.id}`}
              onClick={() => { setContextType(ct.id); setShowCtxPanel(ct.id !== 'general') }}
              title={ct.desc}
              style={{
                padding: '4px 10px', borderRadius: '20px', fontSize: '12px',
                cursor: 'pointer', fontWeight: contextType === ct.id ? 700 : 400,
                border: contextType === ct.id ? '1px solid rgba(239,68,68,0.5)' : `1px solid ${border}`,
                background: contextType === ct.id ? 'rgba(239,68,68,0.15)' : 'transparent',
                color: contextType === ct.id ? '#ef4444' : textSecondary,
                transition: 'all 0.15s',
              }}
            >
              {ct.icon} {ct.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Context Data Panel (for non-general) ── */}
      {showCtxPanel && contextType !== 'general' && (
        <div style={{
          padding: '12px 20px', borderBottom: `1px solid ${border}`,
          background: 'rgba(239,68,68,0.04)', flexShrink: 0,
        }}>
          <div style={{ fontSize: '12px', color: textSecondary, marginBottom: '6px' }}>
            Paste {currentCtx.label} content / transcript below:
          </div>
          <textarea
            value={contextData}
            onChange={e => setContextData(e.target.value)}
            placeholder={`Paste your ${currentCtx.label} text or transcript here…`}
            rows={4}
            style={{
              width: '100%', borderRadius: '8px', padding: '10px 12px',
              background: cardBg, border: `1px solid ${border}`,
              color: textPrimary, fontSize: '13px', resize: 'vertical',
              outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box',
            }}
          />
          <button
            onClick={() => setShowCtxPanel(false)}
            style={{
              marginTop: '6px', fontSize: '12px', color: textSecondary,
              background: 'none', border: 'none', cursor: 'pointer',
              textDecoration: 'underline',
            }}
          >
            Hide panel
          </button>
        </div>
      )}

      {/* ── Messages Area ────────────────────────── */}
      <div style={{
        flex: 1, overflowY: 'auto', padding: '20px',
        scrollbarWidth: 'thin', scrollbarColor: `${border} transparent`,
      }}>
        {messages.length === 0 && !sending && (
          <div style={{
            height: '100%', display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: '16px',
          }}>
            <div style={{ fontSize: '48px' }}>{currentCtx.icon}</div>
            <div style={{ textAlign: 'center', maxWidth: '380px' }}>
              <div style={{ fontWeight: 700, fontSize: '18px', color: textPrimary, marginBottom: '8px' }}>
                {currentCtx.label} Chat
              </div>
              <div style={{ fontSize: '14px', color: textSecondary, lineHeight: 1.6 }}>
                {currentCtx.desc}. Start typing below to begin your conversation.
              </div>
            </div>
            {contextType !== 'general' && (
              <button
                onClick={() => setShowCtxPanel(true)}
                style={{
                  padding: '8px 18px', borderRadius: '20px',
                  border: `1px solid rgba(239,68,68,0.4)`,
                  background: 'rgba(239,68,68,0.1)',
                  color: '#ef4444', fontSize: '13px', cursor: 'pointer',
                }}
              >
                {currentCtx.icon} Paste {currentCtx.label} Content
              </button>
            )}
          </div>
        )}

        {messages.map((msg, i) => (
          <MessageBubble key={i} message={msg} theme={theme} />
        ))}

        {sending && (
          <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-end', marginBottom: '14px' }}>
            <div style={{
              width: '30px', height: '30px', borderRadius: '50%', flexShrink: 0,
              background: 'linear-gradient(135deg, #ef4444, #f97316)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px',
            }}>🤖</div>
            <div style={{
              padding: '12px 16px', borderRadius: '18px 18px 18px 6px',
              background: cardBg, border: `1px solid ${border}`,
            }}>
              <TypingDots />
            </div>
          </div>
        )}

        {error && (
          <div style={{
            padding: '10px 14px', borderRadius: '8px', margin: '8px 0',
            background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)',
            color: '#fca5a5', fontSize: '13px',
          }}>
            ⚠ {error}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* ── Input Bar ────────────────────────────── */}
      <div style={{
        padding: '14px 16px', borderTop: `1px solid ${border}`,
        background: cardBg, flexShrink: 0,
      }}>
        <div style={{
          display: 'flex', gap: '10px', alignItems: 'flex-end',
          background: bg, borderRadius: '14px', padding: '10px 14px',
          border: `1px solid ${border}`,
          boxShadow: '0 0 0 0 transparent',
          transition: 'border-color 0.15s',
        }}>
          <textarea
            ref={textareaRef}
            id="chat-input"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a message… (Enter to send, Shift+Enter for new line)"
            rows={1}
            style={{
              flex: 1, background: 'none', border: 'none', outline: 'none',
              color: textPrimary, fontSize: '14px', resize: 'none', lineHeight: 1.5,
              fontFamily: 'inherit', maxHeight: '140px', overflowY: 'auto',
            }}
          />
          <button
            id="chat-send-btn"
            onClick={handleSend}
            disabled={!input.trim() || sending}
            style={{
              padding: '8px 16px', borderRadius: '10px', border: 'none',
              cursor: input.trim() && !sending ? 'pointer' : 'not-allowed',
              background: input.trim() && !sending
                ? 'linear-gradient(135deg, #ef4444, #dc2626)'
                : 'rgba(255,255,255,0.06)',
              color: input.trim() && !sending ? '#fff' : textSecondary,
              fontWeight: 600, fontSize: '13px',
              transition: 'all 0.15s', flexShrink: 0,
              boxShadow: input.trim() && !sending ? '0 4px 12px rgba(239,68,68,0.3)' : 'none',
            }}
          >
            {sending ? '…' : 'Send ↑'}
          </button>
        </div>
        <div style={{ fontSize: '11px', color: textSecondary, marginTop: '8px', textAlign: 'center' }}>
          AI responses are generated by Groq · Llama 3.3 70B
        </div>
      </div>
    </div>
  )
}
