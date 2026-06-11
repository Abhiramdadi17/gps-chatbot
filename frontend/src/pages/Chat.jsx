import { useEffect, useRef, useState } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip,
  PieChart, Pie, Cell, Legend,
} from 'recharts'
import { api } from '../api'

const SUGGESTIONS = [
  'Which user traveled the most?',
  "What's the most common transport mode?",
  'Compare weekday vs weekend trips',
  'Who has the highest average speed?',
]

const MODE_COLORS = {
  walk: '#22c55e', bike: '#f97316', bus: '#3b82f6',
  car: '#ef4444', taxi: '#a855f7', train: '#6366f1', subway: '#06b6d4',
}
const CHART_COLORS = ['#6366f1','#06b6d4','#f97316','#22c55e','#a855f7','#ef4444','#fb923c','#34d399']

const TOOLTIP_STYLE = {
  background: '#141926',
  border: '1px solid rgba(255,255,255,0.09)',
  borderRadius: 10,
  color: '#e2e8f0',
  fontSize: 12,
  boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
}

// ── Visualization components ──────────────────────────────────────────────────

function VizBarChart({ viz }) {
  return (
    <div style={{ marginTop: 12, borderRadius: 12, padding: '16px 16px 12px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
      <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{viz.title}</div>
      <ResponsiveContainer width="100%" height={Math.max(150, viz.data.length * 24)}>
        <BarChart data={viz.data} layout="vertical" margin={{ top: 0, right: 44, left: 8, bottom: 0 }}>
          <defs>
            <linearGradient id="cvbh" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#6366f1" stopOpacity={0.8}/>
              <stop offset="100%" stopColor="#818cf8"/>
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" horizontal={false}/>
          <XAxis type="number" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false}
            tickFormatter={v => viz.unit === 'km' ? `${(v/1000).toFixed(0)}k` : String(v)}/>
          <YAxis type="category" dataKey="name" tick={{ fill: '#94a3b8', fontSize: 10 }}
            axisLine={false} tickLine={false} width={36}/>
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={v => [`${Number(v).toLocaleString()} ${viz.unit || ''}`, '']}/>
          <Bar dataKey="value" fill="url(#cvbh)" radius={[0, 5, 5, 0]} maxBarSize={15}/>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function VizBarChartVertical({ viz }) {
  return (
    <div style={{ marginTop: 12, borderRadius: 12, padding: '16px 16px 12px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
      <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{viz.title}</div>
      <ResponsiveContainer width="100%" height={180}>
        <BarChart data={viz.data} margin={{ top: 0, right: 4, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="cvbv" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1"/>
              <stop offset="100%" stopColor="#4f46e5" stopOpacity={0.7}/>
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false}/>
          <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false}/>
          <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false}/>
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={v => [`${v} ${viz.unit || ''}`, '']}/>
          <Bar dataKey="value" fill="url(#cvbv)" radius={[5, 5, 0, 0]} maxBarSize={32}/>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function VizDonut({ viz }) {
  return (
    <div style={{ marginTop: 12, borderRadius: 12, padding: '16px 16px 8px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
      <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{viz.title}</div>
      <ResponsiveContainer width="100%" height={200}>
        <PieChart>
          <Pie data={viz.data} cx="50%" cy="50%" innerRadius={52} outerRadius={78} dataKey="value" paddingAngle={3}>
            {viz.data.map((d, i) => <Cell key={d.name} fill={MODE_COLORS[d.name] ?? CHART_COLORS[i % CHART_COLORS.length]}/>)}
          </Pie>
          <Tooltip contentStyle={TOOLTIP_STYLE}
            formatter={(v, name) => [`${v.toLocaleString()} trips (${viz.pct?.[name] ?? ''}%)`, name]}/>
          <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 10, color: '#94a3b8' }}/>
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}

function VizTable({ viz }) {
  return (
    <div style={{ marginTop: 12, borderRadius: 12, overflow: 'hidden', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
      <div style={{ padding: '12px 14px 10px', borderBottom: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        {viz.title}
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border)' }}>
              {viz.columns.map(c => (
                <th key={c} style={{ padding: '8px 12px', textAlign: 'left', fontWeight: 600, color: '#64748b', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {viz.rows.map((row, i) => (
              <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                {row.map((cell, j) => (
                  <td key={j} style={{ padding: '8px 12px', color: j === 2 ? (MODE_COLORS[cell] ?? '#94a3b8') : '#94a3b8' }}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function VizStatCards({ viz }) {
  return (
    <div style={{ marginTop: 12, borderRadius: 12, padding: '14px 14px 12px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
      <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{viz.title}</div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${viz.stats.length}, 1fr)`, gap: 8 }}>
        {viz.stats.map(s => (
          <div key={s.label} style={{
            borderRadius: 9, padding: '10px 12px', textAlign: 'center',
            background: 'var(--surface-3)', border: '1px solid var(--border)',
          }}>
            <div style={{ fontSize: 10, color: '#64748b', marginBottom: 4, fontWeight: 500 }}>{s.label}</div>
            <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--text)' }}>{s.value}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

function VizBlock({ viz }) {
  if (!viz) return null
  if (viz.type === 'bar_chart') {
    const isDayOfWeek = viz.data.length <= 7 && viz.data.some(d => ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].includes(d.name))
    return isDayOfWeek ? <VizBarChartVertical viz={viz} /> : <VizBarChart viz={viz} />
  }
  if (viz.type === 'donut_chart') return <VizDonut viz={viz} />
  if (viz.type === 'table')       return <VizTable viz={viz} />
  if (viz.type === 'stat_cards')  return <VizStatCards viz={viz} />
  return null
}

// ── Chat UI ───────────────────────────────────────────────────────────────────

function BotAvatar() {
  return (
    <div style={{
      width: 30, height: 30, borderRadius: 9, flexShrink: 0, marginTop: 2,
      background: 'linear-gradient(135deg, #6366f1, #06b6d4)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: 13, fontWeight: 800, color: '#fff',
      boxShadow: '0 0 12px rgba(99,102,241,0.4)',
    }}>
      AI
    </div>
  )
}

function Message({ role, text, visualizations }) {
  const isUser = role === 'user'
  return (
    <div className="fade-up" style={{ display: 'flex', gap: 12, marginBottom: 20, justifyContent: isUser ? 'flex-end' : 'flex-start' }}>
      {!isUser && <BotAvatar />}
      <div style={{ maxWidth: isUser ? '70%' : '82%' }}>
        <div style={{
          padding: '11px 16px',
          borderRadius: isUser ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
          fontSize: 13.5,
          lineHeight: 1.65,
          whiteSpace: 'pre-wrap',
          ...(isUser ? {
            background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
            color: '#fff',
            boxShadow: '0 4px 16px rgba(99,102,241,0.3)',
          } : {
            background: 'var(--surface)',
            color: '#e2e8f0',
            border: '1px solid var(--border)',
          }),
        }}>
          {text}
        </div>
        {!isUser && visualizations?.map((viz, i) => <VizBlock key={i} viz={viz} />)}
      </div>
    </div>
  )
}

function TypingIndicator() {
  return (
    <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
      <BotAvatar />
      <div style={{
        padding: '13px 18px', borderRadius: '16px 16px 16px 4px',
        background: 'var(--surface)', border: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', gap: 5,
      }}>
        {[0, 150, 300].map(delay => (
          <span key={delay} style={{
            width: 6, height: 6, borderRadius: '50%',
            background: '#475569', display: 'inline-block',
            animation: `bounce 1.2s ease-in-out ${delay}ms infinite`,
          }} />
        ))}
      </div>
    </div>
  )
}

export default function Chat() {
  const [messages,  setMessages] = useState([])
  const [history,   setHistory]  = useState([])
  const [input,     setInput]    = useState('')
  const [loading,   setLoading]  = useState(false)
  const bottomRef                = useRef(null)
  const textareaRef              = useRef(null)

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages, loading])

  function autoResize() {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`
  }

  async function sendMessage(text) {
    const msg = (text ?? input).trim()
    if (!msg || loading) return
    setInput('')
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
    setMessages(prev => [...prev, { role: 'user', text: msg }])
    setLoading(true)
    try {
      const data = await api.chat(msg, history)
      setMessages(prev => [...prev, { role: 'assistant', text: data.reply, visualizations: data.visualizations || [] }])
      setHistory(data.history)
    } catch (err) {
      const text =
        err.message === 'NETWORK_DOWN'
          ? 'Cannot reach the backend. Make sure it is running at http://localhost:8000.'
          : err.status === 429
          ? 'The AI service is rate-limited right now. Please wait a moment and try again.'
          : err.status === 503 || err.status === 502
          ? 'The AI service is temporarily unavailable. Please try again in a few seconds.'
          : `Something went wrong: ${err.message}`
      setMessages(prev => [...prev, { role: 'assistant', text }])
    }
    setLoading(false)
  }

  const isEmpty = messages.length === 0

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--bg)' }}>

      {/* Header */}
      <div style={{ flexShrink: 0, padding: '22px 32px 18px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 4, height: 22, borderRadius: 2, background: 'linear-gradient(to bottom, #a855f7, #6366f1)' }} />
          <h1 style={{ fontSize: 20, fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.5px' }}>AI Chat</h1>
        </div>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4, marginLeft: 14 }}>
          Ask anything about the GeoLife dataset — answers include live charts
        </p>
      </div>

      {/* Messages */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '24px 32px' }}>
        {isEmpty && (
          <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', paddingBottom: 80 }}>
            <div style={{
              width: 64, height: 64, borderRadius: 20, marginBottom: 20,
              background: 'linear-gradient(135deg, rgba(99,102,241,0.2), rgba(6,182,212,0.1))',
              border: '1px solid rgba(99,102,241,0.3)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 30,
              boxShadow: '0 0 32px rgba(99,102,241,0.2)',
            }}>
              🌍
            </div>
            <h2 style={{ fontSize: 17, fontWeight: 700, color: 'var(--text)', marginBottom: 8 }}>GeoLife Assistant</h2>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', maxWidth: 360, lineHeight: 1.6 }}>
              Explore 18,670 GPS trajectories from 182 users tracked across Beijing. Ask questions and get answers with charts.
            </p>
          </div>
        )}
        {messages.map((m, i) => <Message key={i} role={m.role} text={m.text} visualizations={m.visualizations} />)}
        {loading && <TypingIndicator />}
        <div ref={bottomRef} />
      </div>

      {/* Input area */}
      <div style={{ flexShrink: 0, padding: '0 32px 24px' }}>

        {/* Suggestion chips */}
        {isEmpty && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14, justifyContent: 'center' }}>
            {SUGGESTIONS.map(s => (
              <button key={s} onClick={() => sendMessage(s)} style={{
                padding: '7px 14px', borderRadius: 99, fontSize: 12, fontWeight: 500,
                background: 'var(--surface)', border: '1px solid var(--border)',
                color: 'var(--text-muted)', cursor: 'pointer',
                transition: 'all 0.15s',
              }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(99,102,241,0.5)'; e.currentTarget.style.color = 'var(--text)'; e.currentTarget.style.background = 'rgba(99,102,241,0.08)' }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'var(--surface)' }}
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {/* Input box */}
        <div style={{
          display: 'flex', alignItems: 'flex-end', gap: 10,
          maxWidth: 780, margin: '0 auto',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 14,
          padding: '4px 4px 4px 16px',
          transition: 'border-color .2s',
        }}
          onFocusCapture={e => e.currentTarget.style.borderColor = 'rgba(99,102,241,0.5)'}
          onBlurCapture={e => e.currentTarget.style.borderColor = 'var(--border)'}
        >
          <textarea
            ref={textareaRef}
            value={input}
            disabled={loading}
            rows={1}
            onChange={e => { setInput(e.target.value); autoResize() }}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage() } }}
            placeholder="Ask about the GeoLife dataset…"
            style={{
              flex: 1, background: 'transparent', border: 'none', outline: 'none',
              resize: 'none', fontSize: 13.5, color: 'var(--text)',
              caretColor: '#6366f1', lineHeight: 1.55,
              maxHeight: 120, padding: '8px 0',
              fontFamily: 'inherit',
            }}
          />
          <button
            onClick={() => sendMessage()}
            disabled={loading || !input.trim()}
            style={{
              width: 38, height: 38, borderRadius: 10, border: 'none', flexShrink: 0,
              background: loading || !input.trim()
                ? 'var(--surface-3)'
                : 'linear-gradient(135deg, #6366f1, #4f46e5)',
              color: '#fff', cursor: loading || !input.trim() ? 'default' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              transition: 'all 0.15s',
              boxShadow: loading || !input.trim() ? 'none' : '0 4px 12px rgba(99,102,241,0.35)',
            }}
          >
            <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path d="M12 19V5M5 12l7-7 7 7"/>
            </svg>
          </button>
        </div>

        <p style={{ textAlign: 'center', fontSize: 11, color: 'var(--text-dim)', marginTop: 10 }}>
          Enter to send · Shift+Enter for newline
        </p>
      </div>

    </div>
  )
}
