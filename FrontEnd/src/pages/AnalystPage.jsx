/* ─────────────────────────────────────────────────────────────
   AnalystPage — Analyst Mode
   Supports: CSV · Excel dataset analysis
   Calls: POST /api/analyst_chat  |  GET /api/load_analyst_conv/{thread_id}
───────────────────────────────────────────────────────────── */
import { useState, useEffect, useRef, useCallback } from 'react'
import { sendAnalystChat, loadAnalystConversation } from '../services/api'

// ── Helpers ──────────────────────────────────────────────────
function formatTime(isoStr) {
  if (!isoStr) return ''
  return new Date(isoStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function parseCSVPreview(text, maxRows = 20) {
  const lines = text.trim().split('\n').slice(0, maxRows + 1)
  return lines.join('\n')
}

function TypingDots() {
  return (
    <div style={{ display: 'flex', gap: '5px', alignItems: 'center', padding: '4px 0' }}>
      {[0, 1, 2].map(i => (
        <span key={i} style={{
          width: '7px', height: '7px', borderRadius: '50%',
          background: 'rgba(99,179,237,0.6)',
          animation: `analystBounce 1.2s ${i * 0.2}s ease-in-out infinite`,
        }} />
      ))}
      <style>{`
        @keyframes analystBounce {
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
  const cardBg = theme?.cardBg || '#1a1f2e'
  const border  = theme?.border || 'rgba(255,255,255,0.08)'
  const textPrimary = theme?.textPrimary || '#f1f5f9'
  const textSecondary = theme?.textSecondary || 'rgba(255,255,255,0.35)'

  return (
    <div style={{
      display: 'flex', justifyContent: isUser ? 'flex-end' : 'flex-start',
      marginBottom: '14px', gap: '10px', alignItems: 'flex-end',
    }}>
      {!isUser && (
        <div style={{
          width: '30px', height: '30px', borderRadius: '50%', flexShrink: 0,
          background: 'linear-gradient(135deg, #3b82f6, #06b6d4)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px',
        }}>📊</div>
      )}
      <div style={{ maxWidth: '75%' }}>
        <div style={{
          padding: '12px 16px', borderRadius: isUser ? '18px 18px 6px 18px' : '18px 18px 18px 6px',
          background: isUser
            ? 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)'
            : cardBg,
          border: isUser ? 'none' : `1px solid ${border}`,
          color: textPrimary,
          fontSize: '14px', lineHeight: 1.6,
          whiteSpace: 'pre-wrap', wordBreak: 'break-word',
          boxShadow: isUser ? '0 4px 14px rgba(59,130,246,0.2)' : '0 2px 8px rgba(0,0,0,0.2)',
          fontFamily: message.role === 'assistant' ? 'monospace' : 'inherit',
        }}>
          {message.content}
        </div>
        <div style={{
          fontSize: '10.5px', color: textSecondary, marginTop: '4px',
          textAlign: isUser ? 'right' : 'left',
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

// ── Dataset Uploader ─────────────────────────────────────────
function DatasetPanel({ onDatasetLoaded, theme, datasetName, hasDataset }) {
  const [dragging, setDragging] = useState(false)
  const fileRef = useRef(null)
  const border = theme?.border || 'rgba(255,255,255,0.07)'
  const textSecondary = theme?.textSecondary || 'rgba(255,255,255,0.45)'
  const textPrimary = theme?.textPrimary || '#f1f5f9'

  const handleFile = async (file) => {
    if (!file) return
    const ext = file.name.split('.').pop().toLowerCase()
    const type = ext === 'csv' ? 'csv' : 'excel'
    const text = await file.text()
    const preview = parseCSVPreview(text, 50)
    onDatasetLoaded({ name: file.name, type, preview })
  }

  const handleDrop = (e) => {
    e.preventDefault(); setDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }

  if (hasDataset) return (
    <div style={{
      padding: '10px 20px', borderBottom: `1px solid ${border}`,
      background: 'rgba(59,130,246,0.06)',
      display: 'flex', alignItems: 'center', gap: '10px',
    }}>
      <span style={{ fontSize: '18px' }}>📂</span>
      <span style={{ fontSize: '13px', color: textPrimary, fontWeight: 600 }}>
        {datasetName}
      </span>
      <span style={{ fontSize: '11px', color: textSecondary }}>loaded</span>
      <button
        onClick={() => onDatasetLoaded(null)}
        style={{
          marginLeft: 'auto', fontSize: '12px', color: textSecondary,
          background: 'none', border: 'none', cursor: 'pointer',
          textDecoration: 'underline',
        }}
      >
        Change dataset
      </button>
    </div>
  )

  return (
    <div style={{ padding: '16px 20px', borderBottom: `1px solid ${border}`, flexShrink: 0 }}>
      <div
        onDragOver={e => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileRef.current?.click()}
        style={{
          border: `2px dashed ${dragging ? '#3b82f6' : border}`,
          borderRadius: '12px', padding: '20px',
          textAlign: 'center', cursor: 'pointer',
          background: dragging ? 'rgba(59,130,246,0.07)' : 'rgba(255,255,255,0.02)',
          transition: 'all 0.2s',
        }}
      >
        <div style={{ fontSize: '28px', marginBottom: '8px' }}>📂</div>
        <div style={{ fontSize: '14px', color: textPrimary, fontWeight: 600, marginBottom: '4px' }}>
          Drop your dataset here
        </div>
        <div style={{ fontSize: '12px', color: textSecondary }}>
          CSV or Excel files · Click to browse
        </div>
        <input
          ref={fileRef} type="file" accept=".csv,.xlsx,.xls"
          style={{ display: 'none' }}
          onChange={e => handleFile(e.target.files[0])}
        />
      </div>
      <div style={{ fontSize: '11.5px', color: textSecondary, marginTop: '8px', textAlign: 'center' }}>
        Or ask a question directly — dataset is optional for general data questions.
      </div>
    </div>
  )
}

// ── Suggested Questions ──────────────────────────────────────
const SUGGESTIONS = [
  'What are the key statistics of this dataset?',
  'Which columns have missing values?',
  'Show me the top 5 rows by the highest value.',
  'Are there any outliers in the numeric columns?',
  'Summarise the distribution of each column.',
  'What correlations exist between the columns?',
]

// ── Main AnalystPage ─────────────────────────────────────────
export default function AnalystPage({ threadId: propThreadId, theme, onNewThread }) {
  const [threadId,   setThreadId]   = useState(propThreadId || crypto.randomUUID())
  const [messages,   setMessages]   = useState([])
  const [input,      setInput]      = useState('')
  const [dataset,    setDataset]    = useState(null)   // { name, type, preview }
  const [sending,    setSending]    = useState(false)
  const [loading,    setLoading]    = useState(false)
  const [error,      setError]      = useState(null)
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
    setLoading(true); setError(null)
    loadAnalystConversation(propThreadId)
      .then(data => {
        setThreadId(data.thread_id)
        setMessages(data.messages || [])
        setLoading(false)
      })
      .catch(err => { setError(err.message); setLoading(false) })
  }, [propThreadId])

  // ── Reset when starting fresh ────────────────────────────────
  useEffect(() => {
    if (!propThreadId) {
      setThreadId(crypto.randomUUID())
      setMessages([]); setInput(''); setDataset(null)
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
    ta.style.height = Math.min(ta.scrollHeight, 120) + 'px'
  }, [input])

  // ── Send message ──────────────────────────────────────────
  const handleSend = useCallback(async (msg = input.trim()) => {
    if (!msg || sending) return
    setInput('')
    setSending(true)
    setError(null)

    const optimistic = { role: 'user', content: msg, created_at: new Date().toISOString() }
    setMessages(prev => [...prev, optimistic])

    // Only send dataset preview on the first message of the thread
    const isFirstMessage = messages.length === 0
    const preview = isFirstMessage && dataset ? dataset.preview : null

    try {
      const res = await sendAnalystChat(
        threadId, msg,
        dataset?.type || 'csv',
        preview,
      )
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: res.content,
        created_at: new Date().toISOString(),
      }])
      onNewThread?.(threadId)
    } catch (err) {
      setError(err.message)
      setMessages(prev => prev.slice(0, -1))
    } finally {
      setSending(false)
    }
  }, [input, sending, threadId, dataset, messages.length, onNewThread])

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() }
  }

  // ── Render ────────────────────────────────────────────────
  if (loading) return (
    <div style={{
      height: '100%', display: 'flex', alignItems: 'center',
      justifyContent: 'center', flexDirection: 'column', gap: '14px', color: textSecondary,
    }}>
      <div style={{
        width: '28px', height: '28px', borderRadius: '50%',
        border: `2px solid ${border}`, borderTopColor: '#3b82f6',
        animation: 'spin 0.7s linear infinite',
      }} />
      <span style={{ fontSize: '14px' }}>Loading analysis…</span>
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
          background: 'linear-gradient(135deg, #3b82f6, #06b6d4)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px',
        }}>📊</div>
        <div>
          <div style={{ fontWeight: 700, fontSize: '15px', color: textPrimary }}>
            Analyst Mode
          </div>
          <div style={{ fontSize: '11.5px', color: textSecondary }}>
            CSV · Excel · Statistical Analysis · Dataset Insights
          </div>
        </div>
        {dataset && (
          <div style={{
            marginLeft: 'auto', padding: '4px 12px', borderRadius: '20px',
            background: 'rgba(59,130,246,0.12)', border: '1px solid rgba(59,130,246,0.3)',
            fontSize: '12px', color: '#93c5fd', display: 'flex', alignItems: 'center', gap: '6px',
          }}>
            <span>📂</span> {dataset.name}
          </div>
        )}
      </div>

      {/* ── Dataset Upload Panel ─────────────────── */}
      {messages.length === 0 && (
        <DatasetPanel
          onDatasetLoaded={setDataset}
          theme={theme}
          datasetName={dataset?.name}
          hasDataset={!!dataset}
        />
      )}

      {/* ── Messages Area ────────────────────────── */}
      <div style={{
        flex: 1, overflowY: 'auto', padding: '20px',
        scrollbarWidth: 'thin', scrollbarColor: `${border} transparent`,
      }}>
        {messages.length === 0 && !sending && (
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            justifyContent: 'center', gap: '20px', paddingTop: '20px',
          }}>
            <div style={{ textAlign: 'center', maxWidth: '400px' }}>
              <div style={{ fontSize: '36px', marginBottom: '12px' }}>🔍</div>
              <div style={{ fontWeight: 700, fontSize: '17px', color: textPrimary, marginBottom: '8px' }}>
                Data Analysis Assistant
              </div>
              <div style={{ fontSize: '13.5px', color: textSecondary, lineHeight: 1.6 }}>
                Upload a dataset above, or start with a question.
                The AI will analyse your data and provide precise statistical insights.
              </div>
            </div>

            {/* Suggested questions */}
            <div style={{ width: '100%', maxWidth: '560px' }}>
              <div style={{
                fontSize: '11px', fontWeight: 700, letterSpacing: '0.08em',
                textTransform: 'uppercase', color: textSecondary, marginBottom: '10px',
              }}>
                Suggested Questions
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {SUGGESTIONS.map((s, i) => (
                  <button
                    key={i}
                    onClick={() => handleSend(s)}
                    style={{
                      padding: '7px 13px', borderRadius: '20px', fontSize: '12.5px',
                      background: 'rgba(59,130,246,0.08)',
                      border: '1px solid rgba(59,130,246,0.2)',
                      color: '#93c5fd', cursor: 'pointer',
                      transition: 'all 0.15s',
                    }}
                    onMouseEnter={e => { e.currentTarget.style.background = 'rgba(59,130,246,0.16)' }}
                    onMouseLeave={e => { e.currentTarget.style.background = 'rgba(59,130,246,0.08)' }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {messages.map((msg, i) => (
          <MessageBubble key={i} message={msg} theme={theme} />
        ))}

        {sending && (
          <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-end', marginBottom: '14px' }}>
            <div style={{
              width: '30px', height: '30px', borderRadius: '50%', flexShrink: 0,
              background: 'linear-gradient(135deg, #3b82f6, #06b6d4)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px',
            }}>📊</div>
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
        }}>
          <textarea
            ref={textareaRef}
            id="analyst-input"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask a question about your data… (Enter to send)"
            rows={1}
            style={{
              flex: 1, background: 'none', border: 'none', outline: 'none',
              color: textPrimary, fontSize: '14px', resize: 'none',
              lineHeight: 1.5, fontFamily: 'inherit', maxHeight: '120px', overflowY: 'auto',
            }}
          />
          <button
            id="analyst-send-btn"
            onClick={() => handleSend()}
            disabled={!input.trim() || sending}
            style={{
              padding: '8px 16px', borderRadius: '10px', border: 'none',
              cursor: input.trim() && !sending ? 'pointer' : 'not-allowed',
              background: input.trim() && !sending
                ? 'linear-gradient(135deg, #3b82f6, #2563eb)'
                : 'rgba(255,255,255,0.06)',
              color: input.trim() && !sending ? '#fff' : textSecondary,
              fontWeight: 600, fontSize: '13px', transition: 'all 0.15s', flexShrink: 0,
              boxShadow: input.trim() && !sending ? '0 4px 12px rgba(59,130,246,0.3)' : 'none',
            }}
          >
            {sending ? '…' : 'Analyse ↑'}
          </button>
        </div>
        <div style={{ fontSize: '11px', color: textSecondary, marginTop: '8px', textAlign: 'center' }}>
          AI analysis powered by Groq · Llama 3.3 70B · low temperature for precision
        </div>
      </div>
    </div>
  )
}
