import { useState } from 'react'
import { useTheme } from '../ThemeContext'
import { getUsername } from '../services/auth'

function SunIcon() {
  return (
    <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="5" />
      <line x1="12" y1="1" x2="12" y2="3" />
      <line x1="12" y1="21" x2="12" y2="23" />
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
      <line x1="1" y1="12" x2="3" y2="12" />
      <line x1="21" y1="12" x2="23" y2="12" />
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
      <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
    </svg>
  )
}

function LogoutIcon() {
  return (
    <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  )
}

const TABS = [
  { id: 'overview',   label: '🗺 Overview'   },
  { id: 'simulator',  label: '🚔 Simulator'  },
  { id: 'alerts',     label: '🚨 Alerts'     },
  { id: 'visuals',    label: '📊 Visuals'    },
  { id: 'activity',   label: '📋 Activity'   },
  { id: 'cameras',    label: '📷 Cameras'    },
]

export default function Navbar({ activePage, onPageChange, onLogout }) {
  const { theme, toggle } = useTheme()
  const isDark = theme.mode === 'dark'
  const [menuOpen, setMenuOpen] = useState(false)
  const username = getUsername() || 'User'
  const avatarInitial = username.charAt(0).toUpperCase() || 'P'

  return (
    <nav style={{
      background: theme.navBg,
      borderBottom: `1px solid ${theme.navBorder}`,
      padding: '10px 24px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      position: 'sticky', top: 0, zIndex: 40,
      transition: 'background 0.3s ease, border-color 0.3s ease',
      boxShadow: isDark ? '0 1px 12px rgba(0,0,0,0.4)' : '0 1px 8px rgba(0,0,0,0.08)',
    }}>

      {/* ── Left: Brand ───────────────────────────────── */}
      <div style={{ position: 'relative', minWidth: '180px' }}>
        <button
          onClick={() => setMenuOpen(v => !v)}
          style={{
            display: 'flex', alignItems: 'center', gap: '10px',
            background: 'transparent', border: 'none', padding: 0, cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          <div style={{
            width: '32px', height: '32px', borderRadius: '50%', flexShrink: 0,
            background: 'linear-gradient(135deg,#ef4444,#dc2626)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 2px 8px rgba(239,68,68,0.35)',
          }}>
            <span style={{ color: '#fff', fontWeight: 700, fontSize: '14px' }}>{avatarInitial}</span>
          </div>
          <div>
            <span style={{ color: theme.navText, fontWeight: 700, fontSize: '15px', letterSpacing: '0.02em' }}>
              TrafficSort AI
            </span>
            <p style={{ color: theme.navSubText, fontSize: '10px', margin: '1px 0 0 0' }}>
              {username} • <span style={{ fontWeight: 600 }}>commit2win</span>
            </p>
          </div>
        </button>
        {menuOpen && (
          <div style={{
            position: 'absolute', top: 'calc(100% + 8px)', left: 0,
            background: isDark ? '#111827' : '#ffffff',
            border: `1px solid ${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)'}`,
            borderRadius: '10px', padding: '6px', minWidth: '140px',
            boxShadow: '0 10px 30px rgba(0,0,0,0.18)', zIndex: 50,
          }}>
            <button
              onClick={() => {
                setMenuOpen(false)
                onLogout?.()
              }}
              style={{
                width: '100%', border: 'none', background: 'transparent',
                color: isDark ? '#f9fafb' : '#111827', padding: '8px 10px',
                borderRadius: '8px', cursor: 'pointer', textAlign: 'left', fontSize: '13px', fontWeight: 600,
              }}
            >
              Logout
            </button>
          </div>
        )}
      </div>

      {/* ── Center: Tab pills ─────────────────────────── */}
      <div style={{
        display: 'flex', gap: '3px',
        background: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)',
        padding: '3px', borderRadius: '999px',
      }}>
        {TABS.map(({ id, label }) => {
          const isActive = activePage === id
          return (
            <button
              key={id}
              id={`nav-tab-${id}`}
              onClick={() => onPageChange(id)}
              style={{
                padding: '5px 16px', borderRadius: '999px',
                fontSize: '12px', fontWeight: 600,
                letterSpacing: '0.03em',
                border: 'none', cursor: 'pointer',
                transition: 'all 0.2s ease',
                background: isActive ? theme.navTabActive : 'transparent',
                color: isActive ? '#ffffff' : theme.navTabInactiveText,
                boxShadow: isActive ? `0 2px 8px ${theme.navTabActiveShadow}` : 'none',
                whiteSpace: 'nowrap',
              }}
            >
              {label}
            </button>
          )
        })}
      </div>

      {/* ── Right: Live badge + actions ─────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: '240px', justifyContent: 'flex-end' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{
            width: '8px', height: '8px', borderRadius: '50%',
            background: '#4ade80', flexShrink: 0,
            boxShadow: '0 0 6px rgba(74,222,128,0.6)',
            animation: 'pulse 2s infinite',
          }} />
          <span style={{ color: theme.navSubText, fontSize: '12px' }}>Live</span>
        </div>
        <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }`}</style>

        <button
          onClick={() => {
            setMenuOpen(false)
            onLogout?.()
          }}
          title="Logout"
          style={{
            display: 'flex', alignItems: 'center', gap: '6px',
            padding: '6px 12px', borderRadius: '999px',
            border: `1px solid ${isDark ? 'rgba(248,113,113,0.25)' : 'rgba(239,68,68,0.18)'}`,
            background: isDark ? 'rgba(239,68,68,0.14)' : 'rgba(239,68,68,0.08)',
            color: isDark ? '#fecaca' : '#dc2626',
            cursor: 'pointer', fontSize: '12px', fontWeight: 600,
            transition: 'all 0.2s ease', whiteSpace: 'nowrap',
          }}
          onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.05)' }}
          onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)' }}
        >
          <LogoutIcon />
          Logout
        </button>

        <button
          onClick={toggle}
          title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          style={{
            display: 'flex', alignItems: 'center', gap: '6px',
            padding: '6px 12px', borderRadius: '999px',
            border: `1px solid ${theme.toggleBorder}`,
            background: theme.toggleBg, color: theme.toggleText,
            cursor: 'pointer', fontSize: '12px', fontWeight: 600,
            transition: 'all 0.2s ease', whiteSpace: 'nowrap',
          }}
          onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.05)' }}
          onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)' }}
        >
          {isDark ? <SunIcon /> : <MoonIcon />}
          {isDark ? 'Light' : 'Dark'}
        </button>
      </div>
    </nav>
  )
}