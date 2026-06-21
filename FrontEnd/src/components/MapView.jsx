import { useEffect, useRef, useMemo, useState } from 'react'
import Map, { Marker, Popup, Source, Layer } from 'react-map-gl/maplibre'
import 'maplibre-gl/dist/maplibre-gl.css'
import MapViewSelector from './MapViewSelector'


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
   GEOGRAPHIC CIRCLE MATH
   All circles are GeoJSON Polygons in real lat/lng space,
   so they scale correctly at every zoom level.
═══════════════════════════════════════════════════════════ */

const EARTH_R = 6371000  // metres

/** Haversine distance in metres between two lat/lng pairs */
function haversineMeters(lat1, lon1, lat2, lon2) {
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) ** 2
  return EARTH_R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

/**
 * Build a GeoJSON Polygon approximating a geographic circle.
 * @param {number} lon   Centre longitude
 * @param {number} lat   Centre latitude
 * @param {number} r     Radius in metres
 * @param {number} steps Number of polygon vertices (64 is smooth)
 */
function makeCirclePolygon(lon, lat, r, steps = 64) {
  const coords = []
  const latR = (lat * Math.PI) / 180
  for (let i = 0; i <= steps; i++) {
    const bearing = (i / steps) * 2 * Math.PI
    const dLat = (r / EARTH_R) * Math.cos(bearing)
    const dLon = (r / EARTH_R) * Math.sin(bearing) / Math.cos(latR)
    coords.push([
      lon + (dLon * 180) / Math.PI,
      lat + (dLat * 180) / Math.PI,
    ])
  }
  return {
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [coords] },
  }
}

/* ═══════════════════════════════════════════════════════════
   ZONE COVERAGE CIRCLE GEOJSON
   Radius = max Haversine distance from centroid to any
   hotspot diamond + 20% padding buffer.
   Minimum radius = 500 m (always visible even if all points
   cluster right at the centroid).
═══════════════════════════════════════════════════════════ */

function buildZoneCircleGeoJSON(predictionResult) {
  if (!predictionResult) return null

  const cLat = predictionResult.lat
  const cLon = predictionResult.lon

  // Gather all hotspot lat/lon points
  const points = [
    ...(predictionResult.junction_breakdown || []).map(j => ({ lat: j.lat, lon: j.lon })),
    ...(predictionResult.top_pincodes      || []).map(p => ({ lat: p.lat, lon: p.lon })),
  ]

  // Max distance from centroid to any hotspot
  let maxDist = 0
  points.forEach(pt => {
    const d = haversineMeters(cLat, cLon, pt.lat, pt.lon)
    if (d > maxDist) maxDist = d
  })

  // Add 20 % padding, enforce minimum 500 m
  const radius = Math.max(500, maxDist * 1.20)

  const feature = makeCirclePolygon(cLon, cLat, radius)
  feature.properties = { radius }

  return { type: 'FeatureCollection', features: [feature] }
}

/* ═══════════════════════════════════════════════════════════
   SPILLOVER NEIGHBOR CIRCLES GEOJSON
   Each neighbor gets a geographic circle of 700 m radius —
   a reasonable representation of a police-station zone.
   Color and opacity are stored as feature properties so
   MapLibre data-driven styling can use them.
═══════════════════════════════════════════════════════════ */

const NEIGHBOR_RADIUS_M = 700   // metres — fixed for all neighbor zones

function buildNeighborCirclesGeoJSON(neighbors) {
  if (!neighbors || neighbors.length === 0) return null

  const features = neighbors.map(n => {
    const col     = getPriorityColor(n.priority_tier)
    const opacity = Math.min(0.85, Math.max(0.35, n.spillover_impact / 15))
    const feature = makeCirclePolygon(n.lon, n.lat, NEIGHBOR_RADIUS_M)
    feature.properties = {
      zone:           n.zone,
      color:          col,
      fillOpacity:    opacity * 0.28,    // fill stays light
      strokeOpacity:  opacity,
      pcis:           n.pcis,
      priority_tier:  n.priority_tier,
      distance_km:    n.distance_km,
      spillover_impact: n.spillover_impact,
    }
    return feature
  })

  return { type: 'FeatureCollection', features }
}

/* ═══════════════════════════════════════════════════════════
   SPILLOVER GEOJSON — dashed lines from primary → neighbors
═══════════════════════════════════════════════════════════ */

function buildSpilloverLinesGeoJSON(primary, neighbors) {
  const features = neighbors.map(n => {
    const opacity = Math.min(1, Math.max(0.40, n.spillover_impact / 12))
    return {
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [
          [primary.lon, primary.lat],
          [n.lon, n.lat],
        ],
      },
      properties: { opacity, zone: n.zone },
    }
  })
  return { type: 'FeatureCollection', features }
}

/* Heatmap generation removed in favor of static data from parent */

/* ═══════════════════════════════════════════════════════════
   MAP LEGEND
═══════════════════════════════════════════════════════════ */

function MapLegend({ mapView }) {
  return (
    <div style={{
      position: 'absolute', bottom: '12px', left: '12px', zIndex: 10,
      background: 'rgba(255,255,255,0.92)', backdropFilter: 'blur(12px)',
      WebkitBackdropFilter: 'blur(12px)',
      border: '1px solid rgba(0,0,0,0.12)',
      borderRadius: '12px', padding: '12px 16px', minWidth: '175px',
      boxShadow: '0 2px 12px rgba(0,0,0,0.1)',
    }}>
      <p style={{ color: '#374151', fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '10px' }}>
        Congestion Score
      </p>
      {mapView === 'heatmap' ? (
        <div>
          <div style={{ width: '100%', height: '8px', borderRadius: '4px', background: 'linear-gradient(90deg,#60a5fa,#34d399,#fbbf24,#f97316,#ef4444)', marginBottom: '6px' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#6b7280', fontSize: '10px' }}>Low</span>
            <span style={{ color: '#6b7280', fontSize: '10px' }}>High</span>
          </div>
        </div>
      ) : (
        [
          { color: '#ef4444', label: 'Critical (≥ 80)' },
          { color: '#f97316', label: 'High (60–79)'    },
          { color: '#eab308', label: 'Moderate (40–59)' },
          { color: '#10b981', label: 'Low (< 40)'       },
        ].map(({ color, label }) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '5px' }}>
            <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: color, flexShrink: 0 }} />
            <span style={{ color: '#6b7280', fontSize: '10px' }}>{label}</span>
          </div>
        ))
      )}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════
   STATIC LAYER CONFIGS
═══════════════════════════════════════════════════════════ */

const SPILLOVER_LINE_LAYER = {
  id: 'spillover-lines',
  type: 'line',
  source: 'spillover-lines-source',
  paint: {
    'line-color': '#6366f1',
    'line-width': 3.5,
    'line-opacity': ['get', 'opacity'],
  },
}

const HEATMAP_LAYER = {
  id: 'violation-heatmap',
  type: 'heatmap',
  source: 'heatmap-source',
  paint: {
    'heatmap-weight':     ['get', 'weight'],
    'heatmap-intensity':  ['interpolate', ['linear'], ['zoom'], 10, 1, 15, 3],
    'heatmap-radius':     ['interpolate', ['linear'], ['zoom'], 10, 30, 15, 60],
    'heatmap-opacity':    0.8,
    'heatmap-color': [
      'interpolate', ['linear'], ['heatmap-density'],
      0,    'rgba(96,165,250,0)',
      0.2,  'rgba(96,165,250,0.6)',
      0.4,  'rgba(52,211,153,0.8)',
      0.6,  'rgba(251,191,36,0.9)',
      0.8,  'rgba(249,115,22,1)',
      1.0,  'rgba(239,68,68,1)',
    ],
  },
}

/* Zone coverage fill — semi-transparent */
const ZONE_FILL_LAYER = {
  id: 'zone-circle-fill',
  type: 'fill',
  source: 'zone-circle-source',
  paint: {
    'fill-color':   '#eab308',   // will be overridden per-render via primaryColor
    'fill-opacity': 0.12,
  },
}

/* Zone coverage outline */
const ZONE_OUTLINE_LAYER = {
  id: 'zone-circle-outline',
  type: 'line',
  source: 'zone-circle-source',
  paint: {
    'line-color':   '#eab308',
    'line-width':   2.5,
    'line-opacity': 0.75,
    'line-blur':    1,
  },
}

/* Neighbor fills — data-driven color + opacity */
const NEIGHBOR_FILL_LAYER = {
  id: 'neighbor-circles-fill',
  type: 'fill',
  source: 'neighbor-circles-source',
  paint: {
    'fill-color':   ['get', 'color'],
    'fill-opacity': ['get', 'fillOpacity'],
  },
}

/* Neighbor outlines — data-driven color + opacity */
const NEIGHBOR_OUTLINE_LAYER = {
  id: 'neighbor-circles-outline',
  type: 'line',
  source: 'neighbor-circles-source',
  paint: {
    'line-color':   ['get', 'color'],
    'line-width':   2,
    'line-opacity': ['get', 'strokeOpacity'],
    'line-dasharray': [5, 3],
  },
}

/* ═══════════════════════════════════════════════════════════
   MAIN COMPONENT — MapView
═══════════════════════════════════════════════════════════ */

export default function MapView({ predictionResult, spilloverResult, onZoneClick, selectedZone, heatmapGeoJSON, mapView, onMapViewChange }) {
  const mapRef = useRef(null)
  const [hoveredNeighbor, setHovered] = useState(null)

  // const [selectedJunction, setSelectedJunction] = useState(null)
  // const [selectedPincode, setSelectedPincode] = useState(null)
  // const [dispatchModalOpen, setDispatchModalOpen] = useState(false)
  // const [dispatchModalProps, setDispatchModalProps] = useState(null)
  // const [toastMsg, setToastMsg] = useState('')

  // Fly to primary zone when prediction changes
  useEffect(() => {
    if (predictionResult && mapRef.current) {
      mapRef.current.flyTo({
        center: [predictionResult.lon, predictionResult.lat],
        zoom: 13, duration: 1200, essential: true,
      })
    }
    // setSelectedJunction(null)
    // setSelectedPincode(null)
  }, [predictionResult])

  // ── GeoJSON memos ────────────────────────────────────────────

  /* Zone coverage geographic circle */
  const zoneCircleGeoJSON = useMemo(
    () => buildZoneCircleGeoJSON(predictionResult),
    [predictionResult],
  )

  /* Neighbor circles as geographic polygons */
  const neighborCirclesGeoJSON = useMemo(
    () => buildNeighborCirclesGeoJSON(spilloverResult?.affected_neighbors),
    [spilloverResult],
  )

  /* Spillover dashed lines */
  const spilloverLinesGeoJSON = useMemo(() => {
    if (!spilloverResult?.primary_zone || !spilloverResult?.affected_neighbors) return null
    return buildSpilloverLinesGeoJSON(
      spilloverResult.primary_zone,
      spilloverResult.affected_neighbors,
    )
  }, [spilloverResult])

  /* Heatmap points loaded statically */

  // ── Derived display values ────────────────────────────────────
  const primaryColor = predictionResult
    ? getPriorityColor(predictionResult.priority_tier)
    : '#eab308'

  // Build dynamic paint objects that embed primaryColor
  const zoneFillPaint  = { 'fill-color': primaryColor, 'fill-opacity': 0.13 }
  const zoneLinePaint  = { 'line-color': primaryColor, 'line-width': 2.5, 'line-opacity': 0.8, 'line-blur': 1 }

  const showHotspots = mapView === 'hotspots'
  const showHeatmap  = mapView === 'heatmap'

  return (
    <div style={{
      borderRadius: '12px', overflow: 'hidden',
      border: '1px solid #cbd5e1',
      height: '100%', width: '100%', position: 'relative',
      boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
    }}>
      <Map
        ref={mapRef}
        initialViewState={{ longitude: 77.5946, latitude: 12.9716, zoom: 12 }}
        mapStyle="https://basemaps.cartocdn.com/gl/positron-gl-style/style.json"
        style={{ width: '100%', height: '100%' }}
      >

        {/* ─────────────────────────────────────────────────────
            GEOGRAPHIC CIRCLE LAYERS (render below markers)
        ───────────────────────────────────────────────────── */}

        {/* Neighbor zone circles — fill then outline */}
        {neighborCirclesGeoJSON && (
          <Source id="neighbor-circles-source" type="geojson" data={neighborCirclesGeoJSON}>
            <Layer {...NEIGHBOR_FILL_LAYER}    />
            <Layer {...NEIGHBOR_OUTLINE_LAYER} />
          </Source>
        )}

        {/* Zone coverage circle — fill then outline */}
        {showHotspots && zoneCircleGeoJSON && (
          <Source id="zone-circle-source" type="geojson" data={zoneCircleGeoJSON}>
            <Layer {...ZONE_FILL_LAYER}    paint={zoneFillPaint} />
            <Layer {...ZONE_OUTLINE_LAYER} paint={zoneLinePaint} />
          </Source>
        )}

        {/* ─────────────────────────────────────────────────────
            SPILLOVER DASHED LINES
        ───────────────────────────────────────────────────── */}
        {showHotspots && spilloverLinesGeoJSON && (
          <Source id="spillover-lines-source" type="geojson" data={spilloverLinesGeoJSON}>
            <Layer {...SPILLOVER_LINE_LAYER} />
          </Source>
        )}

        {/* ─────────────────────────────────────────────────────
            HEATMAP LAYER
        ───────────────────────────────────────────────────── */}
        {showHeatmap && heatmapGeoJSON && (
          <Source id="heatmap-source" type="geojson" data={heatmapGeoJSON}>
            <Layer {...HEATMAP_LAYER} />
          </Source>
        )}

        {/* ─────────────────────────────────────────────────────
            HOTSPOT MARKERS (render above geographic circles)
        ───────────────────────────────────────────────────── */}
        {showHotspots && (
          <>
            {/* PRIMARY ZONE centroid marker */}
            {predictionResult && (
              <Marker
                longitude={predictionResult.lon}
                latitude={predictionResult.lat}
                anchor="center"
              >
                <div
                  onClick={() => onZoneClick(selectedZone)}
                  style={{
                    width: '52px', height: '52px', borderRadius: '50%',
                    background: primaryColor,
                    border: '3px solid #ffffff',
                    boxShadow: `0 0 0 6px ${primaryColor}40, 0 0 20px ${primaryColor}80`,
                    cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    transition: 'transform 0.2s ease',
                    zIndex: 10,
                  }}
                  onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.1)' }}
                  onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)' }}
                >
                  <div style={{ width: '16px', height: '16px', borderRadius: '50%', background: '#fff', opacity: 0.95 }} />
                </div>
              </Marker>
            )}

            {/* JUNCTION BREAKDOWN — diamond markers with animated glow halo */}
            {predictionResult?.junction_breakdown?.map((j, i) => (
              <Marker key={`jn-${i}`} longitude={j.lon} latitude={j.lat} anchor="center">
                <div
                  title={`${j.junction} — ${j.violations} violations`}
                  style={{ position: 'relative', width: '40px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <div style={{
                    position: 'absolute', width: '40px', height: '40px', borderRadius: '50%',
                    background: 'rgba(249,115,22,0.18)', border: '1px solid rgba(249,115,22,0.35)',
                    animation: 'pulseRing 2s ease infinite',
                  }} />
                  <div style={{
                    width: '20px', height: '20px', borderRadius: '4px',
                    background: '#f97316',
                    border: '2px solid #ffffff',
                    boxShadow: '0 3px 10px rgba(249,115,22,0.6)',
                    transform: 'rotate(45deg)',
                  }} />
                </div>
              </Marker>
            ))}

            {/* TOP PINCODE — diamond markers with subtle halo */}
            {predictionResult?.top_pincodes?.map((p, i) => {
              const col = getPcisColor(p.pcis)
              return (
                <Marker key={`pin-${i}`} longitude={p.lon} latitude={p.lat} anchor="center">
                  <div
                  title={`Pincode ${p.pincode} — Congestion Score ${p.pcis}`}
                    style={{ position: 'relative', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <div style={{
                      position: 'absolute', width: '34px', height: '34px', borderRadius: '50%',
                      background: `${col}22`, border: `1px solid ${col}50`,
                    }} />
                    <div style={{
                      width: '16px', height: '16px', borderRadius: '3px',
                      background: col,
                      border: '2px solid #fff',
                      boxShadow: `0 2px 8px ${col}70`,
                      transform: 'rotate(45deg)',
                    }} />
                  </div>
                </Marker>
              )
            })}

            {/* SPILLOVER NEIGHBOR — small centroid pin (geographic circle is the real area) */}
            {spilloverResult?.affected_neighbors?.map((n, i) => {
              const col = getPriorityColor(n.priority_tier)
              return (
                <Marker key={`sp-pin-${i}`} longitude={n.lon} latitude={n.lat} anchor="center">
                  <div
                    onMouseEnter={() => setHovered(n)}
                    onMouseLeave={() => setHovered(null)}
                    style={{
                      width: '22px', height: '22px', borderRadius: '50%',
                      background: col,
                      border: '2.5px solid #ffffff',
                      boxShadow: `0 2px 8px ${col}80`,
                      cursor: 'pointer',
                      transition: 'transform 0.15s ease',
                    }}
                    onMouseEnter={e => { setHovered(n); e.currentTarget.style.transform = 'scale(1.25)' }}
                    onMouseLeave={e => { setHovered(null); e.currentTarget.style.transform = 'scale(1)' }}
                  />
                </Marker>
              )
            })}
          </>
        )}

        {/* ─────────────────────────────────────────────────────
            POPUPS
        ───────────────────────────────────────────────────── */}

        {/* Hovered neighbor popup */}
        {showHotspots && hoveredNeighbor && (
          <Popup
            longitude={hoveredNeighbor.lon}
            latitude={hoveredNeighbor.lat}
            anchor="bottom"
            closeButton={false}
            offset={22}
          >
            <div style={{
              fontSize: '12px', fontFamily: 'sans-serif',
              background: '#1e293b', color: '#f1f5f9',
              padding: '10px 12px', minWidth: '150px', borderRadius: '8px',
              boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
            }}>
              <p style={{ fontWeight: 700, marginBottom: '5px', color: '#f97316' }}>
                {hoveredNeighbor.zone}
              </p>
              <p style={{ color: '#94a3b8', marginBottom: '2px' }}>
                <span style={{ fontWeight: 600, color: '#f1f5f9' }}>Distance: </span>
                {hoveredNeighbor.distance_km} km away
              </p>
              <p style={{ color: '#94a3b8', marginBottom: '2px' }}>
                <span style={{ fontWeight: 600, color: '#f1f5f9' }}>Congestion Score: </span>
                {hoveredNeighbor.pcis}
              </p>
              <p style={{ color: '#94a3b8' }}>
                <span style={{ fontWeight: 600, color: '#f1f5f9' }}>Tier: </span>
                {hoveredNeighbor.priority_tier}
              </p>
            </div>
          </Popup>
        )}
 
        {/* Primary zone popup */}
        {showHotspots && predictionResult && (
          <Popup
            longitude={predictionResult.lon}
            latitude={predictionResult.lat}
            anchor="top"
            closeButton={false}
            offset={35}
          >
            <div style={{
              fontSize: '12px', fontFamily: 'sans-serif',
              background: '#1e293b', color: '#f1f5f9',
              padding: '10px 12px', minWidth: '180px', borderRadius: '8px',
              boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
            }}>
              <p style={{ fontWeight: 700, borderBottom: '1px solid #334155', paddingBottom: '5px', marginBottom: '6px', color: primaryColor }}>
                {predictionResult.zone}
              </p>
              <p style={{ color: '#94a3b8', marginBottom: '3px' }}>
                <span style={{ fontWeight: 600, color: '#f1f5f9' }}>Predicted: </span>
                {predictionResult.predicted_violations} violations
              </p>
              <p style={{ color: '#94a3b8', marginBottom: '3px' }}>
                <span style={{ fontWeight: 600, color: '#f1f5f9' }}>Congestion Score: </span>
                {predictionResult.pcis}
              </p>
              <p style={{ color: '#94a3b8', marginBottom: '3px' }}>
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

        {/* ── JUNCTION HOTSPOT POPUP ─────────────────────────────
        {selectedJunction && (
          <Popup
            longitude={selectedJunction.lon}
            latitude={selectedJunction.lat}
            anchor="top"
            closeButton={true}
            onClose={() => setSelectedJunction(null)}
            offset={14}
          >
            <div style={{
              fontSize: '12px', fontFamily: 'sans-serif',
              background: '#1f2937', color: '#f1f5f9',
              padding: '10px 12px', minWidth: '175px', borderRadius: '8px',
              display: 'flex', flexDirection: 'column', gap: '6px'
            }}>
              <p style={{ fontWeight: 700, borderBottom: '1px solid #374151', paddingBottom: '5px', margin: 0, color: '#f97316' }}>
                {selectedJunction.junction}
              </p>
              <p style={{ color: '#9ca3af', margin: 0 }}>
                <span style={{ fontWeight: 600, color: '#f1f5f9' }}>Violations: </span>
                {selectedJunction.violations}
              </p>
              <button
                onClick={() => handleDispatchTrigger('junction', selectedJunction)}
                style={{
                  background: 'linear-gradient(135deg,#ef4444,#dc2626)',
                  border: 'none',
                  borderRadius: '4px',
                  color: '#fff',
                  fontSize: '10px',
                  fontWeight: 700,
                  padding: '6px 8px',
                  cursor: 'pointer',
                  marginTop: '4px',
                }}
              >
                Dispatch Enforcement
              </button>
            </div>
          </Popup>
        )} */}

        {/* ── PINCODE POPUP ───────────────────────────────────── */}
        {/* {selectedPincode && (
          <Popup
            longitude={selectedPincode.lon}
            latitude={selectedPincode.lat}
            anchor="top"
            closeButton={true}
            onClose={() => setSelectedPincode(null)}
            offset={14}
          >
            <div style={{
              fontSize: '12px', fontFamily: 'sans-serif',
              background: '#1f2937', color: '#f1f5f9',
              padding: '10px 12px', minWidth: '175px', borderRadius: '8px',
              display: 'flex', flexDirection: 'column', gap: '6px'
            }}>
              <p style={{ fontWeight: 700, borderBottom: '1px solid #374151', paddingBottom: '5px', margin: 0, color: getPcisColor(selectedPincode.pcis) }}>
                Pincode {selectedPincode.pincode}
              </p>
              <p style={{ color: '#9ca3af', margin: 0 }}>
                <span style={{ fontWeight: 600, color: '#f1f5f9' }}>PCIS: </span>
                {selectedPincode.pcis}
              </p>
              <p style={{ color: '#9ca3af', margin: 0 }}>
                <span style={{ fontWeight: 600, color: '#f1f5f9' }}>Avg Severity: </span>
                {selectedPincode.avg_severity}
              </p>
              <button
                onClick={() => handleDispatchTrigger('pincode', selectedPincode)}
                style={{
                  background: 'linear-gradient(135deg,#ef4444,#dc2626)',
                  border: 'none',
                  borderRadius: '4px',
                  color: '#fff',
                  fontSize: '10px',
                  fontWeight: 700,
                  padding: '6px 8px',
                  cursor: 'pointer',
                  marginTop: '4px',
                }}
              >
                Dispatch Enforcement
              </button>
            </div>
          </Popup>
        )} */}
      </Map>

      {/* MAP VIEW SELECTOR */}
      <div style={{ position: 'absolute', top: '12px', right: '12px', zIndex: 20 }}>
        <MapViewSelector mapView={mapView} onMapViewChange={onMapViewChange} />
      </div>

      {/* LEGEND */}
      <MapLegend mapView={mapView} />

      {/* PULSE ANIMATION */}
      <style>{`
        @keyframes pulseRing {
          0%   { transform: scale(0.85); opacity: 0.9; }
          50%  { transform: scale(1.15); opacity: 0.35; }
          100% { transform: scale(0.85); opacity: 0.9; }
        }
      `}</style>

      {/* EMPTY STATE */}
      {!predictionResult && (
        <div style={{
          position: 'absolute', inset: 0, display: 'flex',
          alignItems: 'center', justifyContent: 'center',
          pointerEvents: 'none',
        }}>
          <div style={{
            background: 'rgba(255,255,255,0.9)', backdropFilter: 'blur(12px)',
            border: '1px solid rgba(0,0,0,0.10)',
            borderRadius: '14px', padding: '20px 28px',
            textAlign: 'center',
            boxShadow: '0 8px 30px rgba(0,0,0,0.12)',
          }}>
            <p style={{ color: '#1e293b', fontWeight: 700, fontSize: '15px', marginBottom: '6px' }}>
              Select a Zone to Analyse
            </p>
            <p style={{ color: '#64748b', fontSize: '12px' }}>
              Use the panel on the left to choose a police station and time
            </p>
          </div>
        </div>
      )}

      {/* ── DISPATCH MODAL ─────────────────────────────────────── */}
      {/* {dispatchModalOpen && dispatchModalProps && (
        <DispatchModal
          isOpen={dispatchModalOpen}
          {...dispatchModalProps}
          onConfirm={handleDispatchConfirm}
          onClose={() => setDispatchModalOpen(false)}
        />
      )} */}

      {/* ── TOAST NOTIFICATION ─────────────────────────────────── */}
      {/* {toastMsg && (
        <div style={{
          position: 'absolute', bottom: '32px', left: '50%', transform: 'translateX(-50%)',
          zIndex: 200,
          background: 'linear-gradient(135deg,#166534,#15803d)',
          color: '#dcfce7', fontSize: '13px', fontWeight: 600,
          padding: '12px 24px', borderRadius: '12px',
          boxShadow: '0 8px 30px rgba(0,0,0,0.4)',
          display: 'flex', alignItems: 'center', gap: '8px',
          animation: 'mapToastFadeIn 0.3s ease',
        }}>
          <span>✅</span> {toastMsg}
        </div>
      )} */}

      {/* <style>{`
        @keyframes mapToastFadeIn {
          from { opacity: 0; transform: translateY(8px) translateX(-50%); }
          to { opacity: 1; transform: translateY(0) translateX(-50%); }
        }
      `}</style> */}
    </div>
  )
}