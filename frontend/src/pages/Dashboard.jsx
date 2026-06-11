import { useEffect, useState } from 'react'
import {
  PieChart, Pie, Cell, Tooltip, Legend,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer,
} from 'recharts'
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

const TOOLTIP_STYLE = {
  background: '#141926',
  border: '1px solid rgba(255,255,255,0.09)',
  borderRadius: 10,
  color: '#e2e8f0',
  fontSize: 12,
  boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
}

const STAT_META = [
  {
    label: 'Total Users',
    key: 'total_users',
    suffix: '',
    icon: (
      <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
        <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
      </svg>
    ),
    color: '#6366f1',
  },
  {
    label: 'Trajectories',
    key: 'total_trajectories',
    suffix: '',
    icon: (
      <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
      </svg>
    ),
    color: '#06b6d4',
  },
  {
    label: 'Total Distance',
    key: 'total_distance_km',
    suffix: 'km',
    icon: (
      <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9"/><path d="M12 2a14.5 14.5 0 0 0 0 20M12 2a14.5 14.5 0 0 1 0 20M2 12h20"/>
      </svg>
    ),
    color: '#f97316',
  },
  {
    label: 'Hours Tracked',
    key: 'total_hours',
    suffix: 'h',
    icon: (
      <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
      </svg>
    ),
    color: '#a855f7',
  },
]

function StatCard({ label, value, suffix, icon, color, delay = 0 }) {
  return (
    <div className="fade-up" style={{
      animationDelay: `${delay}ms`,
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius)',
      padding: '20px 22px',
      position: 'relative',
      overflow: 'hidden',
      transition: 'border-color .2s, transform .2s',
    }}
      onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--border-hover)'; e.currentTarget.style.transform = 'translateY(-2px)' }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.transform = 'translateY(0)' }}
    >
      {/* Ambient glow */}
      <div style={{
        position: 'absolute', top: -30, right: -30,
        width: 100, height: 100, borderRadius: '50%',
        background: color, opacity: 0.07, filter: 'blur(28px)',
        pointerEvents: 'none',
      }} />

      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14 }}>
        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
          {label}
        </span>
        <div style={{
          width: 32, height: 32, borderRadius: 9,
          background: `${color}1a`,
          border: `1px solid ${color}33`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color,
        }}>
          {icon}
        </div>
      </div>

      <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--text)', letterSpacing: '-1px', lineHeight: 1 }}>
        {value != null
          ? Number(value).toLocaleString(undefined, { maximumFractionDigits: 0 })
          : <span className="skeleton" style={{ width: 90, height: 28, display: 'inline-block' }} />
        }
        {value != null && suffix && (
          <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-muted)', marginLeft: 5 }}>{suffix}</span>
        )}
      </div>
    </div>
  )
}

function ChartCard({ title, children, loading, delay = 0 }) {
  return (
    <div className="fade-up" style={{
      animationDelay: `${delay}ms`,
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius)',
      padding: '20px 22px',
      transition: 'border-color .2s',
    }}
      onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--border-hover)'}
      onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}
    >
      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', marginBottom: 18 }}>{title}</div>
      {loading ? (
        <div style={{ height: 220, display: 'flex', flexDirection: 'column', gap: 10, justifyContent: 'flex-end' }}>
          {[80, 55, 70, 45, 65, 40, 75].map((h, i) => (
            <div key={i} className="skeleton" style={{ height: 8, width: `${h}%`, borderRadius: 4 }} />
          ))}
        </div>
      ) : children}
    </div>
  )
}

export default function Dashboard() {
  const [overview, setOverview] = useState(null)
  const [modes,    setModes]    = useState(null)
  const [daily,    setDaily]    = useState(null)
  const [topUsers, setTopUsers] = useState(null)

  useEffect(() => {
    Promise.all([
      api.overview(),
      api.transportModes(),
      api.dailyPattern(),
      api.topUsers('distance', 10),
    ]).then(([ov, md, dp, tu]) => {
      setOverview(ov); setModes(md); setDaily(dp); setTopUsers(tu)
    }).catch(console.error)
  }, [])

  const modeData = modes ? Object.entries(modes.counts).map(([name, value]) => ({ name, value })) : []
  const topData  = topUsers ? topUsers.map(u => ({ name: `#${u.user_id}`, km: Math.round(u.total_distance_km) })).reverse() : []

  return (
    <div style={{ height: '100%', overflowY: 'auto', padding: '32px 36px' }}>

      {/* Header */}
      <div className="fade-up" style={{ marginBottom: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <div style={{
            width: 4, height: 22, borderRadius: 2,
            background: 'linear-gradient(to bottom, #6366f1, #06b6d4)',
          }} />
          <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.5px' }}>Dashboard</h1>
        </div>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', marginLeft: 14 }}>
          GeoLife GPS Trajectories · Beijing 2007–2012
        </p>
      </div>

      {/* Stat cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 20 }}>
        {STAT_META.map((m, i) => (
          <StatCard key={m.key} {...m} value={overview?.[m.key]} delay={i * 60} />
        ))}
      </div>

      {/* Charts */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>

        <ChartCard title="Transport Mode Distribution" loading={!modes} delay={240}>
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie data={modeData} cx="50%" cy="50%" innerRadius={58} outerRadius={88}
                dataKey="value" paddingAngle={3}>
                {modeData.map(d => <Cell key={d.name} fill={MODE_COLORS[d.name] ?? '#6366f1'} />)}
              </Pie>
              <Tooltip contentStyle={TOOLTIP_STYLE}
                formatter={(v, name) => [`${v.toLocaleString()} trips`, name]} />
              <Legend iconType="circle" iconSize={7}
                wrapperStyle={{ fontSize: 11, color: 'var(--text-muted)' }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Avg Distance by Day of Week" loading={!daily} delay={300}>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={daily} margin={{ top: 4, right: 4, left: -22, bottom: 0 }}>
              <defs>
                <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" />
                  <stop offset="100%" stopColor="#4f46e5" stopOpacity={0.7} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
              <XAxis dataKey="day" tickFormatter={d => d.slice(0, 3)}
                tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={TOOLTIP_STYLE}
                formatter={v => [`${v} km`, 'avg distance']}
                cursor={{ fill: 'rgba(99,102,241,0.07)' }} />
              <Bar dataKey="avg_distance_km" fill="url(#barGrad)" radius={[5, 5, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Top 10 Users by Distance" loading={!topUsers} delay={360}>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={topData} layout="vertical" margin={{ top: 0, right: 8, left: 4, bottom: 0 }}>
              <defs>
                <linearGradient id="barGradH" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#f97316" stopOpacity={0.8} />
                  <stop offset="100%" stopColor="#fb923c" />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" horizontal={false} />
              <XAxis type="number" tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
                axisLine={false} tickLine={false} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
              <YAxis type="category" dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
                axisLine={false} tickLine={false} width={28} />
              <Tooltip contentStyle={TOOLTIP_STYLE}
                formatter={v => [`${v.toLocaleString()} km`, 'distance']}
                cursor={{ fill: 'rgba(249,115,22,0.07)' }} />
              <Bar dataKey="km" fill="url(#barGradH)" radius={[0, 5, 5, 0]} maxBarSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

      </div>
    </div>
  )
}
