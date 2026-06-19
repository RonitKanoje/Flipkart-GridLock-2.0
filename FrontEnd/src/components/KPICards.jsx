import { useTheme } from '../ThemeContext'

/* ── Icons ──────────────────────────────────────────────────── */
function IconViolations() {
  return (
    <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
      <path d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z" />
      <path d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10l2 0m8 0H5m8 0h2m2 0h1.5a1.5 1.5 0 001.5-1.5v-4.5a1.5 1.5 0 00-.44-1.06L18 7H13v9z" />
    </svg>
  )
}
function IconHotspots() {
  return (
    <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
      <path d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
      <circle cx="12" cy="11" r="3" />
    </svg>
  )
}
function IconZone() {
  return (
    <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
      <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  )
}
function IconMap() {
  return (
    <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
      <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" />
      <line x1="8" y1="2" x2="8" y2="18" />
      <line x1="16" y1="6" x2="16" y2="22" />
    </svg>
  )
}

/* ── Card accent configs ────────────────────────────────────── */
const CARDS = [
  {
    key: 'violations',
    title: 'Total Violations Analysed',
    subtitle: 'Jan – May dataset',
    Icon: IconViolations,
    accent: '#6366f1', shadow: 'rgba(99,102,241,0.18)',
    iconBg: 'rgba(99,102,241,0.15)', topBorder: '#6366f1',
  },
  {
    key: 'critical_hotspots',
    title: 'Critical Hotspots',
    subtitle: 'PCIS ≥ 80 zones',
    Icon: IconHotspots,
    accent: '#ef4444', shadow: 'rgba(239,68,68,0.18)',
    iconBg: 'rgba(239,68,68,0.14)', topBorder: '#ef4444',
  },
  {
    key: 'top_zone',
    title: 'Highest Risk Zone',
    subtitle: 'Immediate action needed',
    Icon: IconZone,
    accent: '#f97316', shadow: 'rgba(249,115,22,0.18)',
    iconBg: 'rgba(249,115,22,0.14)', topBorder: '#f97316',
  },
  {
    key: 'n_zones',
    title: 'Monitored Zones',
    subtitle: 'Active police stations',
    Icon: IconMap,
    accent: '#10b981', shadow: 'rgba(16,185,129,0.18)',
    iconBg: 'rgba(16,185,129,0.14)', topBorder: '#10b981',
  },
]

/* ── Single card ─────────────────────────────────────────────── */
function Card({ config, value, theme }) {
  const { title, subtitle, Icon, accent, shadow, iconBg, topBorder } = config
  const str = String(value)
  const valueFontSize = str.length > 16 ? '12px' : str.length > 10 ? '15px' : str.length > 6 ? '20px' : '28px'

  return (
    <div
      style={{
        position: 'relative',
        display: 'flex', flexDirection: 'column',
        padding: '20px', borderRadius: '16px', overflow: 'hidden',
        background: theme.cardBg,
        border: `1px solid ${theme.cardBorder}`,
        borderTop: `3px solid ${topBorder}`,
        boxShadow: `0 4px 20px ${shadow}, ${theme.cardShadowBase}`,
        transition: 'transform 0.2s ease, background 0.3s ease',
        cursor: 'default',
      }}
      onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)' }}
      onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)' }}
    >
      {/* Glow blob */}
      <div style={{
        position: 'absolute', top: '-24px', right: '-24px',
        width: '96px', height: '96px', borderRadius: '50%',
        background: accent, opacity: theme.mode === 'dark' ? 0.12 : 0.07,
        filter: 'blur(24px)', pointerEvents: 'none',
      }} />

      {/* Icon */}
      <div style={{
        width: '40px', height: '40px', borderRadius: '10px', flexShrink: 0,
        background: iconBg, color: accent,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        marginBottom: '16px',
      }}>
        <Icon />
      </div>

      {/* Label */}
      <span style={{
        color: theme.textLabel, fontSize: '10px', fontWeight: 600,
        textTransform: 'uppercase', letterSpacing: '0.1em', lineHeight: 1.3,
        transition: 'color 0.3s ease',
      }}>
        {title}
      </span>

      {/* Value */}
      <span style={{
        color: theme.textPrimary, fontWeight: 800,
        fontSize: valueFontSize, lineHeight: 1.2, marginTop: '6px',
        wordBreak: 'break-word', transition: 'color 0.3s ease',
      }}>
        {value}
      </span>

      {/* Subtitle */}
      <span style={{
        color: theme.textMuted, fontSize: '11px',
        fontStyle: 'italic', marginTop: '6px', transition: 'color 0.3s ease',
      }}>
        {subtitle}
      </span>
    </div>
  )
}

/* ── Export ─────────────────────────────────────────────────── */
export default function KPICards({ summary }) {
  const { theme } = useTheme()
  if (!summary) return null

  const values = [
    (summary.total_violations ?? 0).toLocaleString(),
    String(summary.critical_hotspots ?? 0),
    summary.top_zone ?? '—',
    String(summary.n_zones ?? 0),
  ]

  return (
    <div>
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '16px',
      }}>
        {CARDS.map((cfg, i) => (
          <Card key={cfg.key} config={cfg} value={values[i]} theme={theme} />
        ))}
      </div>

      {/* Model footnote */}
      {summary.best_model && (
        <p style={{
          color: theme.textMuted, fontSize: '11px',
          textAlign: 'right', marginTop: '8px', fontStyle: 'italic',
        }}>
          Powered by {summary.best_model}
          {summary.model_r2 != null ? ` · R² = ${summary.model_r2.toFixed(3)}` : ''}
        </p>
      )}
    </div>
  )
}