import { useState } from 'react'
import { useTheme } from '../ThemeContext'


/* ── Styled Select ───────────────────────────────────────────── */
function Select({ id, label, value, onChange, options, theme }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <label
        htmlFor={id}
        style={{ color: theme.textLabel, fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em' }}
      >
        {label}
      </label>
      <div style={{ position: 'relative' }}>
        <select
          id={id}
          value={value}
          onChange={e => onChange(e.target.value)}
          style={{
            width: '100%', appearance: 'none',
            padding: '9px 36px 9px 12px',
            borderRadius: '10px',
            border: `1px solid ${theme.cardBorder}`,
            background: theme.mode === 'dark' ? 'rgba(255,255,255,0.05)' : '#ffffff',
            color: theme.textPrimary,
            fontSize: '13px', fontWeight: 500,
            cursor: 'pointer', outline: 'none',
            boxShadow: theme.cardShadowBase,
            transition: 'border-color 0.2s ease, background 0.3s ease',
          }}
          onFocus={e  => { e.target.style.borderColor = '#ef4444' }}
          onBlur={e   => { e.target.style.borderColor = theme.cardBorder }}
        >
          <option value="" style={{ background: theme.mode === 'dark' ? '#1f2937' : '#fff', color: theme.textPrimary }}>
            Select zone…
          </option>
          {options.map(opt => (
            <option
              key={opt}
              value={opt}
              style={{ background: theme.mode === 'dark' ? '#1f2937' : '#fff', color: theme.textPrimary }}
            >
              {opt}
            </option>
          ))}
        </select>
        <div style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: theme.textMuted }}>
          <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </div>
      </div>
    </div>
  )
}

/* ── Input field (date or time) ──────────────────────────────── */
function FieldInput({ id, label, type, value, onChange, theme }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1, minWidth: 0 }}>
      <label
        htmlFor={id}
        style={{ color: theme.textLabel, fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em' }}
      >
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        style={{
          width: '100%', boxSizing: 'border-box',
          padding: '9px 10px', borderRadius: '10px',
          border: `1px solid ${theme.cardBorder}`,
          background: theme.mode === 'dark' ? 'rgba(255,255,255,0.05)' : '#ffffff',
          color: theme.textPrimary,
          fontSize: '12px', fontWeight: 500,
          outline: 'none', cursor: 'pointer',
          boxShadow: theme.cardShadowBase,
          colorScheme: theme.mode === 'dark' ? 'dark' : 'light',
          transition: 'border-color 0.2s ease, background 0.3s ease',
        }}
        onFocus={e => { e.target.style.borderColor = '#ef4444' }}
        onBlur={e  => { e.target.style.borderColor = theme.cardBorder }}
      />
    </div>
  )
}

/* ── derive/split datetime string ───────────────────────────── */
function splitDatetime(datetimeStr) {
  if (!datetimeStr) return { date: '', time: '' }
  const parts = datetimeStr.split('T')
  return { date: parts[0] || '', time: (parts[1] || '').slice(0, 5) }
}

function joinDatetime(date, time) {
  if (!date || !time) return ''
  return `${date}T${time}`
}

/* ── Main export ─────────────────────────────────────────────── */
export default function MapFilterPanel({
  zones, selectedZone, selectedDatetime, onAnalyse, predLoading, isHeatmapMode = false,
}) {
  const { theme } = useTheme()
  const [zone, setZone] = useState(selectedZone || '')

  const initial = splitDatetime(selectedDatetime || '')
  const [date, setDate] = useState(initial.date)
  const [time, setTime] = useState(initial.time || '09:00')

  const datetime    = joinDatetime(date, time)
  const canAnalyse  = zone && date && time && !predLoading

  function handleAnalyse() {
    if (canAnalyse) onAnalyse(zone, datetime)
  }

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', gap: '0',
      height: '100%',
      background: theme.cardBg,
      border: `1px solid ${theme.cardBorder}`,
      borderRadius: '16px', overflow: 'hidden',
      boxShadow: theme.cardShadowBase,
      transition: 'background 0.3s ease',
    }}>

      {/* Panel header */}
      <div style={{
        padding: '16px 18px',
        borderBottom: `1px solid ${theme.sectionDivider}`,
        display: 'flex', alignItems: 'center', gap: '10px',
      }}>
        <div style={{
          width: '30px', height: '30px', borderRadius: '8px', flexShrink: 0,
          background: 'linear-gradient(135deg,#6366f1,#4f46e5)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 3px 8px rgba(99,102,241,0.35)',
        }}>
          <svg width="15" height="15" fill="none" stroke="white" strokeWidth="2" viewBox="0 0 24 24">
            <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
          </svg>
        </div>
        <div>
          <h3 style={{ color: theme.textPrimary, fontWeight: 700, fontSize: '13px', margin: 0 }}>Zone Analysis</h3>
          <p style={{ color: theme.textMuted, fontSize: '11px', margin: '1px 0 0 0' }}>Select zone + time to predict</p>
        </div>
      </div>

      {/* Inputs */}
      <div style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '16px', flex: 1, overflowY: 'auto' }}>
        <Select
          id="filter-zone"
          label="📍 Police Station Zone"
          value={zone}
          onChange={setZone}
          options={zones}
          theme={theme}
        />

        {/* Date + Time side-by-side */}
        <div>
          <p style={{
            color: theme.textLabel, fontSize: '11px', fontWeight: 600,
            textTransform: 'uppercase', letterSpacing: '0.08em',
            margin: '0 0 6px 0',
          }}>
            📅 Date &amp; Time <span style={{ color: theme.textMuted, fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>(IST)</span>
          </p>
          <div style={{ display: 'flex', gap: '8px' }}>
            <FieldInput
              id="filter-date"
              label="Date"
              type="date"
              value={date}
              onChange={setDate}
              theme={theme}
            />
            <FieldInput
              id="filter-time"
              label="Time"
              type="time"
              value={time}
              onChange={setTime}
              theme={theme}
            />
          </div>
        </div>

        {/* Analyse button */}
        <button
          id="btn-analyse"
          onClick={handleAnalyse}
          disabled={!canAnalyse}
          style={{
            width: '100%', padding: '11px',
            borderRadius: '10px', border: 'none',
            background: canAnalyse
              ? 'linear-gradient(135deg,#ef4444,#dc2626)'
              : (theme.mode === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)'),
            color: canAnalyse ? '#ffffff' : theme.textMuted,
            fontSize: '13px', fontWeight: 700,
            cursor: canAnalyse ? 'pointer' : 'not-allowed',
            boxShadow: canAnalyse ? '0 4px 14px rgba(239,68,68,0.35)' : 'none',
            transition: 'all 0.2s ease',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
          }}
          onMouseEnter={e => { if (canAnalyse) e.currentTarget.style.opacity = '0.9' }}
          onMouseLeave={e => { e.currentTarget.style.opacity = '1' }}
        >
          {predLoading ? (
            <>
              <div style={{
                width: '14px', height: '14px', borderRadius: '50%',
                border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff',
                animation: 'spin 0.7s linear infinite',
              }} />
              Analysing…
            </>
          ) : (
            <>🔍 Analyse Zone</>
          )}
        </button>
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>

        {/* Selected zone chip */}
        {selectedZone && !isHeatmapMode && (
          <div style={{
            padding: '10px 12px', borderRadius: '10px',
            background: theme.mode === 'dark' ? 'rgba(239,68,68,0.1)' : 'rgba(239,68,68,0.07)',
            border: '1px solid rgba(239,68,68,0.25)',
            display: 'flex', alignItems: 'center', gap: '8px',
          }}>
            <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#ef4444', flexShrink: 0 }} />
            <span style={{ color: theme.textSecondary, fontSize: '12px', fontWeight: 500 }}>
              Showing: <strong style={{ color: theme.textPrimary }}>{selectedZone}</strong>
            </span>
          </div>
        )}
      </div>

      {/* PCIS explainer */}
      <div style={{ padding: '14px 18px', borderTop: `1px solid ${theme.sectionDivider}` }}>
        <p style={{
          color: theme.textMuted, fontSize: '10px', fontWeight: 700,
          textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '10px',
        }}>
          About Congestion Score
        </p>

        {/* Full form banner */}
        <div style={{
          background: theme.mode === 'dark' ? 'rgba(99,102,241,0.12)' : 'rgba(99,102,241,0.07)',
          border: '1px solid rgba(99,102,241,0.25)',
          borderRadius: '8px', padding: '8px 10px', marginBottom: '10px',
        }}>
          <span style={{ color: '#818cf8', fontSize: '11px', fontWeight: 700 }}>
            Parking Congestion Impact Score
          </span>
        </div>

        {/* Scale bar */}
        <div style={{ marginBottom: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
            <span style={{ color: theme.textMuted, fontSize: '10px' }}>0</span>
            <span style={{ color: theme.textMuted, fontSize: '10px', fontWeight: 600 }}>Score range</span>
            <span style={{ color: theme.textMuted, fontSize: '10px' }}>100</span>
          </div>
          <div style={{ height: '6px', borderRadius: '3px', background: 'linear-gradient(90deg,#10b981,#eab308,#f97316,#ef4444)' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '3px' }}>
            <span style={{ color: '#10b981', fontSize: '9px', fontWeight: 600 }}>Low</span>
            <span style={{ color: '#ef4444', fontSize: '9px', fontWeight: 600 }}>Critical</span>
          </div>
        </div>

        {/* Key facts */}
        {[
          { icon: '📐', text: 'Combines violations, speed loss & road capacity' },
          { icon: '📊', text: 'Bounded 5–95 for realistic comparison' },
          { icon: '🚔', text: 'Drives officer & tow vehicle recommendations' },
        ].map(({ icon, text }) => (
          <div key={text} style={{ display: 'flex', gap: '7px', marginBottom: '7px', alignItems: 'flex-start' }}>
            <span style={{ fontSize: '11px', flexShrink: 0, marginTop: '1px' }}>{icon}</span>
            <span style={{ color: theme.textSecondary, fontSize: '11px', lineHeight: 1.4 }}>{text}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
