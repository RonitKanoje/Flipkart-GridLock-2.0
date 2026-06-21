import { useState } from 'react'
import { login, signup } from '../services/auth'

/* ─── tiny brand palette (matches existing red theme) ────── */
const RED   = '#ef4444'
const RED2  = '#dc2626'
// const DARK  = '#0a0a0f'
const CARD  = 'rgba(255,255,255,0.06)'
const BORDER= 'rgba(255,255,255,0.12)'
const MUTED = 'rgba(255,255,255,0.55)'

export default function AuthPage({ onAuthenticated }) {
  const [tab,       setTab]       = useState('signin')   // 'signin' | 'signup'
  const [username,  setUsername]  = useState('')
  const [password,  setPassword]  = useState('')
  const [confirm,   setConfirm]   = useState('')
  const [error,     setError]     = useState('')
  const [loading,   setLoading]   = useState(false)
  const [showPass,  setShowPass]  = useState(false)

  const switchTab = (t) => {
    setTab(t); setError('')
    setUsername(''); setPassword(''); setConfirm('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (tab === 'signup') {
      if (password !== confirm) { setError('Passwords do not match'); return }
      if (password.length < 6)  { setError('Password must be at least 6 characters'); return }
    }

    setLoading(true)
    try {
      if (tab === 'signin') {
        await login(username.trim().toLowerCase(), password)
      } else {
        await signup(username.trim().toLowerCase(), password)
      }
      onAuthenticated()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      minHeight: '100vh',
      backgroundImage: `linear-gradient(rgba(0,0,0,0.60), rgba(0,0,0,0.70)), url(/src/assets/hero.jpg)`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: "'Inter', 'Segoe UI', sans-serif",
      padding: '24px',
    }}>

      {/* Google Fonts */}
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />

      {/* Glassmorphism card */}
      <div style={{
        width: '100%',
        maxWidth: '440px',
        background: CARD,
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
        border: `1px solid ${BORDER}`,
        borderRadius: '24px',
        padding: '48px 40px',
        boxShadow: '0 32px 80px rgba(0,0,0,0.5)',
        animation: 'cardIn 0.5s cubic-bezier(0.34,1.56,0.64,1)',
      }}>

        {/* Logo */}
        <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:'12px', marginBottom:'32px' }}>
          <div style={{
            width:'56px', height:'56px', borderRadius:'16px',
            background:`linear-gradient(135deg,${RED},${RED2})`,
            display:'flex', alignItems:'center', justifyContent:'center',
            fontSize:'28px', fontWeight:800, color:'#fff',
            boxShadow:`0 8px 24px rgba(239,68,68,0.4)`,
          }}>G</div>
          <div style={{ textAlign:'center' }}>
            <h1 style={{ margin:0, fontSize:'22px', fontWeight:800, color:'#fff', letterSpacing:'-0.02em' }}>
              GridLock Analytics
            </h1>
            <p style={{ margin:'4px 0 0', fontSize:'13px', color:MUTED }}>
              Bengaluru Traffic Intelligence Platform
            </p>
          </div>
        </div>

        {/* Tab switcher */}
        <div style={{
          display:'flex', background:'rgba(255,255,255,0.07)',
          borderRadius:'12px', padding:'4px', marginBottom:'28px',
          border:`1px solid ${BORDER}`,
        }}>
          {['signin','signup'].map(t => (
            <button key={t} id={`auth-tab-${t}`} onClick={() => switchTab(t)} style={{
              flex:1, padding:'10px', border:'none', borderRadius:'9px', cursor:'pointer',
              fontSize:'14px', fontWeight:600, transition:'all 0.25s ease',
              background: tab === t ? `linear-gradient(135deg,${RED},${RED2})` : 'transparent',
              color:       tab === t ? '#fff' : MUTED,
              boxShadow:   tab === t ? `0 4px 12px rgba(239,68,68,0.35)` : 'none',
            }}>
              {t === 'signin' ? 'Sign In' : 'Sign Up'}
            </button>
          ))}
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ display:'flex', flexDirection:'column', gap:'16px' }}>

          {/* Username */}
          <div>
            <label style={{ display:'block', fontSize:'12px', fontWeight:600, color:MUTED, marginBottom:'6px', letterSpacing:'0.05em', textTransform:'uppercase' }}>
              Username
            </label>
            <input
              id="auth-username"
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder={tab === 'signin' ? 'e.g. admin or station name' : 'Choose a username'}
              required
              autoComplete="username"
              style={inputStyle}
              onFocus={e  => e.target.style.borderColor = RED}
              onBlur={e   => e.target.style.borderColor = BORDER}
            />
          </div>

          {/* Password */}
          <div>
            <label style={{ display:'block', fontSize:'12px', fontWeight:600, color:MUTED, marginBottom:'6px', letterSpacing:'0.05em', textTransform:'uppercase' }}>
              Password
            </label>
            <div style={{ position:'relative' }}>
              <input
                id="auth-password"
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
                style={{ ...inputStyle, paddingRight:'48px' }}
                onFocus={e => e.target.style.borderColor = RED}
                onBlur={e  => e.target.style.borderColor = BORDER}
              />
              <button type="button" onClick={() => setShowPass(v => !v)}
                style={{ position:'absolute', right:'14px', top:'50%', transform:'translateY(-50%)',
                  background:'none', border:'none', cursor:'pointer', color:MUTED, fontSize:'18px', padding:0 }}>
                {showPass ? '🙈' : '👁️'}
              </button>
            </div>
          </div>

          {/* Confirm Password (sign up only) */}
          {tab === 'signup' && (
            <div>
              <label style={{ display:'block', fontSize:'12px', fontWeight:600, color:MUTED, marginBottom:'6px', letterSpacing:'0.05em', textTransform:'uppercase' }}>
                Confirm Password
              </label>
              <input
                id="auth-confirm-password"
                type={showPass ? 'text' : 'password'}
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                placeholder="••••••••"
                required
                autoComplete="new-password"
                style={inputStyle}
                onFocus={e => e.target.style.borderColor = RED}
                onBlur={e  => e.target.style.borderColor = BORDER}
              />
            </div>
          )}

          {/* Error message */}
          {error && (
            <div style={{
              background:'rgba(239,68,68,0.15)', border:'1px solid rgba(239,68,68,0.35)',
              borderRadius:'10px', padding:'10px 14px',
              fontSize:'13px', color:'#fca5a5', fontWeight:500,
            }}>
              ⚠️ {error}
            </div>
          )}

          {/* Submit */}
          <button
            id="auth-submit"
            type="submit"
            disabled={loading}
            style={{
              marginTop:'4px',
              padding:'14px',
              border:'none',
              borderRadius:'12px',
              fontSize:'15px',
              fontWeight:700,
              cursor: loading ? 'not-allowed' : 'pointer',
              background: loading ? 'rgba(255,255,255,0.1)' : `linear-gradient(135deg,${RED},${RED2})`,
              color:'#fff',
              boxShadow: loading ? 'none' : `0 8px 24px rgba(239,68,68,0.4)`,
              transition:'all 0.25s ease',
              letterSpacing:'0.02em',
            }}
            onMouseEnter={e => { if (!loading) { e.target.style.transform='translateY(-2px)'; e.target.style.boxShadow=`0 12px 32px rgba(239,68,68,0.5)` } }}
            onMouseLeave={e => { e.target.style.transform='translateY(0)';  e.target.style.boxShadow=loading?'none':`0 8px 24px rgba(239,68,68,0.4)` }}
          >
            {loading
              ? (tab === 'signin' ? 'Signing in…' : 'Creating account…')
              : (tab === 'signin' ? 'Sign In →' : 'Create Account →')}
          </button>
        </form>

        {/* Switch hint */}
        <p style={{ textAlign:'center', marginTop:'24px', fontSize:'13px', color:MUTED }}>
          {tab === 'signin' ? "Don't have an account? " : 'Already have an account? '}
          <button onClick={() => switchTab(tab === 'signin' ? 'signup' : 'signin')}
            style={{ background:'none', border:'none', color:RED, cursor:'pointer', fontWeight:700, fontSize:'13px', padding:0 }}>
            {tab === 'signin' ? 'Sign Up' : 'Sign In'}
          </button>
        </p>

        {/* Hint for pre-seeded accounts */}
        {tab === 'signin' && (
          <p style={{ textAlign:'center', marginTop:'12px', fontSize:'11px', color:'rgba(255,255,255,0.3)' }}>
            💡 Default password for all accounts: <code style={{ color:'rgba(255,255,255,0.5)' }}>123456</code>
          </p>
        )}
      </div>

      <style>{`
        @keyframes cardIn {
          from { opacity:0; transform:translateY(24px) scale(0.97); }
          to   { opacity:1; transform:translateY(0)   scale(1);    }
        }
        input::placeholder { color: rgba(255,255,255,0.25); }
      `}</style>
    </div>
  )
}

const inputStyle = {
  width: '100%',
  padding: '12px 16px',
  background: 'rgba(255,255,255,0.07)',
  border: `1.5px solid ${BORDER}`,
  borderRadius: '10px',
  color: '#fff',
  fontSize: '14px',
  fontFamily: 'inherit',
  outline: 'none',
  boxSizing: 'border-box',
  transition: 'border-color 0.2s ease',
}
