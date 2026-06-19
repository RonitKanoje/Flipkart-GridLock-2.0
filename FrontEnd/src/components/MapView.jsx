import { useEffect, useRef, useMemo } from 'react'
import Map, { Marker, Popup, Source, Layer } from 'react-map-gl/maplibre'
import 'maplibre-gl/dist/maplibre-gl.css'
import MapViewSelector from './MapViewSelector'
import { useState } from 'react'

/* ═══════════════════════════════════════════════════════════
   COLOR HELPERS
═══════════════════════════════════════════════════════════ */

function getPriorityColor(tier) {
  if (!tier) return '#6366f1'
  const t = String(tier).toUpperCase()
  if (t === 'CRITICAL') return '#ef4444'
  if (t === 'HIGH')     return '#f97316'
  if (t === 'MODERATE') return '#eab308'
  return '#10b981'
}

function getPcisColor(pcis) {
  if (pcis >= 80) return '#ef4444'
  if (pcis >= 60) return '#f97316'
  if (pcis >= 40) return '#eab308'
  return '#10b981'
}

/* ═══════════════════════════════════════════════════════════
   SPILLOVER GEOJSON BUILDER
   Lines from primary → neighbors + neighbor circles
═══════════════════════════════════════════════════════════ */

function buildSpilloverGeoJSON(primary, neighbors) {
  const features = []
  const maxImpact = 15

  neighbors.forEach(n => {
    const opacity = Math.min(1, Math.max(0.15, n.spillover_impact / maxImpact))

    // Line from primary to neighbor
    features.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [
          [primary.lon, primary.lat],
          [n.lon, n.lat],
        ],
      },
      properties: { opacity, type: 'line', distance_km: n.distance_km, zone: n.zone },
    })

    // Neighbor zone circle point
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [n.lon, n.lat] },
      properties: {
        opacity, type: 'neighbor',
        zone: n.zone, pcis: n.pcis,
        distance_km: n.distance_km,
        spillover_impact: n.spillover_impact,
        priority_tier: n.priority_tier,
      },
    })
  })

  return { type: 'FeatureCollection', features }
}

/* ═══════════════════════════════════════════════════════════
   HEATMAP LEGEND
═══════════════════════════════════════════════════════════ */

function HeatmapLegend() {
  return (
    <div style={{
      position: 'absolute', bottom: '12px', left: '12px', zIndex: 10,
      background: 'rgba(8,14,28,0.86)', backdropFilter: 'blur(12px)',
      WebkitBackdropFilter: 'blur(12px)',
      border: '1px solid rgba(255,255,255,0.10)',
      borderRadius: '12px', padding: '12px 16px', minWidth: '175px',
    }}>
      <p style={{ color: '#94a3b8', fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '10px' }}>
        PCIS Severity
      </p>
      {[
        { color: '#ef4444', label: 'Critical (≥ 80)' },
        { color: '#f97316', label: 'High (60–79)'    },
        { color: '#eab308', label: 'Moderate (40–59)' },
        { color: '#10b981', label: 'Low (< 40)'       },
      ].map(({ color, label }) => (
        <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '5px' }}>
          <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: color, flexShrink: 0 }} />
          <span style={{ color: '#6b7280', fontSize: '10px' }}>{label}</span>
        </div>
      ))}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════
   SPILLOVER LAYER STYLES
═══════════════════════════════════════════════════════════ */

const SPILLOVER_LINE_LAYER = {
  id: 'spillover-lines',
  type: 'line',
  source: 'spillover-source',
  filter: ['==', ['get', 'type'], 'line'],
  paint: {
    'line-color': '#a78bfa',
    'line-width': 2,
    'line-opacity': ['get', 'opacity'],
    'line-dasharray': [4, 3],
  },
}

/* ═══════════════════════════════════════════════════════════
   MAIN COMPONENT — MapView
═══════════════════════════════════════════════════════════ */

export default function MapView({ predictionResult, spilloverResult, onZoneClick, selectedZone }) {
  const mapRef = useRef(null)
  const [mapView, setMapView]         = useState('hotspots')
  const [hoveredNeighbor, setHovered] = useState(null)

  // Fly to primary zone when prediction changes
  useEffect(() => {
    if (predictionResult && mapRef.current) {
      mapRef.current.flyTo({
        center: [predictionResult.lon, predictionResult.lat],
        zoom: 13, duration: 1200, essential: true,
      })
    }
  }, [predictionResult])

  const spilloverGeoJSON = useMemo(() => {
    if (!spilloverResult?.primary_zone || !spilloverResult?.affected_neighbors) return null
    return buildSpilloverGeoJSON(
      spilloverResult.primary_zone,
      spilloverResult.affected_neighbors,
    )
  }, [spilloverResult])

  const primaryColor = predictionResult
    ? getPriorityColor(predictionResult.priority_tier)
    : '#6366f1'

  return (
    <div style={{
      borderRadius: '12px', overflow: 'hidden',
      border: '1px solid #e2e8f0',
      height: '100%', width: '100%', position: 'relative',
    }}>
      <Map
        ref={mapRef}
        initialViewState={{ longitude: 77.5946, latitude: 12.9716, zoom: 12 }}
        mapStyle="https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json"
        style={{ width: '100%', height: '100%' }}
      >
        {/* ── SPILLOVER LINES ─────────────────────────────────── */}
        {spilloverGeoJSON && (
          <Source id="spillover-source" type="geojson" data={spilloverGeoJSON}>
            <Layer {...SPILLOVER_LINE_LAYER} />
          </Source>
        )}

        {/* ── PRIMARY ZONE MARKER ──────────────────────────────── */}
        {predictionResult && (
          <Marker
            longitude={predictionResult.lon}
            latitude={predictionResult.lat}
            anchor="center"
          >
            <div style={{
              width: '44px', height: '44px', borderRadius: '50%',
              background: primaryColor,
              border: '3px solid #ffffff',
              opacity: 0.9,
              boxShadow: `0 0 0 6px ${primaryColor}30, 0 4px 16px ${primaryColor}60`,
              cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              transition: 'transform 0.2s ease',
            }}
              onClick={() => onZoneClick(selectedZone)}
            >
              <div style={{ width: '14px', height: '14px', borderRadius: '50%', background: '#fff', opacity: 0.9 }} />
            </div>
          </Marker>
        )}

        {/* ── JUNCTION BREAKDOWN MARKERS ───────────────────────── */}
        {predictionResult?.junction_breakdown?.map((j, i) => (
          <Marker key={i} longitude={j.lon} latitude={j.lat} anchor="center">
            <div style={{
              width: '18px', height: '18px', borderRadius: '50%',
              background: '#f97316',
              border: '2px solid #fff',
              opacity: 0.85,
              boxShadow: '0 2px 6px rgba(249,115,22,0.5)',
              cursor: 'default',
            }}
              title={`${j.junction} — ${j.violations} violations`}
            />
          </Marker>
        ))}

        {/* ── TOP PINCODE MARKERS ──────────────────────────────── */}
        {predictionResult?.top_pincodes?.map((p, i) => (
          <Marker key={`pin-${i}`} longitude={p.lon} latitude={p.lat} anchor="center">
            <div style={{
              width: '14px', height: '14px', borderRadius: '3px',
              background: getPcisColor(p.pcis),
              border: '1.5px solid #fff',
              opacity: 0.8,
              boxShadow: `0 2px 5px rgba(0,0,0,0.4)`,
              cursor: 'default',
              transform: 'rotate(45deg)',
            }}
              title={`Pincode ${p.pincode} — PCIS ${p.pcis}`}
            />
          </Marker>
        ))}

        {/* ── SPILLOVER NEIGHBOR MARKERS ───────────────────────── */}
        {spilloverResult?.affected_neighbors?.map((n, i) => {
          const col = getPriorityColor(n.priority_tier)
          const opacity = Math.min(1, Math.max(0.3, n.spillover_impact / 15))
          return (
            <Marker key={`sp-${i}`} longitude={n.lon} latitude={n.lat} anchor="center">
              <div
                onMouseEnter={() => setHovered(n)}
                onMouseLeave={() => setHovered(null)}
                style={{
                  width: '26px', height: '26px', borderRadius: '50%',
                  background: col,
                  border: '2px dashed #ffffff',
                  opacity,
                  boxShadow: `0 2px 8px ${col}60`,
                  cursor: 'pointer',
                  transition: 'opacity 0.2s ease, transform 0.2s ease',
                }}
              />
            </Marker>
          )
        })}

        {/* ── HOVERED NEIGHBOR POPUP ───────────────────────────── */}
        {hoveredNeighbor && (
          <Popup
            longitude={hoveredNeighbor.lon}
            latitude={hoveredNeighbor.lat}
            anchor="bottom"
            closeButton={false}
            offset={18}
          >
            <div style={{
              fontSize: '12px', fontFamily: 'sans-serif',
              background: '#1f2937', color: '#f1f5f9',
              padding: '8px 10px', minWidth: '140px', borderRadius: '6px',
            }}>
              <p style={{ fontWeight: 700, marginBottom: '4px', color: '#f97316' }}>
                {hoveredNeighbor.zone}
              </p>
              <p style={{ color: '#9ca3af', marginBottom: '2px' }}>
                <span style={{ fontWeight: 600, color: '#f1f5f9' }}>Distance: </span>
                {hoveredNeighbor.distance_km} km away
              </p>
              <p style={{ color: '#9ca3af', marginBottom: '2px' }}>
                <span style={{ fontWeight: 600, color: '#f1f5f9' }}>PCIS: </span>
                {hoveredNeighbor.pcis}
              </p>
              <p style={{ color: '#9ca3af' }}>
                <span style={{ fontWeight: 600, color: '#f1f5f9' }}>Tier: </span>
                {hoveredNeighbor.priority_tier}
              </p>
            </div>
          </Popup>
        )}

        {/* ── PRIMARY ZONE POPUP ───────────────────────────────── */}
        {predictionResult && (
          <Popup
            longitude={predictionResult.lon}
            latitude={predictionResult.lat}
            anchor="top"
            closeButton={false}
            offset={28}
          >
            <div style={{
              fontSize: '12px', fontFamily: 'sans-serif',
              background: '#1f2937', color: '#f1f5f9',
              padding: '10px 12px', minWidth: '175px', borderRadius: '8px',
            }}>
              <p style={{ fontWeight: 700, borderBottom: '1px solid #374151', paddingBottom: '5px', marginBottom: '6px', color: primaryColor }}>
                {predictionResult.zone}
              </p>
              <p style={{ color: '#9ca3af', marginBottom: '3px' }}>
                <span style={{ fontWeight: 600, color: '#f1f5f9' }}>Predicted: </span>
                {predictionResult.predicted_violations} violations
              </p>
              <p style={{ color: '#9ca3af', marginBottom: '3px' }}>
                <span style={{ fontWeight: 600, color: '#f1f5f9' }}>PCIS: </span>
                {predictionResult.pcis}
              </p>
              <p style={{ color: '#9ca3af', marginBottom: '3px' }}>
                <span style={{ fontWeight: 600, color: '#f1f5f9' }}>Speed: </span>
                {predictionResult.estimated_speed_kmh} km/h
              </p>
              <span style={{
                display: 'inline-block', marginTop: '4px',
                padding: '2px 8px', borderRadius: '999px', fontSize: '10px', fontWeight: 700,
                background: `${primaryColor}25`, color: primaryColor, border: `1px solid ${primaryColor}40`,
              }}>
                {predictionResult.priority_tier}
              </span>
            </div>
          </Popup>
        )}
      </Map>

      {/* ── MAP VIEW SELECTOR ──────────────────────────────────── */}
      <div style={{ position: 'absolute', top: '12px', right: '12px', zIndex: 20 }}>
        <MapViewSelector mapView={mapView} onMapViewChange={setMapView} />
      </div>

      {/* ── LEGEND ─────────────────────────────────────────────── */}
      <HeatmapLegend />

      {/* Empty state */}
      {!predictionResult && (
        <div style={{
          position: 'absolute', inset: 0, display: 'flex',
          alignItems: 'center', justifyContent: 'center',
          pointerEvents: 'none',
        }}>
          <div style={{
            background: 'rgba(8,14,28,0.8)', backdropFilter: 'blur(12px)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '14px', padding: '20px 28px',
            textAlign: 'center',
          }}>
            <p style={{ color: '#f1f5f9', fontWeight: 700, fontSize: '15px', marginBottom: '6px' }}>
              Select a Zone to Analyse
            </p>
            <p style={{ color: '#6b7280', fontSize: '12px' }}>
              Use the panel on the left to choose a police station and time
            </p>
          </div>
        </div>
      )}
    </div>
  )
}