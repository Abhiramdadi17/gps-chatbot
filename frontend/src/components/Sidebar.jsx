import { NavLink } from 'react-router-dom'

const NAV = [
  {
    to: '/dashboard',
    label: 'Dashboard',
    icon: (
      <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
        <rect x="3" y="3" width="8" height="8" rx="2"/>
        <rect x="13" y="3" width="8" height="8" rx="2"/>
        <rect x="3" y="13" width="8" height="8" rx="2"/>
        <rect x="13" y="13" width="8" height="8" rx="2"/>
      </svg>
    ),
  },
  {
    to: '/explorer',
    label: 'Explorer',
    icon: (
      <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9"/>
        <path d="M12 2a14.5 14.5 0 0 0 0 20M12 2a14.5 14.5 0 0 1 0 20M2 12h20"/>
      </svg>
    ),
  },
  {
    to: '/chat',
    label: 'AI Chat',
    icon: (
      <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
      </svg>
    ),
  },
]

export default function Sidebar() {
  return (
    <aside style={{
      width: 230,
      flexShrink: 0,
      display: 'flex',
      flexDirection: 'column',
      background: 'var(--surface)',
      borderRight: '1px solid var(--border)',
      height: '100vh',
    }}>

      {/* Logo */}
      <div style={{ padding: '24px 20px 20px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10,
            background: 'linear-gradient(135deg, #6366f1, #06b6d4)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 18, flexShrink: 0,
            boxShadow: '0 0 16px rgba(99,102,241,0.35)',
          }}>
            🌍
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text)', letterSpacing: '-0.3px' }}>GeoLife</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>GPS Analytics</div>
          </div>
        </div>
      </div>

      {/* Nav section label */}
      <div style={{ padding: '20px 20px 8px' }}>
        <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-dim)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          Navigation
        </span>
      </div>

      {/* Nav links */}
      <nav style={{ flex: 1, padding: '0 10px' }}>
        {NAV.map(({ to, label, icon }) => (
          <NavLink
            key={to}
            to={to}
            style={({ isActive }) => ({
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '10px 12px',
              borderRadius: 10,
              fontSize: 13.5,
              fontWeight: 500,
              textDecoration: 'none',
              marginBottom: 3,
              transition: 'all 0.15s',
              background: isActive
                ? 'linear-gradient(135deg, rgba(99,102,241,0.22), rgba(6,182,212,0.1))'
                : 'transparent',
              color: isActive ? '#a5b4fc' : 'var(--text-muted)',
              border: isActive ? '1px solid rgba(99,102,241,0.3)' : '1px solid transparent',
            })}
            onMouseEnter={e => {
              const el = e.currentTarget
              if (!el.style.background.includes('gradient'))
                el.style.background = 'rgba(255,255,255,0.04)'
            }}
            onMouseLeave={e => {
              const el = e.currentTarget
              if (!el.style.background.includes('gradient'))
                el.style.background = 'transparent'
            }}
          >
            {icon}
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Footer */}
      <div style={{
        padding: '16px 20px',
        borderTop: '1px solid var(--border)',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{
            width: 7, height: 7, borderRadius: '50%',
            background: '#22c55e',
            boxShadow: '0 0 6px #22c55e',
          }} />
          <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>Live Data</span>
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>182 users · Beijing 2007–12</div>
        <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>18,670 trajectories</div>
      </div>
    </aside>
  )
}
