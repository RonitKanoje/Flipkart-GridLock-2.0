import { useState, useEffect, useCallback, useMemo } from 'react'
import { useTheme } from '../ThemeContext'
import Navbar from '../components/Navbar'
import KPICards from '../components/KPICards'
import MapView from '../components/MapView'
import MapFilterPanel from '../components/MapFilterPanel'
import HotspotList from '../components/HotspotList'
import VisualsPage from '../components/VisualsPage'
import EnforcementSimulator from '../components/EnforcementSimulator'
import SpilloverPanel from '../components/SpilloverPanel'
import LiveAlerts from '../components/LiveAlerts'
import ActivityPage from '../components/ActivityPage'
import CameraMonitor from '../components/CameraMonitor'
import { getSummary, getZones, predict, spillover, getHistorical, getHeatmapData } from '../services/api'

export default function Dashboard({ onLogout }) {
  const { theme } = useTheme()

  // ── Global app data ─────────────────────────────────────────
  const [summary, setSummary]   = useState(null)
  const [zones, setZones]       = useState([])
  const [heatmapData, setHeatmapData] = useState(null)
  const [activePage, setActivePage] = useState('overview')
  const [loadError, setLoadError]   = useState(null)
  const [mapView, setMapView] = useState('hotspots')

  // ── Zone / datetime selection ───────────────────────────────
  const [selectedZone, setSelectedZone]         = useState('')
  const [selectedDatetime, setSelectedDatetime] = useState(() => {
    const now = new Date()
    now.setMinutes(0, 0, 0)
    return now.toISOString().slice(0, 16)   // "YYYY-MM-DDTHH:MM"
  })

  // ── Prediction data ─────────────────────────────────────────
  const [predResult, setPredResult]       = useState(null)
  const [spilloverResult, setSpillover]   = useState(null)
  const [historicalResult, setHistorical] = useState(null)
  const [predLoading, setPredLoading]     = useState(false)
  const [predError, setPredError]         = useState(null)

  // ── Bootstrap: summary + zones ─────────────────────────────
  const loadData = useCallback(() => {
    setLoadError(null)
    setSummary(null)
    setZones([])
    setHeatmapData(null)
    
    // Load critical data FIRST (fast)
    Promise.all([
      getSummary(),
      getZones(),
    ])
      .then(([summaryData, zonesData]) => {
        setSummary(summaryData)
        setZones(zonesData.zones || [])
        setLoadError(null)
        
        // Load heatmap AFTER (lazy load, don't block rendering)
        getHeatmapData()
          .then(heatmap => setHeatmapData(heatmap))
          .catch(err => console.warn('Heatmap load failed:', err))
      })
      .catch(err => {
        console.error('Bootstrap failed:', err)
        setLoadError(err.message || 'Could not connect to backend')
      })
  }, [])

  useEffect(() => { loadData() }, [loadData])

  // ── Build static heatmap GeoJSON ────────────────────────────
  const heatmapGeoJSON = useMemo(() => {
    if (!heatmapData || !heatmapData.points) return null
    const points = heatmapData.points
    const len = points.length
    const features = new Array(len)
    for (let i = 0; i < len; i++) {
      const pt = points[i]
      features[i] = {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [pt[1], pt[0]] },
        properties: { weight: pt[2] || 1 }
      }
    }
    return { type: 'FeatureCollection', features }
  }, [heatmapData])

  // ── Run prediction when zone + datetime are selected ────────
  const runAnalysis = useCallback(async (zone, datetimeStr) => {
    if (!zone || !datetimeStr) return
    setPredLoading(true)
    setPredError(null)
    try {
      const dtStr = datetimeStr.length === 16 ? datetimeStr + ':00' : datetimeStr
      const hour  = new Date(datetimeStr).getHours()

      const [predData, spillData, histData] = await Promise.all([
        predict(zone, dtStr),
        spillover(zone, dtStr),
        getHistorical(zone, hour),
      ])
      setPredResult(predData)
      setSpillover(spillData)
      setHistorical(histData)
    } catch (err) {
      console.error('Analysis error:', err)
      setPredError(err.message)
    } finally {
      setPredLoading(false)
    }
  }, [])

  // ── Handle zone/datetime changes from filter panel ──────────
  const handleAnalyse = useCallback((zone, datetimeStr) => {
    setSelectedZone(zone)
    setSelectedDatetime(datetimeStr)
    runAnalysis(zone, datetimeStr)
  }, [runAnalysis])

  // ── Map click / Alert click: select zone, re-run ───────────
  const handleMapZoneClick = useCallback((zone) => {
    setSelectedZone(zone)
    runAnalysis(zone, selectedDatetime)
    setActivePage('overview')
  }, [selectedDatetime, runAnalysis])

  // ── Loading / error screen ──────────────────────────────────
  const initialLoading = !loadError && (!summary || zones.length === 0 || !heatmapData)
  if (initialLoading) return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      height: '100vh', flexDirection: 'column', gap: '16px',
      background: theme.pageBg, color: theme.textPrimary,
    }}>
      <div style={{
        width: '40px', height: '40px', borderRadius: '50%',
        border: `3px solid rgba(239,68,68,0.2)`,
        borderTopColor: '#ef4444',
        animation: 'spin 0.8s linear infinite',
      }} />
      <span style={{ fontSize: '16px', fontWeight: 500 }}>
        Loading Bengaluru Traffic Intelligence…
      </span>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </div>
  )

  // ── Error screen ─────────────────────────────────────────────
  if (loadError) return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      height: '100vh', flexDirection: 'column', gap: '20px',
      background: theme.pageBg, color: theme.textPrimary,
    }}>
      <div style={{ fontSize: '48px' }}>⚠️</div>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '20px', fontWeight: 700, marginBottom: '8px' }}>
          Cannot connect to backend
        </div>
        <div style={{
          fontSize: '13px', color: 'rgba(255,255,255,0.5)',
          maxWidth: '420px', lineHeight: 1.6,
        }}>
          Make sure the FastAPI server is running on <code style={{ color: '#ef4444' }}>http://localhost:8000</code>.<br />
          Start it with: <code style={{ color: '#f59e0b' }}>uvicorn main:app --reload</code> inside the BackEnd folder.
        </div>
      </div>
      <div style={{
        fontSize: '12px', color: 'rgba(255,255,255,0.3)',
        background: 'rgba(255,0,0,0.07)', padding: '8px 16px',
        borderRadius: '8px', maxWidth: '480px', wordBreak: 'break-all',
      }}>
        {loadError}
      </div>
      <button
        onClick={loadData}
        style={{
          padding: '10px 28px', borderRadius: '8px', border: 'none', cursor: 'pointer',
          background: '#ef4444', color: '#fff', fontWeight: 600, fontSize: '14px',
          marginTop: '8px',
        }}
      >
        🔄 Retry Connection
      </button>
    </div>
  )

  return (
    <div style={{
      minHeight: '100vh',
      background: theme.pageBg,
      color: theme.textPrimary,
      transition: 'background 0.3s ease, color 0.3s ease',
    }}>
      <Navbar activePage={activePage} onPageChange={setActivePage} onLogout={onLogout} />

      {/* ── OVERVIEW ──────────────────────────────────────────── */}
      {activePage === 'overview' && (
        <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Row: filter panel + map */}
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
            <div style={{ flex: '0 0 min(300px, 26%)', minWidth: '240px' }}>
              <MapFilterPanel
                zones={zones}
                selectedZone={selectedZone}
                selectedDatetime={selectedDatetime}
                onAnalyse={handleAnalyse}
                predLoading={predLoading}
                isHeatmapMode={mapView === 'heatmap'}
              />
            </div>
            <div style={{ flex: '1 1 0', minWidth: '300px', height: '580px' }}>
              <MapView
                predictionResult={predResult}
                spilloverResult={spilloverResult}
                onZoneClick={handleMapZoneClick}
                selectedZone={selectedZone}
                heatmapGeoJSON={heatmapGeoJSON}
                mapView={mapView}
                onMapViewChange={setMapView}
              />
            </div>
          </div>

          {/* Prediction error */}
          {predError && (
            <div style={{
              padding: '12px 16px', borderRadius: '10px',
              background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
              color: '#fca5a5', fontSize: '13px',
            }}>
              ⚠ Analysis failed: {predError}
            </div>
          )}

          {/* Top Pincodes — first */}
          {predResult && (
            <HotspotList
              predictionResult={predResult}
              selectedZone={selectedZone}
            />
          )}

          {/* Spillover panel — below pincodes */}
          {spilloverResult && (
            <SpilloverPanel spilloverResult={spilloverResult} />
          )}

          {/* KPI cards — always visible */}
          <KPICards summary={summary} />
        </div>
      )}

      {/* ── VISUALS ───────────────────────────────────────────── */}
      {activePage === 'visuals' && (
        <VisualsPage
          historicalResult={historicalResult}
          predictionResult={predResult}
          selectedZone={selectedZone}
        />
      )}

      {/* ── ENFORCEMENT SIMULATOR ────────────────────────────── */}
      {activePage === 'simulator' && (
        <div style={{ padding: '16px' }}>
          <EnforcementSimulator
            predictionResult={predResult}
            selectedZone={selectedZone}
            selectedDatetime={selectedDatetime}
          />
        </div>
      )}

      {/* ── LIVE ALERTS ───────────────────────────────────────── */}
      {activePage === 'alerts' && (
        <div style={{ padding: '16px' }}>
          <LiveAlerts onZoneClick={handleMapZoneClick} />
        </div>
      )}

      {/* ── ACTIVITY REVIEW ───────────────────────────────────── */}
      {activePage === 'activity' && (
        <div style={{ padding: '16px' }}>
          <ActivityPage />
        </div>
      )}

      {/* ── CAMERA DETECTION ──────────────────────────────────── */}
      {activePage === 'cameras' && (
        <div style={{ padding: '16px' }}>
          <CameraMonitor />
        </div>
      )}
    </div>
  )
}
