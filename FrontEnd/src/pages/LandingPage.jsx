import { useTheme } from '../ThemeContext'
import { getUsername } from '../services/auth'

export default function LandingPage({ onNavigate, onLogout }) {
  const { theme } = useTheme()
  const username  = getUsername()

  return (
    <div style={{
      minHeight: '100vh',
      backgroundImage: `linear-gradient(rgba(0,0,0,0.45), rgba(0,0,0,0.45)), url(/src/assets/hero.jpg)`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'column',
      color: '#ffffff',
      textAlign: 'center',
      padding: '20px',
      overflow: 'hidden',
    }}>
      {/* Top-right user bar */}
      <div style={{
        position: 'fixed',
        top: '16px',
        right: '20px',
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        zIndex: 100,
        background: 'rgba(255,255,255,0.08)',
        backdropFilter: 'blur(12px)',
        border: '1px solid rgba(255,255,255,0.15)',
        borderRadius: '40px',
        padding: '8px 16px',
      }}>
        <span style={{ fontSize: '20px' }}>👮</span>
        <span style={{ fontSize: '13px', fontWeight: 600, color: 'rgba(255,255,255,0.9)' }}>
          {username || 'User'}
        </span>
        <button
          id="landing-logout-btn"
          onClick={onLogout}
          style={{
            background: 'linear-gradient(135deg,#ef4444,#dc2626)',
            border: 'none',
            borderRadius: '20px',
            color: '#fff',
            fontSize: '12px',
            fontWeight: 700,
            padding: '5px 14px',
            cursor: 'pointer',
            letterSpacing: '0.03em',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={e => e.target.style.opacity = '0.85'}
          onMouseLeave={e => e.target.style.opacity = '1'}
        >
          Logout
        </button>
      </div>

      {/* Content Container */}
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '24px',
        maxWidth: '700px',
        animation: 'fadeInUp 0.8s ease-out',
      }}>
        {/* Logo / Brand */}
        <div style={{
          width: '64px',
          height: '64px',
          borderRadius: '50%',
          background: 'linear-gradient(135deg,#ef4444,#dc2626)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 8px 24px rgba(239,68,68,0.4)',
          fontSize: '32px',
          fontWeight: 700,
          color: '#ffffff',
        }}>
          T
        </div>

        {/* Main Heading */}
        <h1 style={{
          fontSize: 'clamp(32px, 8vw, 56px)',
          fontWeight: 800,
          margin: 0,
          lineHeight: 1.2,
          letterSpacing: '-0.02em',
          textShadow: '0 4px 12px rgba(0,0,0,0.4)',
        }}>
          TrafficSort AI
        </h1>

        {/* Subheading */}
        <p style={{
          fontSize: 'clamp(14px, 2vw, 18px)',
          fontWeight: 400,
          margin: 0,
          color: 'rgba(255,255,255,0.85)',
          lineHeight: 1.6,
          letterSpacing: '0.01em',
          textShadow: '0 2px 8px rgba(0,0,0,0.3)',
        }}>
          AI-powered traffic flow optimization and congestion sorting
        </p>

        {/* Team Label */}
        <div style={{
          fontSize: '13px',
          fontWeight: 600,
          letterSpacing: '0.1em',
          color: 'rgba(255,255,255,0.7)',
          background: 'rgba(255,255,255,0.08)',
          padding: '4px 12px',
          borderRadius: '16px',
          border: '1px solid rgba(255,255,255,0.12)',
          marginTop: '-4px',
          textTransform: 'uppercase',
        }}>
          by team commit2win
        </div>

        {/* CTA Button */}
        <button
          onClick={() => onNavigate('dashboard')}
          style={{
            marginTop: '16px',
            padding: '14px 48px',
            fontSize: '16px',
            fontWeight: 600,
            letterSpacing: '0.02em',
            borderRadius: '10px',
            border: 'none',
            background: 'linear-gradient(135deg, #ef4444, #dc2626)',
            color: '#ffffff',
            cursor: 'pointer',
            boxShadow: '0 8px 24px rgba(239,68,68,0.4)',
            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            whiteSpace: 'nowrap',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'translateY(-3px)'
            e.currentTarget.style.boxShadow = '0 12px 32px rgba(239,68,68,0.5)'
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'translateY(0)'
            e.currentTarget.style.boxShadow = '0 8px 24px rgba(239,68,68,0.4)'
          }}
        >
           GET STARTED
        </button>
      </div>

      {/* Floating bottom accent */}
      <div style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: '120px',
        background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.3) 100%)',
        pointerEvents: 'none',
      }} />

      <style>{`
        @keyframes fadeInUp {
          from {
            opacity: 0;
            transform: translateY(30px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  )
}
