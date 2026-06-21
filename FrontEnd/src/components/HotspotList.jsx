import { useTheme } from '../ThemeContext'

/* ── helpers ─────────────────────────────────────────────── */

const RANK_GRADIENTS = [
  'linear-gradient(135deg,#f43f5e,#dc2626)',
  'linear-gradient(135deg,#f97316,#d97706)',
  'linear-gradient(135deg,#fbbf24,#ca8a04)',
  'linear-gradient(135deg,#6366f1,#2563eb)',
  'linear-gradient(135deg,#64748b,#475569)',
]
function getRankGradient(rank) { return RANK_GRADIENTS[rank - 1] ?? RANK_GRADIENTS[4] }

function getPcisStyle(pcis) {
  if (pcis >= 80) return { color: '#fb7185', bar: '#ef4444' }
  if (pcis >= 60) return { color: '#fbbf24', bar: '#f59e0b' }
  if (pcis >= 40) return { color: '#60a5fa', bar: '#3b82f6' }
  return { color: '#34d399', bar: '#10b981' }
}

function getPriorityStyle(tier) {
  const t = String(tier || '').toUpperCase()
  if (t === 'CRITICAL') return { bg: 'rgba(239,68,68,0.15)',  color: '#fca5a5', dot: '#ef4444', outline: 'rgba(239,68,68,0.4)' }
  if (t === 'HIGH')     return { bg: 'rgba(249,115,22,0.15)', color: '#fdba74', dot: '#f97316', outline: 'rgba(249,115,22,0.4)' }
  if (t === 'MODERATE') return { bg: 'rgba(245,158,11,0.15)', color: '#fcd34d', dot: '#f59e0b', outline: 'rgba(245,158,11,0.4)' }
  return                        { bg: 'rgba(52,211,153,0.15)', color: '#6ee7b7', dot: '#10b981', outline: 'rgba(52,211,153,0.4)' }
}

/* ── component ───────────────────────────────────────────── */

export default function HotspotList({ predictionResult, selectedZone }) {
  const { theme } = useTheme()

  // No zone selected yet
  if (!predictionResult) {
    return (
      <div style={{
        background: theme.cardBg, border: `1px solid ${theme.cardBorder}`,
        borderRadius: '16px', overflow: 'hidden',
        transition: 'background 0.3s ease',
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: '12px',
          padding: '16px 24px', borderBottom: `1px solid ${theme.sectionDivider}`,
        }}>
          <div style={{
            width: '36px', height: '36px', borderRadius: '10px', flexShrink: 0,
            background: 'linear-gradient(135deg,#f97316,#ef4444)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <svg width="18" height="18" fill="white" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
            </svg>
          </div>
          <div>
            <h2 style={{ color: theme.textPrimary, fontWeight: 700, fontSize: '15px', margin: 0 }}>Top Hotspots</h2>
            <p style={{ color: theme.textMuted, fontSize: '12px', margin: '2px 0 0 0' }}>
              Select a zone to see hotspot breakdown
            </p>
          </div>
        </div>
        <div style={{ padding: '32px', textAlign: 'center', color: theme.textMuted, fontSize: '13px' }}>
          No zone selected — run an analysis to populate this panel
        </div>
      </div>
    )
  }

  const pincodes = predictionResult.top_pincodes ?? []

  return (
    <div style={{
      background: theme.cardBg,
      boxShadow: `0 4px 24px rgba(0,0,0,${theme.mode === 'dark' ? '0.4' : '0.1'}), ${theme.cardShadowBase}`,
      border: `1px solid ${theme.cardBorder}`,
      borderRadius: '16px', overflow: 'hidden',
      transition: 'background 0.3s ease',
    }}>

      {/* ── Section Header ─────────────────────────────────── */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '16px 24px',
        borderBottom: `1px solid ${theme.sectionDivider}`,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '36px', height: '36px', borderRadius: '10px', flexShrink: 0,
            background: 'linear-gradient(135deg,#f97316,#ef4444)',
            boxShadow: '0 4px 12px rgba(239,68,68,0.3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <svg width="18" height="18" fill="white" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M12.395 2.553a1 1 0 00-1.45-.385c-.345.23-.614.558-.822.88-.214.33-.403.713-.57 1.116-.334.804-.614 1.768-.84 2.734a31.365 31.365 0 00-.613 3.58 2.64 2.64 0 01-.945-1.067c-.328-.68-.398-1.534-.398-2.654A1 1 0 005.05 6.05 6.981 6.981 0 003 11a7 7 0 1011.95-4.95c-.592-.591-.98-.985-1.348-1.467-.363-.476-.724-1.063-1.207-2.03zM12.12 15.12A3 3 0 017 13s.879.5 2.5.5c0-1 .5-4 1.25-4.5.5 1 .786 1.293 1.371 1.879A2.99 2.99 0 0113 13a2.99 2.99 0 01-.879 2.121z" clipRule="evenodd" />
            </svg>
          </div>
          <div>
            <h2 style={{ color: theme.textPrimary, fontWeight: 700, fontSize: '15px', margin: 0 }}>
              Top Hotspots — {predictionResult.zone}
            </h2>
            <p style={{ color: theme.textMuted, fontSize: '12px', margin: '2px 0 0 0' }}>
              Ranked by Congestion Score
            </p>
          </div>
        </div>

        <div style={{
          display: 'flex', alignItems: 'center', gap: '6px',
          background: theme.zoneBadgeBg, border: `1px solid ${theme.zoneBadgeBorder}`,
          borderRadius: '999px', padding: '4px 12px',
        }}>
          <div style={{ width: '7px', height: '7px', borderRadius: '50%', background: theme.zoneBadgeDot }} />
          <span style={{ color: theme.zoneBadgeText, fontSize: '12px', fontWeight: 600 }}>
            {pincodes.length} hotspot{pincodes.length !== 1 ? 's' : ''}
          </span>
        </div>
      </div>

      {/* ── Column Headers ─────────────────────────────────── */}
      {pincodes.length > 0 && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: '48px 190px 1fr 120px 120px',
          gap: '16px', padding: '10px 24px',
          borderBottom: `1px solid ${theme.sectionDivider}`,
          background: theme.sectionHeaderBg,
        }}>
          {[
            { label: 'Rank',            align: 'left'   },
            { label: 'Location',        align: 'left'   },
            { label: 'Congestion Score', align: 'center' },
            { label: 'Tier',            align: 'center' },
            { label: 'Past Violations',  align: 'right'  },
          ].map(({ label, align }) => (
            <span key={label} style={{
              color: theme.textMuted, fontSize: '11px', fontWeight: 600,
              textTransform: 'uppercase', letterSpacing: '0.08em',
              textAlign: align,
            }}>
              {label}
            </span>
          ))}
        </div>
      )}

      {/* ── Rows ───────────────────────────────────────────── */}
      <div>
        {pincodes.length === 0 ? (
          <div style={{ padding: '24px', textAlign: 'center', color: theme.textMuted, fontSize: '13px' }}>
            No pincode data available for this zone
          </div>
        ) : (
          pincodes.map((pin, idx) => {
            const pcisStyle = getPcisStyle(pin.pcis)
            const tierStr   = pin.pcis >= 80 ? 'CRITICAL' : pin.pcis >= 60 ? 'HIGH' : pin.pcis >= 40 ? 'MODERATE' : 'LOW'
            const prioStyle = getPriorityStyle(tierStr)

            return (
              <div
                key={pin.pincode}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '48px 190px 1fr 120px 120px',
                  gap: '16px', padding: '14px 24px',
                  borderBottom: `1px solid ${theme.sectionDivider}`,
                  alignItems: 'center',
                  transition: 'background 0.15s ease',
                }}
                onMouseEnter={e => { e.currentTarget.style.background = theme.rowHover }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
              >
                {/* Rank badge */}
                <div>
                  <div style={{
                    width: '32px', height: '32px', borderRadius: '8px',
                    background: getRankGradient(idx + 1),
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
                  }}>
                    <span style={{ color: '#fff', fontSize: '12px', fontWeight: 700 }}>{idx + 1}</span>
                  </div>
                </div>

                {/* Location */}
                <div>
                  {pin.area_name ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <span style={{ color: theme.textPrimary, fontWeight: 700, fontSize: '15px' }}>
                        {pin.area_name}
                      </span>
                      <span style={{ color: theme.textMuted, fontSize: '12px' }}>
                        {pin.pincode}
                      </span>
                    </div>
                  ) : (
                    <span style={{ color: theme.textPrimary, fontWeight: 700, fontSize: '15px' }}>
                      {pin.pincode}
                    </span>
                  )}
                </div>

                {/* PCIS + bar */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px' }}>
                  <span style={{ color: pcisStyle.color, fontWeight: 700, fontSize: '15px' }}>
                    {pin.pcis.toFixed(1)}
                    <span style={{ color: theme.textMuted, fontSize: '11px', fontWeight: 400 }}>/100</span>
                  </span>
                  <div style={{ width: '100%', height: '5px', borderRadius: '3px', background: theme.scoreBarBg, overflow: 'hidden' }}>
                    <div style={{ height: '100%', borderRadius: '3px', background: pcisStyle.bar, width: `${pin.pcis}%`, transition: 'width 0.5s ease' }} />
                  </div>
                </div>

                {/* Tier pill */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: '5px',
                    fontSize: '11px', fontWeight: 600,
                    padding: '5px 10px', borderRadius: '999px',
                    background: prioStyle.bg, color: prioStyle.color,
                    border: `1px solid ${prioStyle.outline}`, whiteSpace: 'nowrap',
                  }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: prioStyle.dot, flexShrink: 0 }} />
                    {tierStr}
                  </span>
                </div>

                {/* Violations */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                  <span style={{ color: theme.textPrimary, fontWeight: 700, fontSize: '14px', fontVariantNumeric: 'tabular-nums' }}>
                    {(pin.violations ?? 0).toLocaleString()}
                  </span>
                  <span style={{ color: theme.textMuted, fontSize: '11px', marginTop: '2px' }}>violations</span>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}