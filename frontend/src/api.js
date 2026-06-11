const BASE_URL = 'http://localhost:8000'

async function apiFetch(path, options = {}) {
  let res
  try {
    res = await fetch(`${BASE_URL}${path}`, options)
  } catch {
    throw new Error('NETWORK_DOWN')
  }
  if (!res.ok) {
    let detail = res.statusText
    try { const body = await res.json(); detail = body.detail ?? detail } catch {}
    const err = new Error(detail)
    err.status = res.status
    throw err
  }
  return res.json()
}

export const api = {
  overview:         ()          => apiFetch('/api/stats/overview'),
  transportModes:   ()          => apiFetch('/api/stats/transport-modes'),
  dailyPattern:     ()          => apiFetch('/api/stats/daily-pattern'),
  topUsers:         (by, n = 10) => apiFetch(`/api/stats/top-users?by=${by}&n=${n}`),
  users:            ()          => apiFetch('/api/stats/users'),
  trajectories:     (uid)       => apiFetch(`/api/trajectories/${uid}`),
  trajectoryPoints: (id)        => apiFetch(`/api/trajectory/${id}/points`),
  chat:             (message, history) => apiFetch('/api/chat', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ message, history }),
  }),
}
