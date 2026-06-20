import { useTheme } from '../ThemeContext'

function getPriorityColor(tier) {
  const t = String(tier || '').toUpperCase()
  if (t === 'CRITICAL') return { color: '#fca5a5', bg: 'rgba(239,68,68,0.15)', border: 'rgba(239,68,68,0.4)', dot: '#ef4444' }
  if (t === 'HIGH')     return { color: '#fdba74', bg: 'rgba(249,115,22,0.15)', border: 'rgba(249,115,22,0.4)', dot: '#f97316' }
  if (t === 'MODERATE') return { color: '#fcd34d', bg: 'rgba(245,158,11,0.15)', border: 'rgba(245,158,11,0.4)', dot: '#f59e0b' }
  return                        { color: '#6ee7b7', bg: 'rgba(52,211,153,0.15)', border: 'rgba(52,211,153,0.4)', dot: '#10b981' }
}

export default function SpilloverPanel({ spilloverResult }) {
  const { theme } = useTheme()

  if (!spilloverResult) return null

  const { affected_neighbors = [], total_affected_zones = 0, city_wide_impact = 0, primary_zone } = spilloverResult

  return (
    <div style={{
      background: theme.cardBg, border: `1px solid ${theme.cardBorder}`,
      borderTop: '3px solid #a78bfa',
      borderRadius: '16px', overflow: 'hidden',
      boxShadow: `0 4px 20px rgba(167,139,250,0.12), ${theme.cardShadowBase}`,
      transition: 'background 0.3s ease',
    }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '16px 24px', borderBottom: `1px solid ${theme.sectionDivider}`,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '36px', height: '36px', borderRadius: '10px', flexShrink: 0,
            background: 'linear-gradient(135deg,#7c3aed,#6d28d9)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(124,58,237,0.35)',
          }}>
            <span style={{ fontSize: '16px' }}>🔗</span>
          </div>
          <div>
            <h2 style={{ color: theme.textPrimary, fontWeight: 700, fontSize: '15px', margin: 0 }}>
              Impact from Surrounding Zones
            </h2>
            <p style={{ color: theme.textMuted, fontSize: '12px', margin: '2px 0 0 0' }}>
              Congestion radiating from {primary_zone?.zone}
            </p>
          </div>
        </div>

        {/* Summary chips */}
        <div style={{ display: 'flex', gap: '10px' }}>
          <div style={{
            padding: '6px 14px', borderRadius: '999px',
            background: 'rgba(167,139,250,0.12)', border: '1px solid rgba(167,139,250,0.3)',
            display: 'flex', alignItems: 'center', gap: '6px',
          }}>
            <span style={{ color: '#c4b5fd', fontSize: '12px', fontWeight: 700 }}>
              {total_affected_zones}
            </span>
            <span style={{ color: theme.textMuted, fontSize: '11px' }}>zones affected</span>
          </div>
          <div style={{
            padding: '6px 14px', borderRadius: '999px',
            background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)',
            display: 'flex', alignItems: 'center', gap: '6px',
          }}>
            <span style={{ color: '#fca5a5', fontSize: '12px', fontWeight: 700 }}>
              {city_wide_impact.toFixed(1)}
            </span>
            <span style={{ color: theme.textMuted, fontSize: '11px' }}>city-wide impact</span>
          </div>
        </div>
      </div>

      {/* Neighbor list */}
      {affected_neighbors.length === 0 ? (
        <div style={{ padding: '24px', textAlign: 'center', color: theme.textMuted, fontSize: '13px' }}>
          No neighboring zones within 4 km radius
        </div>
      ) : (
        <div style={{ padding: '16px 24px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {affected_neighbors.map((n, i) => {
            const pStyle  = getPriorityColor(n.priority_tier)
            const impactPct = Math.min(100, (n.spillover_impact / 15) * 100)

            return (
              <div key={n.zone} style={{
                display: 'flex', alignItems: 'center', gap: '14px',
                padding: '12px 14px', borderRadius: '12px',
                background: theme.mode === 'dark' ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
                border: `1px solid ${theme.sectionDivider}`,
                transition: 'background 0.15s ease',
              }}
                onMouseEnter={e => { e.currentTarget.style.background = theme.rowHover }}
                onMouseLeave={e => { e.currentTarget.style.background = theme.mode === 'dark' ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)' }}
              >
                {/* Rank */}
                <div style={{
                  width: '28px', height: '28px', borderRadius: '8px', flexShrink: 0,
                  background: 'linear-gradient(135deg,#7c3aed,#6d28d9)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <span style={{ color: '#fff', fontSize: '12px', fontWeight: 700 }}>{i + 1}</span>
                </div>

                {/* Zone name + distance */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ color: theme.textPrimary, fontWeight: 600, fontSize: '14px', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {n.zone}
                  </span>
                  <span style={{ color: theme.textMuted, fontSize: '11px' }}>
                    {n.distance_km} km away
                  </span>
                </div>

                {/* PCIS */}
                <div style={{ textAlign: 'center', minWidth: '48px' }}>
                  <span style={{ color: theme.textMuted, fontSize: '10px', display: 'block' }}>Congestion Score</span>
                  <span style={{ color: theme.textPrimary, fontWeight: 700, fontSize: '15px' }}>{n.pcis?.toFixed(0)}</span>
                </div>

                {/* Tier badge */}
                <span style={{
                  padding: '4px 10px', borderRadius: '999px', fontSize: '10px', fontWeight: 700,
                  whiteSpace: 'nowrap',
                  background: pStyle.bg, color: pStyle.color, border: `1px solid ${pStyle.border}`,
                }}>
                  <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: pStyle.dot, marginRight: '5px' }} />
                  {n.priority_tier}
                </span>

                {/* Impact bar */}
                <div style={{ minWidth: '80px' }}>
                  <span style={{ color: theme.textMuted, fontSize: '10px', display: 'block', marginBottom: '4px' }}>
                    Impact
                  </span>
                  <div style={{ width: '80px', height: '5px', borderRadius: '3px', background: theme.scoreBarBg, overflow: 'hidden' }}>
                    <div style={{
                      height: '100%', borderRadius: '3px',
                      background: 'linear-gradient(90deg,#7c3aed,#a78bfa)',
                      width: `${impactPct}%`, transition: 'width 0.5s ease',
                    }} />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
