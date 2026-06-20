import { useState, useEffect, useRef, useCallback } from 'react'
import { useTheme } from '../ThemeContext'
import { recommendLLM, dispatchOrder } from '../services/api'

function zoneToStationId(zone) {
  return zone.trim().toLowerCase()
}

/* ═══════════════════════════════════════════════════════════
   CLIENT-SIDE SLIDER MATH (mirrors backend formula exactly)
═══════════════════════════════════════════════════════════ */
function computeSimulation(baseViolations, basePcis, enfPct) {
  const reduction         = Math.min(enfPct * 0.6, 70)
  const reducedViolations = Math.max(1, Math.round(baseViolations * (1 - reduction / 100)))
  const reducedPcis       = Math.max(5,  Math.round(basePcis       * (1 - reduction / 100)))
  const officers          = reducedPcis > 80 ? 6 : reducedPcis > 60 ? 4 : reducedPcis > 40 ? 3 : 2
  const towVehicles       = reducedPcis > 40 ? Math.max(1, Math.ceil(reducedViolations / 30)) : 0
  const capacityRecovery  = Math.min(100, reduction * 0.8)
  return { reducedViolations, reducedPcis, officers, towVehicles, capacityRecovery }
}

/* ═══════════════════════════════════════════════════════════
   DATE/TIME REFORMATTING HELPERS
═══════════════════════════════════════════════════════════ */
function formatDateTimeParts(date) {
  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12;
  const timeStr = `${hours}:${minutes} ${ampm}`;
  
  const day = date.getDate();
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  const dateStr = `${day} ${month} ${year}`;
  
  return { timeStr, dateStr };
}

function formatDateTimeRange(fromStr, toStr) {
  try {
    const fromDate = new Date(fromStr);
    const toDate = new Date(toStr);
    if (isNaN(fromDate.getTime()) || isNaN(toDate.getTime())) return null;
    
    const fromParts = formatDateTimeParts(fromDate);
    const toParts = formatDateTimeParts(toDate);
    
    if (fromParts.dateStr === toParts.dateStr) {
      return `${fromParts.timeStr} to ${toParts.timeStr} on ${fromParts.dateStr}`;
    } else {
      return `${fromParts.timeStr} on ${fromParts.dateStr} to ${toParts.timeStr} on ${toParts.dateStr}`;
    }
  } catch (e) {
    return null;
  }
}

function formatSingleDateTime(match) {
  try {
    const date = new Date(match);
    if (isNaN(date.getTime())) return match;
    const parts = formatDateTimeParts(date);
    return `${parts.timeStr} on ${parts.dateStr}`;
  } catch (e) {
    return match;
  }
}

function reformatISOInText(text) {
  if (!text) return text;
  
  // 1. Detect "from <ISO> to <ISO>"
  const rangeRegex = /from\s+(\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:[Zz]|[+-]\d{2}:?\d{2})?\b)\s+to\s+(\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:[Zz]|[+-]\d{2}:?\d{2})?\b)/g;
  
  let formattedText = text.replace(rangeRegex, (match, fromStr, toStr) => {
    const formattedRange = formatDateTimeRange(fromStr, toStr);
    return formattedRange ? `from ${formattedRange}` : match;
  });
  
  // 2. Detect any other single ISO timestamps
  const singleRegex = /\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:[Zz]|[+-]\d{2}:?\d{2})?\b/g;
  formattedText = formattedText.replace(singleRegex, (match) => {
    return formatSingleDateTime(match);
  });
  
  return formattedText;
}

/* ═══════════════════════════════════════════════════════════
   PCIS GAUGE
═══════════════════════════════════════════════════════════ */
function PcisGauge({ value, label, theme }) {
  const color = value >= 80 ? '#ef4444' : value >= 60 ? '#f97316' : value >= 40 ? '#eab308' : '#10b981'
  return (
    <div style={{ textAlign: 'center' }}>
      <p style={{ color: theme.textMuted, fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '6px' }}>{label}</p>
      <p style={{ color, fontWeight: 800, fontSize: '36px', lineHeight: 1, margin: '0 0 8px 0' }}>{value}</p>
      <div style={{ width: '100%', height: '7px', borderRadius: '4px', background: theme.scoreBarBg, overflow: 'hidden' }}>
        <div style={{ height: '100%', borderRadius: '4px', background: color, width: `${Math.min(value, 100)}%`, transition: 'width 0.4s ease' }} />
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════
   STAT CHIP
═══════════════════════════════════════════════════════════ */
function StatChip({ icon, label, value, accent, theme }) {
  return (
    <div style={{
      flex: '1 1 120px', padding: '14px 16px', borderRadius: '12px',
      background: theme.mode === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
      border: `1px solid ${theme.sectionDivider}`,
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px',
      textAlign: 'center',
    }}>
      <span style={{ fontSize: '22px' }}>{icon}</span>
      <span style={{ color: accent, fontWeight: 800, fontSize: '24px', lineHeight: 1 }}>{value}</span>
      <span style={{ color: theme.textMuted, fontSize: '11px', fontWeight: 500 }}>{label}</span>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════
   LLM BRIEF MODAL
═══════════════════════════════════════════════════════════ */
function LLMBriefModal({ result, onClose, theme, selectedZone, pcisScore }) {
  const [sending, setSending]       = useState(false)
  const [sendError, setSendError]   = useState(null)
  const [dispatched, setDispatched] = useState(false)
  const [dispToast, setDispToast]   = useState(null)

  const briefText = result.llm_brief || ''
  const formattedBrief = reformatISOInText(briefText)

  const canDispatch = !!(selectedZone && pcisScore != null)

  async function handleSendEnforcement() {
    if (!canDispatch || sending || dispatched) return
    setSending(true)
    setSendError(null)
    try {
      const stationId = zoneToStationId(selectedZone)
      await dispatchOrder({
        station_id: stationId,
        zone: selectedZone,
        pcis_score: pcisScore,
        source: 'simulator',
        ai_brief: briefText,
        instructions: briefText.slice(0, 120) + (briefText.length > 120 ? '...' : ''),
      })
      setDispatched(true)
      setDispToast(`Deployment order sent to ${stationId} police station`)
      setTimeout(() => { onClose() }, 1500)
    } catch (err) {
      setSendError(err.message)
    } finally {
      setSending(false)
    }
  }

  function parseSections(raw) {
    const known = ['SITUATION:', 'DEPLOYMENT ORDER:', 'EXPECTED OUTCOME:']
    const parts = []
    let current = null
    raw.split('\n').forEach(line => {
      const header = known.find(h => line.trim().startsWith(h))
      if (header) {
        if (current) parts.push(current)
        current = { title: header.replace(':', ''), lines: [] }
      } else if (current && line.trim()) {
        current.lines.push(line.trim())
      }
    })
    if (current) parts.push(current)
    return parts.length > 0 ? parts : [{ title: 'Deployment Brief', lines: raw.split('\n').filter(Boolean) }]
  }

  const parsed = parseSections(formattedBrief)

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 100,
        background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '20px',
      }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div style={{
        background: theme.mode === 'dark' ? '#0f172a' : '#ffffff',
        border: `1px solid ${theme.cardBorder}`,
        borderRadius: '24px',
        width: '100%', maxWidth: '720px',
        maxHeight: '85vh',
        display: 'flex', flexDirection: 'column',
        overflow: 'hidden',
        boxShadow: '0 25px 60px rgba(0,0,0,0.5)',
      }}>
        <div style={{
          padding: '24px 28px 18px',
          borderBottom: `1px solid ${theme.sectionDivider}`,
          background: theme.mode === 'dark' ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.03)',
          display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px',
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
              <span style={{ fontSize: '22px' }}>🚔</span>
              <h2 style={{ color: theme.textPrimary, fontWeight: 800, fontSize: '18px', margin: 0 }}>
                AI Deployment Brief
              </h2>
              <span style={{
                padding: '3px 10px', borderRadius: '999px', fontSize: '10px', fontWeight: 700,
                background: result.llm_available ? 'rgba(99,102,241,0.15)' : 'rgba(107,114,128,0.15)',
                color: result.llm_available ? '#a5b4fc' : '#9ca3af',
                border: `1px solid ${result.llm_available ? 'rgba(99,102,241,0.4)' : 'rgba(107,114,128,0.3)'}`,
              }}>
                {result.llm_available ? '✦ AI-Generated' : 'Standard Recommendation'}
              </span>
            </div>
            <p style={{ color: theme.textMuted, fontSize: '12px', margin: 0 }}>
              {result.zone} · Enforcement {result.enforcement_level}%
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: theme.textMuted, fontSize: '22px', lineHeight: 1,
              padding: '2px 6px', borderRadius: '8px',
            }}
          >✕</button>
        </div>
 
        <div style={{ padding: '24px 28px 28px', overflowY: 'auto', flex: 1 }}>
          {dispToast && (
            <div style={{
              marginBottom: '16px', padding: '12px 16px', borderRadius: '10px',
              background: 'linear-gradient(135deg,#10b981,#059669)',
              color: '#fff', fontSize: '13px', fontWeight: 600,
              display: 'flex', alignItems: 'center', gap: '8px',
            }}>
              <span>✅</span> {dispToast}
            </div>
          )}
 
          {result.llm_available && parsed.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {parsed.map((sec, i) => {
                const sectionColor = i === 0 ? '#6366f1' : i === 1 ? '#ef4444' : '#10b981'
                return (
                  <div key={i} style={{
                    padding: '16px', borderRadius: '12px',
                    background: theme.mode === 'dark' ? `rgba(${i === 0 ? '99,102,241' : i === 1 ? '239,68,68' : '16,185,129'},0.08)` : `rgba(${i === 0 ? '99,102,241' : i === 1 ? '239,68,68' : '16,185,129'},0.05)`,
                    border: `1px solid rgba(${i === 0 ? '99,102,241' : i === 1 ? '239,68,68' : '16,185,129'},0.2)`,
                  }}>
                    <h3 style={{ color: sectionColor, fontWeight: 700, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.1em', margin: '0 0 10px 0' }}>
                      {sec.title}
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      {sec.lines.map((line, j) => (
                        <p key={j} style={{ color: theme.textSecondary, fontSize: '13px', lineHeight: 1.6, margin: 0 }}>
                          {line}
                        </p>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div style={{
              padding: '16px', borderRadius: '12px',
              background: theme.mode === 'dark' ? 'rgba(107,114,128,0.1)' : 'rgba(107,114,128,0.05)',
              border: '1px solid rgba(107,114,128,0.2)',
            }}>
              <p style={{ color: theme.textSecondary, fontSize: '13px', lineHeight: 1.6, margin: 0 }}>
                Brief unavailable — showing static recommendation.<br />
                Officers: <strong>{result.officers_recommended}</strong> · Tow vehicles: <strong>{result.tow_vehicles_recommended}</strong> · Capacity recovery: <strong>{result.estimated_capacity_recovery_pct?.toFixed(2)}%</strong>
              </p>
            </div>
          )}
 
          {sendError && (
            <div style={{ marginTop: '12px', padding: '10px 14px', borderRadius: '8px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#fca5a5', fontSize: '12px' }}>
              ⚠ {sendError}
            </div>
          )}
 
          <div style={{ marginTop: '20px', display: 'flex', gap: '10px' }}>
            <button
              id="btn-send-enforcement-simulator"
              onClick={handleSendEnforcement}
              disabled={!canDispatch || sending || dispatched}
              title={!canDispatch ? 'Zone or PCIS score not available' : ''}
              style={{
                flex: 1, padding: '11px',
                borderRadius: '10px', border: 'none',
                cursor: (!canDispatch || sending || dispatched) ? 'not-allowed' : 'pointer',
                background: dispatched
                  ? 'rgba(16,185,129,0.2)'
                  : (!canDispatch || sending)
                    ? 'rgba(107,114,128,0.2)'
                    : 'linear-gradient(135deg,#ef4444,#dc2626)',
                color: dispatched ? '#34d399' : (!canDispatch) ? '#9ca3af' : '#fff',
                fontWeight: 700, fontSize: '14px',
                boxShadow: (!canDispatch || sending || dispatched) ? 'none' : '0 4px 14px rgba(239,68,68,0.35)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
              }}
            >
              {sending ? (
                <><div style={{ width: '16px', height: '16px', borderRadius: '50%', border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', animation: 'spin 0.8s linear infinite' }} />Sending…</>
              ) : dispatched ? (
                <>✓ Dispatched</>
              ) : (
                <>🚔 Send Enforcement</>
              )}
            </button>
            <button
              onClick={onClose}
              style={{
                flex: 1, padding: '11px',
                borderRadius: '10px', border: 'none', cursor: 'pointer',
                background: 'linear-gradient(135deg,#6366f1,#4f46e5)',
                color: '#fff', fontWeight: 700, fontSize: '14px',
                boxShadow: '0 4px 14px rgba(99,102,241,0.35)',
              }}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}


/* ═══════════════════════════════════════════════════════════
   MAIN COMPONENT — EnforcementSimulator
═══════════════════════════════════════════════════════════ */
export default function EnforcementSimulator({ predictionResult, selectedZone, selectedDatetime }) {
  const { theme }              = useTheme()
  const [enfPct, setEnfPct]    = useState(20)
  const [llmResult, setLlm]    = useState(null)
  const [llmLoading, setLlmLoading] = useState(false)
  const [llmError, setLlmError]     = useState(null)

  const sim = predictionResult
    ? computeSimulation(predictionResult.predicted_violations, predictionResult.pcis, enfPct)
    : null

  async function handleGenerateBrief() {
    if (!predictionResult || !selectedZone || !selectedDatetime) return
    setLlmLoading(true)
    setLlmError(null)
    try {
      const dtStr = selectedDatetime.length === 16 ? selectedDatetime + ':00' : selectedDatetime
      const result = await recommendLLM(selectedZone, dtStr, enfPct)
      setLlm(result)
    } catch (err) {
      setLlmError(err.message)
    } finally {
      setLlmLoading(false)
    }
  }

  const cardStyle = {
    background: theme.cardBg, border: `1px solid ${theme.cardBorder}`,
    borderRadius: '16px', padding: '24px',
    boxShadow: `0 4px 20px ${theme.cardShadowBase}`,
    transition: 'background 0.3s ease',
  }

  if (!predictionResult) {
    return (
      <div style={{ ...cardStyle, textAlign: 'center', padding: '48px' }}>
        <div style={{ fontSize: '40px', marginBottom: '16px' }}>🚔</div>
        <h2 style={{ color: theme.textPrimary, fontWeight: 700, fontSize: '18px', margin: '0 0 8px 0' }}>
          Enforcement Simulator
        </h2>
        <p style={{ color: theme.textMuted, fontSize: '14px' }}>
          Run an analysis from the Overview tab first to use the simulator.
        </p>
      </div>
    )
  }

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

        {/* Header */}
        <div>
          <h2 style={{ color: theme.textPrimary, fontWeight: 700, fontSize: '20px', margin: '0 0 4px 0' }}>
            🚔 Enforcement Simulator
          </h2>
          <p style={{ color: theme.textMuted, fontSize: '14px', margin: 0 }}>
            Zone: <strong style={{ color: theme.textSecondary }}>{selectedZone}</strong> · Drag the slider to see enforcement impact
          </p>
        </div>

        {/* Slider card */}
        <div style={cardStyle}>
          <div style={{ marginBottom: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <label style={{ color: theme.textLabel, fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                Enforcement Increase
              </label>
              <span style={{
                padding: '4px 14px', borderRadius: '999px', fontWeight: 800, fontSize: '18px',
                background: 'rgba(239,68,68,0.12)', color: '#ef4444',
                border: '1px solid rgba(239,68,68,0.3)',
              }}>
                {enfPct}%
              </span>
            </div>

            <input
              id="enforcement-slider"
              type="range" min={0} max={100} step={1}
              value={enfPct}
              onChange={e => setEnfPct(Number(e.target.value))}
              style={{
                width: '100%', height: '6px', cursor: 'pointer',
                accentColor: '#ef4444',
              }}
            />

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px' }}>
              <span style={{ color: theme.textMuted, fontSize: '11px' }}>No Change (0%)</span>
              <span style={{ color: theme.textMuted, fontSize: '11px' }}>Maximum (100%)</span>
            </div>
          </div>
        </div>

        {/* Before → After comparison */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: '16px', alignItems: 'center' }}>

          {/* Before */}
          <div style={{ ...cardStyle, borderTop: '3px solid #6366f1' }}>
            <p style={{ color: '#818cf8', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '16px' }}>
              ← Before
            </p>
            <PcisGauge value={Math.round(predictionResult.pcis)} label="Congestion Score" theme={theme} />
            <div style={{ marginTop: '16px', textAlign: 'center' }}>
              <p style={{ color: theme.textMuted, fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '4px' }}>Predicted Violations</p>
              <p style={{ color: '#6366f1', fontWeight: 800, fontSize: '32px', margin: 0 }}>
                {predictionResult.predicted_violations}
              </p>
            </div>
          </div>

          {/* Arrow */}
          <div style={{ fontSize: '28px', color: theme.textMuted, textAlign: 'center' }}>→</div>

          {/* After */}
          <div style={{ ...cardStyle, borderTop: '3px solid #10b981', position: 'relative' }}>
            <p style={{ color: '#34d399', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '16px' }}>
              After →
            </p>
            <PcisGauge value={sim.reducedPcis} label="Congestion Score" theme={theme} />
            <div style={{ marginTop: '16px', textAlign: 'center' }}>
              <p style={{ color: theme.textMuted, fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '4px' }}>Reduced Violations</p>
              <p style={{ color: '#10b981', fontWeight: 800, fontSize: '32px', margin: 0 }}>
                {sim.reducedViolations}
              </p>
              <p style={{ color: '#10b981', fontSize: '12px', marginTop: '4px' }}>
                ↓ {predictionResult.predicted_violations - sim.reducedViolations} fewer
              </p>
            </div>
          </div>
        </div>

        {/* Stat chips */}
        <div style={cardStyle}>
          <p style={{ color: theme.textLabel, fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '14px' }}>
            Deployment Requirements
          </p>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <StatChip icon="👮" label="Officers Required"         value={sim.officers}               accent="#6366f1" theme={theme} />
            <StatChip icon="🚛" label="Tow Vehicles Required"    value={sim.towVehicles}            accent="#f97316" theme={theme} />
            <StatChip icon="🛣️" label="Road Capacity Recovery" value={`${sim.capacityRecovery.toFixed(2)}%`} accent="#10b981" theme={theme} />
          </div>
        </div>

        {/* Generate Deployment Order button */}
        <button
          id="btn-generate-brief"
          onClick={handleGenerateBrief}
          disabled={llmLoading}
          style={{
            width: '100%', padding: '14px',
            borderRadius: '12px', border: 'none', cursor: llmLoading ? 'not-allowed' : 'pointer',
            background: llmLoading
              ? (theme.mode === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)')
              : 'linear-gradient(135deg,#6366f1,#4f46e5)',
            color: llmLoading ? theme.textMuted : '#ffffff',
            fontWeight: 800, fontSize: '15px',
            boxShadow: llmLoading ? 'none' : '0 6px 20px rgba(99,102,241,0.4)',
            transition: 'all 0.2s ease',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px',
          }}
        >
          {llmLoading ? (
            <>
              <div style={{
                width: '18px', height: '18px', borderRadius: '50%',
                border: '2px solid rgba(156,163,175,0.4)', borderTopColor: '#9ca3af',
                animation: 'spin 0.8s linear infinite',
              }} />
              Generating AI Deployment Order…
            </>
          ) : (
            <>✦ Generate Deployment Order</>
          )}
        </button>
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>

        {llmError && (
          <div style={{
            padding: '12px 16px', borderRadius: '10px',
            background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
            color: '#fca5a5', fontSize: '13px',
          }}>
            ⚠ {llmError}
          </div>
        )}
      </div>

      {/* LLM Brief Modal */}
      {llmResult && (
        <LLMBriefModal
          result={llmResult}
          onClose={() => setLlm(null)}
          theme={theme}
          selectedZone={selectedZone}
          pcisScore={predictionResult?.pcis ?? null}
        />
      )}
    </>
  )
}
