import TimeChart from './TimeChart'
import { useTheme } from '../ThemeContext'

function PredictionSummaryCard({ predictionResult, theme }) {
  if (!predictionResult) return null

  const tierColor = predictionResult.priority_tier === 'CRITICAL' ? '#ef4444'
    : predictionResult.priority_tier === 'HIGH'     ? '#f97316'
    : predictionResult.priority_tier === 'MODERATE' ? '#eab308'
    : '#10b981'

  const pcis = predictionResult.pcis ?? 0

  return (
    <div style={{
      background: theme.cardBg, border: `1px solid ${theme.cardBorder}`,
      borderRadius: '12px', padding: '16px',
      boxShadow: theme.cardShadowBase,
    }}>
      <h2 style={{
        color: theme.textPrimary, fontWeight: 600, fontSize: '13px',
        textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 16px 0',
      }}>
        Current Prediction — {predictionResult.zone}
      </h2>

      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
        {/* PCIS gauge */}
        <div style={{
          flex: '1 1 160px', padding: '16px', borderRadius: '10px',
          background: theme.mode === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
          border: `1px solid ${theme.sectionDivider}`,
        }}>
          <p style={{ color: theme.textMuted, fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '8px' }}>
            Congestion Score
          </p>
          <p style={{ color: tierColor, fontWeight: 800, fontSize: '36px', lineHeight: 1, margin: '0 0 8px 0' }}>
            {pcis.toFixed(1)}
          </p>
          <div style={{ width: '100%', height: '6px', borderRadius: '3px', background: theme.scoreBarBg, overflow: 'hidden' }}>
            <div style={{ height: '100%', borderRadius: '3px', background: tierColor, width: `${Math.min(pcis, 100)}%`, transition: 'width 0.6s ease' }} />
          </div>
          <span style={{
            display: 'inline-block', marginTop: '10px',
            padding: '3px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: 700,
            background: `${tierColor}20`, color: tierColor, border: `1px solid ${tierColor}40`,
          }}>
            {predictionResult.priority_tier}
          </span>
        </div>

        {/* Stats grid */}
        <div style={{ flex: '2 1 240px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          {[
            { label: 'Predicted Violations', value: predictionResult.predicted_violations, color: '#ef4444' },
            { label: 'Capacity Loss', value: `${(predictionResult.capacity_loss_pct ?? 0).toFixed(1)}%`, color: '#f97316' },
            { label: 'Est. Road Speed', value: `${(predictionResult.estimated_speed_kmh ?? 0).toFixed(1)} km/h`, color: '#6366f1' },
            { label: 'Junction Hotspots', value: predictionResult.junction_breakdown?.length ?? 0, color: '#10b981' },
          ].map(({ label, value, color }) => (
            <div key={label} style={{
              padding: '12px', borderRadius: '10px',
              background: theme.mode === 'dark' ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
              border: `1px solid ${theme.sectionDivider}`,
            }}>
              <p style={{ color: theme.textMuted, fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 6px 0' }}>
                {label}
              </p>
              <p style={{ color, fontWeight: 800, fontSize: '22px', margin: 0, lineHeight: 1 }}>
                {value}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function VisualsPage({ historicalResult, predictionResult, selectedZone }) {
  const { theme } = useTheme()

  return (
    <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Page header */}
      <div>
        <h2 style={{ color: theme.textPrimary, fontWeight: 700, fontSize: '18px', letterSpacing: '0.02em', margin: 0 }}>
          Analytics &amp; Visuals
        </h2>
        <p style={{ color: theme.textMuted, fontSize: '14px', marginTop: '4px' }}>
          {selectedZone
            ? `Historical and predicted breakdown for ${selectedZone}`
            : 'Select a zone from the Overview tab to load charts'}
        </p>
      </div>

      {/* Prediction summary */}
      {predictionResult && (
        <PredictionSummaryCard predictionResult={predictionResult} theme={theme} />
      )}

      {/* Historical chart */}
      <TimeChart historicalResult={historicalResult} predictionResult={predictionResult} />
    </div>
  )
}
