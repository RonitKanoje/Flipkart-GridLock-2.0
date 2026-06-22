import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Cell, ReferenceLine
} from 'recharts'
import { useTheme } from '../ThemeContext'

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function getPeakColor(violations, max) {
  const ratio = violations / Math.max(max, 1)
  if (ratio >= 0.8) return '#ef4444'
  if (ratio >= 0.55) return '#f97316'
  if (ratio >= 0.35) return '#eab308'
  return '#94a3b8'
}

export default function TimeChart({ historicalResult, predictionResult }) {
  const { theme } = useTheme()

  // 1. CHART FIX: Safely check for "Mon", "0", or 0 to guarantee the data connects
  const chartData = (() => {
    if (!historicalResult?.hourly_pattern) return []
    const pattern = historicalResult.hourly_pattern
    return DAY_NAMES.map((name, idx) => ({
      hour: name,
      violations: pattern[name] ?? pattern[String(idx)] ?? pattern[idx] ?? 0,
    }))
  })()

  const maxVal = Math.max(...chartData.map(d => d.violations), 1)
  const avg = historicalResult?.avg_violations_this_hour ?? null
  const predicted = predictionResult?.predicted_violations ?? null

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div style={{
          background: theme.tooltipBg,
          border: `1px solid ${theme.tooltipBorder}`,
          borderRadius: '8px', padding: '8px 12px', fontSize: '12px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
        }}>
          <p style={{ color: theme.tooltipSubText, marginBottom: '2px' }}>{label}</p>
          <p style={{ color: theme.tooltipText, fontWeight: 700 }}>
            {payload[0].value.toLocaleString()} violations
          </p>
        </div>
      )
    }
    return null
  }

  return (
    <div style={{
      background: theme.cardBg,
      border: `1px solid ${theme.cardBorder}`,
      borderRadius: '12px', padding: '16px',
      boxShadow: theme.cardShadowBase,
      transition: 'background 0.3s ease',
    }}>
      <div style={{ marginBottom: '12px' }}>
        <h2 style={{
          color: theme.textPrimary, fontWeight: 600, fontSize: '13px',
          textTransform: 'uppercase', letterSpacing: '0.08em', margin: 0,
        }}>
          Historical Pattern — Day of Week
        </h2>
        {historicalResult ? (
          <p style={{ color: theme.textMuted, fontSize: '12px', marginTop: '4px' }}>
            Zone: <strong style={{ color: theme.textSecondary }}>{historicalResult.zone}</strong>
            {' '}· Hour: <strong style={{ color: theme.textSecondary }}>{historicalResult.hour}:00</strong>
            {historicalResult.worst_violation_type && (
              <> · Most common: <strong style={{ color: '#f97316' }}>{historicalResult.worst_violation_type}</strong></>
            )}
          </p>
        ) : (
          <p style={{ color: theme.textMuted, fontSize: '12px', marginTop: '4px' }}>
            Select a zone to load historical data
          </p>
        )}
      </div>

      {/* Comparison line */}
      {(avg != null || predicted != null) && (
        <div style={{
          display: 'flex', gap: '16px', flexWrap: 'wrap',
          padding: '10px 12px', marginBottom: '12px',
          borderRadius: '10px',
          background: theme.mode === 'dark' ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)',
          border: `1px solid ${theme.sectionDivider}`,
        }}>
          {avg != null && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ width: '12px', height: '3px', background: '#6366f1', borderRadius: '2px' }} />
              <span style={{ color: theme.textSecondary, fontSize: '12px' }}>
                Historical avg this hour: <strong style={{ color: theme.textPrimary }}>{avg}</strong>
              </span>
            </div>
          )}
          {predicted != null && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ width: '12px', height: '3px', background: '#ef4444', borderRadius: '2px' }} />
              <span style={{ color: theme.textSecondary, fontSize: '12px' }}>
                Today's prediction: <strong style={{ color: '#ef4444' }}>{predicted}</strong>
                {/* 2. INFINITY FIX: Ensure avg > 0 before calculating the percentage */}
                {avg != null && predicted > avg && avg > 0 && (
                  <span style={{ color: '#ef4444', marginLeft: '6px' }}>
                    (+{Math.round(((predicted - avg) / avg) * 100)}% above avg)
                  </span>
                )}
              </span>
            </div>
          )}
        </div>
      )}

      {chartData.length === 0 ? (
        <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', color: theme.textMuted, fontSize: '13px' }}>
          No data — run an analysis to populate
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={chartData} margin={{ top: 4, right: 0, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={theme.chartGrid} vertical={false} />
            <XAxis dataKey="hour" tick={{ fill: theme.chartTickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: theme.chartTickColor, fontSize: 10 }} axisLine={false} tickLine={false} />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: theme.chartCursor }} />
            <Bar dataKey="violations" radius={[3, 3, 0, 0]}>
              {chartData.map((entry, index) => (
                <Cell key={index} fill={getPeakColor(entry.violations, maxVal)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  )
}