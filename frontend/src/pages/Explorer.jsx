import { useEffect, useState } from 'react'
import { MapContainer, TileLayer, Polyline, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { api } from '../api'

const MODE_COLORS = {
  walk:   '#22c55e',
  bike:   '#f97316',
  bus:    '#3b82f6',
  car:    '#ef4444',
  taxi:   '#a855f7',
  train:  '#6366f1',
  subway: '#06b6d4',
}

const USERS = Array.from({ length: 182 }, (_, i) => i)

function MapFitter({ bbox }) {
  const map = useMap()
  useEffect(() => {
    if (bbox) map.fitBounds([[bbox.min_lat, bbox.min_lon], [bbox.max_lat, bbox.max_lon]], { padding: [28, 28] })
  }, [bbox, map])
  return null
}

function fmtDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function ModeBadge({ mode }) {
  if (!mode) return <span style={{ color: 'var(--text-dim)' }}>—</span>
  const color = MODE_COLORS[mode] ?? '#6366f1'
  return (
    <span style={{
      padding: '2px 8px',
      borderRadius: 99,
      fontSize: 11,
      fontWeight: 600,
      background: `${color}18`,
      color,
      border: `1px solid ${color}35`,
      letterSpacing: '0.02em',
    }}>
      {mode}
    </span>
  )
}

function InfoPill({ label, value }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column',
      padding: '10px 16px',
      background: 'var(--surface-2)',
      border: '1px solid var(--border)',
      borderRadius: 10,
      minWidth: 90,
    }}>
      <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 3 }}>{label}</span>
      <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>{value}</span>
    </div>
  )
}

export default function Explorer() {
  const [userId,       setUserId]  = useState('')
  const [trajs,        setTrajs]   = useState([])
  const [selected,     setSelected] = useState(null)
  const [points,       setPoints]  = useState(null)
  const [loadingTrajs, setLT]      = useState(false)
  const [loadingPts,   setLP]      = useState(false)

  function loadUser(uid) {
    setUserId(uid); setTrajs([]); setSelected(null); setPoints(null)
    if (uid === '') return
    setLT(true)
    api.trajectories(uid).then(d => { setTrajs(d); setLT(false) }).catch(() => setLT(false))
  }

  function loadPoints(traj) {
    if (selected?.id === traj.id) return
    setSelected(traj); setPoints(null); setLP(true)
    api.trajectoryPoints(traj.id).then(d => { setPoints(d); setLP(false) }).catch(() => setLP(false))
  }

  const polyline  = points?.sampled_points ?? []
  const lineColor = MODE_COLORS[selected?.transport_mode] ?? '#6366f1'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: '32px 36px', gap: 20, overflow: 'hidden' }}>

      {/* Header */}
      <div className="fade-up">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <div style={{ width: 4, height: 22, borderRadius: 2, background: 'linear-gradient(to bottom, #06b6d4, #6366f1)' }} />
          <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.5px' }}>Explorer</h1>
        </div>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', marginLeft: 14 }}>
          Select a user to explore their GPS trajectories on the map
        </p>
      </div>

      {/* Controls row */}
      <div className="fade-up" style={{ animationDelay: '60ms', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative' }}>
          <select
            value={userId}
            onChange={e => loadUser(e.target.value)}
            style={{
              padding: '9px 36px 9px 14px',
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 500,
              color: 'var(--text)',
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              cursor: 'pointer',
              outline: 'none',
              appearance: 'none',
              transition: 'border-color .2s',
            }}
            onFocus={e => e.target.style.borderColor = 'var(--primary)'}
            onBlur={e => e.target.style.borderColor = 'var(--border)'}
          >
            <option value="">Select a user…</option>
            {USERS.map(u => <option key={u} value={u}>User {u}</option>)}
          </select>
          <svg style={{ position: 'absolute', right: 11, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }}
            width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <polyline points="6 9 12 15 18 9"/>
          </svg>
        </div>

        {trajs.length > 0 && (
          <span style={{ fontSize: 12, color: 'var(--text-muted)', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '5px 10px' }}>
            {trajs.length} trajectories
          </span>
        )}

        {selected && (
          <>
            <InfoPill label="Date"     value={fmtDate(selected.start_time)} />
            <InfoPill label="Distance" value={`${selected.total_distance_km?.toFixed(1)} km`} />
            <InfoPill label="Duration" value={`${Math.round(selected.duration_minutes)} min`} />
            <InfoPill label="Speed"    value={`${selected.avg_speed_kmh?.toFixed(1)} km/h`} />
            {selected.transport_mode && <ModeBadge mode={selected.transport_mode} />}
          </>
        )}
      </div>

      {/* Main content */}
      <div className="fade-up" style={{ animationDelay: '120ms', display: 'flex', gap: 16, flex: 1, minHeight: 0 }}>

        {/* Trajectory list */}
        <div style={{
          width: 440, flexShrink: 0, display: 'flex', flexDirection: 'column',
          background: 'var(--surface)', border: '1px solid var(--border)',
          borderRadius: 'var(--radius)', overflow: 'hidden',
        }}>
          {loadingTrajs ? (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, padding: 16 }}>
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="skeleton" style={{ height: 36, borderRadius: 8 }} />
              ))}
            </div>
          ) : trajs.length === 0 ? (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, color: 'var(--text-muted)' }}>
              <svg width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.2" viewBox="0 0 24 24" style={{ opacity: 0.3 }}>
                <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
              </svg>
              <span style={{ fontSize: 13 }}>{userId ? 'No trajectories found' : 'Select a user to begin'}</span>
            </div>
          ) : (
            <div style={{ overflowY: 'auto', flex: 1 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead style={{ position: 'sticky', top: 0, background: 'var(--surface)', zIndex: 1 }}>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    {['Date', 'Day', 'Mode', 'km', 'min', 'km/h'].map(h => (
                      <th key={h} style={{ padding: '10px 12px', textAlign: 'left', fontWeight: 600, fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {trajs.map(t => {
                    const isActive = selected?.id === t.id
                    return (
                      <tr
                        key={t.id}
                        onClick={() => loadPoints(t)}
                        style={{
                          borderBottom: '1px solid rgba(255,255,255,0.03)',
                          background: isActive ? 'rgba(99,102,241,0.1)' : 'transparent',
                          cursor: 'pointer',
                          transition: 'background 0.12s',
                        }}
                        onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = 'rgba(255,255,255,0.03)' }}
                        onMouseLeave={e => { e.currentTarget.style.background = isActive ? 'rgba(99,102,241,0.1)' : 'transparent' }}
                      >
                        <td style={{ padding: '9px 12px', color: isActive ? '#a5b4fc' : '#cbd5e1', whiteSpace: 'nowrap' }}>
                          {fmtDate(t.start_time)}
                        </td>
                        <td style={{ padding: '9px 12px', color: 'var(--text-muted)', fontSize: 11 }}>
                          {t.day_of_week?.slice(0, 3)}
                        </td>
                        <td style={{ padding: '9px 12px' }}>
                          <ModeBadge mode={t.transport_mode} />
                        </td>
                        <td style={{ padding: '9px 12px', color: 'var(--text-muted)' }}>{t.total_distance_km?.toFixed(1)}</td>
                        <td style={{ padding: '9px 12px', color: 'var(--text-muted)' }}>{Math.round(t.duration_minutes)}</td>
                        <td style={{ padding: '9px 12px', color: 'var(--text-muted)' }}>{t.avg_speed_kmh?.toFixed(1)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Map */}
        <div style={{
          flex: 1, borderRadius: 'var(--radius)', overflow: 'hidden',
          border: '1px solid var(--border)',
          position: 'relative',
        }}>
          {!selected ? (
            <div style={{
              height: '100%', display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: 14,
              background: 'var(--surface)',
            }}>
              <div style={{
                width: 56, height: 56, borderRadius: 16,
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <svg width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24" style={{ color: 'var(--text-muted)' }}>
                  <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/>
                  <circle cx="12" cy="9" r="2.5"/>
                </svg>
              </div>
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Click a trajectory to view on map</span>
            </div>
          ) : loadingPts ? (
            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--surface)', gap: 10, color: 'var(--text-muted)', fontSize: 13 }}>
              <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" style={{ animation: 'spin 1s linear infinite' }}>
                <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
              </svg>
              Loading map…
            </div>
          ) : (
            <MapContainer center={[39.9, 116.4]} zoom={11} style={{ height: '100%', width: '100%' }}>
              <TileLayer
                url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                attribution='&copy; <a href="https://carto.com/">CARTO</a>'
                maxZoom={19}
              />
              {polyline.length > 0 && (
                <>
                  <Polyline positions={polyline} color={lineColor} weight={3.5} opacity={0.92} />
                  <MapFitter bbox={points?.bbox} />
                </>
              )}
            </MapContainer>
          )}
        </div>

      </div>
    </div>
  )
}
