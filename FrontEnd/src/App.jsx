import { useState, useCallback, useRef } from 'react'
import { ThemeProvider, useTheme } from './ThemeContext'
import AuthPage              from './pages/AuthPage'
import LandingPage           from './pages/LandingPage'
import Dashboard             from './pages/Dashboard'
import StationPage           from './pages/StationPage'
import ChatPage              from './pages/ChatPage'
import AnalystPage           from './pages/AnalystPage'
import ConversationSidebar   from './components/ConversationSidebar'
import { isAuthenticated, logout, getRole } from './services/auth'

// ── Sidebar Toggle Button ─────────────────────────────────────
function SidebarToggle({ onClick, theme }) {
  return (
    <button
      id="sidebar-toggle-btn"
      onClick={onClick}
      title="Open conversations"
      style={{
        position: 'fixed', top: '14px', left: '14px', zIndex: 300,
        width: '38px', height: '38px', borderRadius: '10px',
        background: theme?.cardBg || '#1a1f2e',
        border: `1px solid ${theme?.border || 'rgba(255,255,255,0.08)'}`,
        cursor: 'pointer', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: '5px',
        transition: 'all 0.15s', boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
      }}
      onMouseEnter={e => { e.currentTarget.style.background = 'rgba(239,68,68,0.12)' }}
      onMouseLeave={e => { e.currentTarget.style.background = theme?.cardBg || '#1a1f2e' }}
    >
      {[0, 1, 2].map(i => (
        <span key={i} style={{
          width: '16px', height: '2px', borderRadius: '1px',
          background: theme?.textSecondary || 'rgba(255,255,255,0.5)',
        }} />
      ))}
    </button>
  )
}

function AppInner() {
  const { theme } = useTheme()

  const [currentPage, setCurrentPage] = useState(() => {
    if (!isAuthenticated()) return 'auth'
    return getRole() === 'station' ? 'station' : 'landing'
  })

  // ── Conversation state ──────────────────────────────────────
  const [sidebarOpen,    setSidebarOpen]    = useState(false)
  const [activeThreadId, setActiveThreadId] = useState(null)
  const [activeMode,     setActiveMode]     = useState(null)  // 'chat' | 'analyst'
  const sidebarRef = useRef(null)

  // Refresh sidebar thread list after a new message is sent
  const handleNewThread = useCallback((threadId) => {
    setActiveThreadId(threadId)
    // Re-fetch handled inside ConversationSidebar via key prop or manual refresh
    sidebarRef.current?.refresh?.()
  }, [])

  // ── Auth / nav handlers ───────────────────────────────────
  const handleAuthenticated = () => {
    setCurrentPage(getRole() === 'station' ? 'station' : 'landing')
  }
  const handleNavigate = (page) => setCurrentPage(page)
  const handleLogout   = () => { logout(); setCurrentPage('auth') }

  // ── Thread click from sidebar ─────────────────────────────
  const handleThreadClick = useCallback((thread) => {
    setActiveThreadId(thread.thread_id)
    setActiveMode(thread.mode)
    setCurrentPage(thread.mode === 'analyst' ? 'analyst' : 'chat')
  }, [])

  // ── New conversation shortcuts ────────────────────────────
  const handleNewChat = useCallback(() => {
    setActiveThreadId(null)
    setActiveMode('chat')
    setCurrentPage('chat')
    setSidebarOpen(false)
  }, [])

  const handleNewAnalyst = useCallback(() => {
    setActiveThreadId(null)
    setActiveMode('analyst')
    setCurrentPage('analyst')
    setSidebarOpen(false)
  }, [])

  // ── Pages that show the sidebar toggle ───────────────────
  const showSidebar = isAuthenticated() &&
    !['auth', 'station'].includes(currentPage)

  // ── Render ────────────────────────────────────────────────
  if (currentPage === 'auth')    return <AuthPage    onAuthenticated={handleAuthenticated} />
  if (currentPage === 'station') return <StationPage onLogout={handleLogout} />

  return (
    <>
      {/* Sidebar toggle (hamburger) */}
      {showSidebar && (
        <SidebarToggle onClick={() => setSidebarOpen(o => !o)} theme={theme} />
      )}

      {/* Unified conversation sidebar */}
      {showSidebar && (
        <ConversationSidebar
          ref={sidebarRef}
          activeThreadId={activeThreadId}
          onThreadClick={handleThreadClick}
          onNewChat={handleNewChat}
          onNewAnalyst={handleNewAnalyst}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          theme={theme}
        />
      )}

      {/* Pages */}
      {currentPage === 'landing' && (
        <LandingPage onNavigate={handleNavigate} onLogout={handleLogout} />
      )}
      {currentPage === 'dashboard' && (
        <Dashboard onLogout={handleLogout} />
      )}
      {currentPage === 'chat' && (
        <div style={{ height: '100vh', overflow: 'hidden' }}>
          <ChatPage
            key={activeThreadId ?? 'new-chat'}
            threadId={activeThreadId}
            theme={theme}
            onNewThread={handleNewThread}
          />
        </div>
      )}
      {currentPage === 'analyst' && (
        <div style={{ height: '100vh', overflow: 'hidden' }}>
          <AnalystPage
            key={activeThreadId ?? 'new-analyst'}
            threadId={activeThreadId}
            theme={theme}
            onNewThread={handleNewThread}
          />
        </div>
      )}
    </>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <AppInner />
    </ThemeProvider>
  )
}