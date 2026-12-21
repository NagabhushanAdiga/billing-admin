import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  HiOutlineBell,
  HiOutlineCheckCircle,
  HiOutlineDesktopComputer,
  HiOutlineLogout,
  HiOutlinePause,
  HiOutlinePlus,
  HiOutlineSearch,
  HiOutlineShieldCheck,
  HiOutlineStatusOnline,
  HiOutlineSupport,
  HiOutlineUserGroup,
  HiOutlineX,
} from 'react-icons/hi'
import { api, getToken, setToken } from './api.js'

function formatWhen(iso) {
  if (!iso) return 'Never'
  const date = new Date(iso)
  return date.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function isOnline(iso) {
  if (!iso) return false
  return Date.now() - new Date(iso).getTime() < 5 * 60 * 1000
}

function Presence({ online }) {
  return (
    <span className="relative flex h-2.5 w-2.5 shrink-0" title={online ? 'Online' : 'Offline'} aria-label={online ? 'Online' : 'Offline'}>
      {online && <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-70 animate-ping" />}
      <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${online ? 'bg-emerald-500' : 'bg-slate-300'}`} />
    </span>
  )
}

function Spinner({ className = 'w-4 h-4' }) {
  return <span className={`inline-block shrink-0 rounded-full border-2 border-current border-t-transparent animate-spin ${className}`} aria-hidden="true" />
}

function PageLoader({ label = 'Loading…', fullScreen = false }) {
  return (
    <div className={`grid place-items-center ${fullScreen ? 'h-full min-h-screen' : 'py-24'}`} role="status">
      <div className="flex flex-col items-center gap-3 text-indigo-600">
        <Spinner className="w-10 h-10 border-[3px]" />
        <p className="text-sm font-semibold text-slate-500">{label}</p>
      </div>
    </div>
  )
}

function LoginScreen({ onSuccess }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        auth: false,
        body: { username, password },
      })
      setToken(data.token)
      onSuccess(data.user)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-full grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between bg-slate-950 text-white p-12">
        <p className="text-sm font-semibold tracking-[0.2em] uppercase text-indigo-300">Billing control</p>
        <div>
          <h1 className="text-4xl font-extrabold leading-tight">See every shop, pause an install, and answer support.</h1>
          <p className="mt-4 text-slate-300 max-w-md">Each client keeps a separate folder and database. This portal is the switch you keep.</p>
        </div>
        <p className="text-sm text-slate-400">Sign in with your admin account.</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-4">
          <div>
            <h2 className="text-2xl font-extrabold">Sign in</h2>
            <p className="text-sm text-slate-500 mt-1">Admin portal for your billing clients.</p>
          </div>
          <label className="block text-sm font-semibold">
            Username
            <input className="field mt-1" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
          </label>
          <label className="block text-sm font-semibold">
            Password
            <input className="field mt-1" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={loading} className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 text-white font-bold py-2.5 hover:bg-indigo-700 disabled:opacity-60">
            {loading && <Spinner />}
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  )
}

function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', danger = false, onConfirm, onCancel }) {
  useEffect(() => {
    if (!open) return
    const onKey = (event) => {
      if (event.key === 'Escape') onCancel?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onCancel])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[80] bg-slate-900/50 flex items-center justify-center p-4" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        className="w-full max-w-sm bg-white rounded-xl shadow-2xl p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <h3 id="confirm-dialog-title" className="text-lg font-extrabold text-slate-900">{title}</h3>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">{message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-lg border border-slate-300 font-bold px-3 py-2">Cancel</button>
          <button type="button" onClick={onConfirm} className={`rounded-lg text-white font-bold px-3 py-2 ${danger ? 'bg-rose-600' : 'bg-indigo-600'}`}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

function Slider({ open, title, subtitle, submitLabel, busy = false, error = '', onSubmit, onClose, children }) {
  useEffect(() => {
    if (!open) return
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return createPortal(
    <div className={`fixed inset-0 z-[70] ${open ? '' : 'pointer-events-none'}`} aria-hidden={!open} inert={open ? undefined : ''}>
      <div
        className={`absolute inset-0 bg-slate-900/50 transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`}
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`absolute inset-y-0 right-0 w-full sm:max-w-md bg-white flex flex-col transition-transform duration-300 ${open ? 'translate-x-0 shadow-2xl' : 'translate-x-full'}`}
      >
        <div className="shrink-0 flex items-start justify-between gap-3 px-6 py-5 border-b border-slate-200">
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold text-slate-900">{title}</h2>
            {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Close">
            <HiOutlineX className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={onSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-auto px-6 py-5 space-y-4">
            {children}
            {error && <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{error}</p>}
          </div>
          <div className="shrink-0 grid grid-cols-2 gap-3 px-6 py-4 border-t border-slate-200 bg-slate-50">
            <button type="button" onClick={onClose} className="rounded-xl border border-slate-300 bg-white font-bold py-2.5 text-slate-700 hover:bg-slate-100">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 text-white font-bold py-2.5 hover:bg-indigo-700 disabled:opacity-60">
              {busy && <Spinner />}
              {busy ? 'Saving…' : submitLabel}
            </button>
          </div>
        </form>
      </aside>
    </div>,
    document.body
  )
}

function SearchBox({ value, onChange, placeholder }) {
  return (
    <div className="relative">
      <HiOutlineSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="field !pl-9"
        aria-label={placeholder}
      />
    </div>
  )
}

function matchesSearch(query, ...values) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return values.some((value) => String(value || '').toLowerCase().includes(q))
}

function Field({ label, hint, ...props }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-slate-800">{label}</span>
      <input className="field mt-1.5" {...props} />
      {hint && <span className="block text-xs text-slate-500 mt-1.5">{hint}</span>}
    </label>
  )
}

function playAlertSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    ;[880, 1320].forEach((freq, index) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      const start = ctx.currentTime + index * 0.18
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.2, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16)
      osc.connect(gain).connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.17)
    })
    setTimeout(() => ctx.close().catch(() => {}), 600)
  } catch {
    // Sound is optional.
  }
}

function clientMessageCount(ticket) {
  return (ticket.messages || []).filter((message) => message.author !== 'admin').length
}

function useTicketAlerts(onOpenSupport) {
  const [alerts, setAlerts] = useState([])
  const [waiting, setWaiting] = useState(0)
  const [permission, setPermission] = useState(
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  )
  const seenRef = useRef(null)
  const openRef = useRef(onOpenSupport)
  openRef.current = onOpenSupport

  const dismiss = useCallback((id) => setAlerts((prev) => prev.filter((alert) => alert.id !== id)), [])

  useEffect(() => {
    let stopped = false
    const check = async () => {
      let tickets
      try {
        tickets = (await api('/api/tickets')).tickets
      } catch {
        return
      }
      if (stopped) return
      const support = tickets.filter((ticket) => ticket.source !== 'error')
      setWaiting(support.filter((ticket) => ticket.status !== 'resolved' && needsReply(ticket)).length)

      const next = new Map(support.map((ticket) => [ticket.id, clientMessageCount(ticket)]))
      const previous = seenRef.current
      seenRef.current = next
      if (!previous) return

      const fresh = []
      support.forEach((ticket) => {
        if (!previous.has(ticket.id)) {
          fresh.push({ title: `New ticket from ${ticket.clientName}`, body: ticket.subject })
        } else if (next.get(ticket.id) > previous.get(ticket.id)) {
          fresh.push({ title: `${ticket.clientName} replied`, body: `${ticket.ticketNo}: ${ticket.subject}` })
        }
      })
      if (!fresh.length) return

      playAlertSound()
      const stamped = fresh.map((alert) => ({ ...alert, id: `${Date.now()}-${Math.random()}` }))
      setAlerts((prev) => [...stamped, ...prev].slice(0, 4))
      stamped.forEach((alert) => setTimeout(() => dismiss(alert.id), 8000))

      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        stamped.forEach((alert) => {
          const note = new Notification(alert.title, { body: alert.body, tag: alert.id })
          note.onclick = () => {
            window.focus()
            openRef.current()
            note.close()
          }
        })
      }
    }
    check()
    const timer = setInterval(check, 10000)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [dismiss])

  useEffect(() => {
    document.title = waiting ? `(${waiting}) Billing Admin` : 'Billing Admin'
  }, [waiting])

  const enableDesktop = async () => {
    if (typeof Notification === 'undefined') return
    setPermission(await Notification.requestPermission())
  }

  return { alerts, dismiss, waiting, permission, enableDesktop }
}

function AlertStack({ alerts, onOpen, onDismiss }) {
  if (!alerts.length) return null
  return createPortal(
    <div className="fixed top-4 right-4 z-[90] flex w-80 flex-col gap-2">
      {alerts.map((alert) => (
        <div key={alert.id} className="flex items-start gap-3 rounded-2xl border border-indigo-100 bg-white p-4 shadow-xl shadow-indigo-900/10">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white">
            <HiOutlineBell className="w-5 h-5" />
          </span>
          <button type="button" onClick={() => { onOpen(); onDismiss(alert.id) }} className="min-w-0 flex-1 text-left">
            <p className="text-sm font-bold text-slate-900">{alert.title}</p>
            <p className="text-sm text-slate-500 truncate">{alert.body}</p>
            <p className="mt-1 text-xs font-bold text-indigo-600">Open support →</p>
          </button>
          <button type="button" onClick={() => onDismiss(alert.id)} className="p-1 rounded-md text-slate-400 hover:bg-slate-100" aria-label="Dismiss">
            <HiOutlineX className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>,
    document.body
  )
}

function Shell({ user, page, setPage, onLogout, children }) {
  const [confirmLogout, setConfirmLogout] = useState(false)
  const openSupport = useCallback(() => setPage('tickets'), [setPage])
  const { alerts, dismiss, waiting, permission, enableDesktop } = useTicketAlerts(openSupport)
  const items = [
    { id: 'dashboard', label: 'Overview', Icon: HiOutlineDesktopComputer },
    { id: 'clients', label: 'Clients', Icon: HiOutlineUserGroup },
    { id: 'tickets', label: 'Support', Icon: HiOutlineSupport },
    { id: 'admins', label: 'Admins', Icon: HiOutlineShieldCheck },
  ]
  return (
    <div className="h-full flex bg-slate-100">
      <aside className="w-60 shrink-0 bg-slate-950 text-white flex flex-col p-4">
        <p className="px-2 text-xs font-bold tracking-[0.18em] uppercase text-indigo-300">Billing admin</p>
        <nav className="mt-6 flex flex-col gap-1">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPage(item.id)}
              className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-left ${page === item.id ? 'bg-indigo-600' : 'text-slate-300 hover:bg-white/10'}`}
            >
              <item.Icon className="w-5 h-5" />
              <span className="flex-1">{item.label}</span>
              {item.id === 'tickets' && waiting > 0 && (
                <span className="min-w-[1.25rem] rounded-full bg-rose-500 px-1.5 text-center text-xs font-bold text-white">{waiting}</span>
              )}
            </button>
          ))}
        </nav>
        {permission === 'default' && (
          <button
            type="button"
            onClick={enableDesktop}
            className="mt-6 flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-left text-xs font-semibold text-indigo-200 hover:bg-white/10"
          >
            <HiOutlineBell className="w-4 h-4 shrink-0" />
            Turn on desktop alerts for new tickets
          </button>
        )}
        {permission === 'denied' && (
          <p className="mt-6 px-2 text-xs text-slate-500">Desktop alerts are blocked in this browser. Allow notifications for this site to get them.</p>
        )}
        <div className="mt-auto pt-4 border-t border-white/10">
          <p className="px-2 text-sm font-semibold">{user.name}</p>
          <button type="button" onClick={() => setConfirmLogout(true)} className="mt-2 flex items-center gap-2 px-2 py-2 text-sm text-slate-300 hover:text-white">
            <HiOutlineLogout className="w-4 h-4" />
            Log out
          </button>
        </div>
      </aside>
      <main className="flex-1 min-w-0 overflow-auto p-6 lg:p-8">{children}</main>
      <AlertStack alerts={alerts} onOpen={openSupport} onDismiss={dismiss} />
      <ConfirmDialog
        open={confirmLogout}
        title="Log out"
        message="Are you sure you want to log out of the admin portal?"
        confirmLabel="Log out"
        danger
        onCancel={() => setConfirmLogout(false)}
        onConfirm={() => {
          setConfirmLogout(false)
          onLogout()
        }}
      />
    </div>
  )
}

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function Dashboard({ user, onNavigate }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = () => api('/api/dashboard').then(setData).catch((err) => setError(err.message))
    load()
    const timer = setInterval(load, 20000)
    return () => clearInterval(timer)
  }, [])

  if (error && !data) return <p className="text-red-600">{error}</p>
  if (!data) return <PageLoader label="Loading overview…" />

  const shops = data.clientsPreview || []
  const offline = Math.max(0, data.clients - data.online - data.suspended)
  const onlinePercent = data.clients ? Math.round((data.online / data.clients) * 100) : 0
  const summary = data.openTickets
    ? `${data.openTickets} support ticket${data.openTickets === 1 ? '' : 's'} waiting for you.`
    : 'No tickets waiting. Everything looks good.'

  const cards = [
    { label: 'Total shops', value: data.clients, Icon: HiOutlineUserGroup, tint: 'from-indigo-500 to-violet-500', page: 'clients' },
    { label: 'Online now', value: data.online, Icon: HiOutlineStatusOnline, tint: 'from-emerald-500 to-teal-500', page: 'clients' },
    { label: 'Paused', value: data.suspended, Icon: HiOutlinePause, tint: 'from-rose-500 to-pink-500', page: 'clients' },
    { label: 'Open tickets', value: data.openTickets, Icon: HiOutlineSupport, tint: 'from-amber-500 to-orange-500', page: 'tickets' },
  ]

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 px-6 py-7 text-white shadow-lg shadow-indigo-600/20">
        <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10" />
        <div className="absolute right-24 -bottom-20 h-40 w-40 rounded-full bg-white/10" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-sm font-semibold text-indigo-100">
              {new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
            <h1 className="text-3xl font-extrabold mt-1">{greeting()}, {user?.name || 'there'}</h1>
            <p className="text-indigo-100 mt-2">{summary}</p>
          </div>
          <div className="min-w-[220px] rounded-2xl bg-white/15 backdrop-blur px-5 py-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold text-indigo-50">Shops online</span>
              <span className="text-2xl font-extrabold">{onlinePercent}%</span>
            </div>
            <div className="mt-3 h-2 rounded-full bg-white/20 overflow-hidden">
              <div className="h-full rounded-full bg-emerald-300 transition-all" style={{ width: `${onlinePercent}%` }} />
            </div>
            <p className="mt-2 text-xs text-indigo-100">
              {data.online} online · {offline} offline · {data.suspended} paused
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => onNavigate(card.page)}
            className="group text-left rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition"
          >
            <span className={`inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${card.tint} text-white shadow-sm`}>
              <card.Icon className="w-6 h-6" />
            </span>
            <p className="text-3xl font-extrabold text-slate-900 mt-4">{card.value}</p>
            <p className="text-sm font-semibold text-slate-500 mt-0.5 group-hover:text-slate-700">{card.label}</p>
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h2 className="font-extrabold text-slate-900">Needs attention</h2>
            <button type="button" onClick={() => onNavigate('tickets')} className="text-sm font-bold text-indigo-600 hover:text-indigo-800">
              Open support →
            </button>
          </div>
          {data.recentTickets.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <HiOutlineCheckCircle className="w-10 h-10 mx-auto text-emerald-400" />
              <p className="mt-2 text-sm font-semibold text-slate-600">All caught up</p>
              <p className="text-xs text-slate-400">New tickets from shops show up here.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.recentTickets.map((ticket) => (
                <li key={ticket.id}>
                  <button type="button" onClick={() => onNavigate('tickets')} className="w-full text-left flex items-center gap-3 px-5 py-3.5 hover:bg-slate-50">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-slate-900 truncate">{ticket.subject}</span>
                      <span className="block text-xs text-slate-500 truncate">{ticket.clientName} · {formatWhen(ticket.updatedAt)}</span>
                    </span>
                    <TicketBadge ticket={ticket} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h2 className="font-extrabold text-slate-900">Shops</h2>
            <button type="button" onClick={() => onNavigate('clients')} className="text-sm font-bold text-indigo-600 hover:text-indigo-800">
              Manage →
            </button>
          </div>
          {shops.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">No shops yet. Add one from Clients.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {shops.slice(0, 6).map((shop) => {
                const paused = shop.status === 'suspended'
                const online = !paused && isOnline(shop.lastSeenAt)
                return (
                  <li key={shop.id}>
                    <button type="button" onClick={() => onNavigate('clients')} className="w-full text-left flex items-center gap-3 px-5 py-3.5 hover:bg-slate-50">
                      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 font-extrabold">
                        {(shop.name || '?').slice(0, 1).toUpperCase()}
                        <span className="absolute -right-0.5 -bottom-0.5 rounded-full bg-white p-0.5">
                          <Presence online={online} />
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-slate-900 truncate">{shop.name}</span>
                        <span className="block text-xs text-slate-500 truncate">{shop.storeName || shop.clientId}</span>
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          paused ? 'bg-rose-100 text-rose-700' : online ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {paused ? 'Paused' : online ? 'Online' : 'Offline'}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

function ClientsPage() {
  const [clients, setClients] = useState([])
  const [pages, setPages] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({ name: '', phone: '', email: '', envPath: '' })
  const [savedTo, setSavedTo] = useState(null)
  const [copied, setCopied] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [resetForm, setResetForm] = useState({ username: '', password: '', confirm: '' })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirm, setConfirm] = useState(null)
  const [search, setSearch] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const data = await api('/api/clients')
    setClients(data.clients)
    setPages(data.pages)
    setSelectedId((current) => current || data.clients[0]?.id || null)
  }, [])

  useEffect(() => {
    load().catch((err) => setError(err.message)).finally(() => setLoaded(true))
    const timer = setInterval(() => load().catch(() => {}), 20000)
    return () => clearInterval(timer)
  }, [load])

  const selected = clients.find((client) => client.id === selectedId) || null

  const createClient = async (event) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const data = await api('/api/clients', { method: 'POST', body: form })
      setSavedTo(data)
      setCreating(false)
      setForm({ name: '', phone: '', email: '', envPath: '' })
      await load()
      setSelectedId(data.client.id)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const saveClient = async (patch) => {
    if (!selected) return
    setNotice('')
    const data = await api(`/api/clients/${selected.id}`, { method: 'PATCH', body: patch })
    setClients((prev) => prev.map((client) => (client.id === data.client.id ? { ...client, ...data.client } : client)))
    setNotice('Saved')
  }

  const rotateKey = async () => {
    const data = await api(`/api/clients/${selected.id}/rotate-key`, { method: 'POST', body: {} })
    setSavedTo(data)
    setNotice(data.envFile ? 'License written to the shop backend' : 'New key created')
    await load()
    setSelectedId(data.client.id)
  }

  const resetPassword = async (event) => {
    event.preventDefault()
    if (!selected) return
    if (resetForm.password.length < 4) {
      setError('Password must be at least 4 characters')
      return
    }
    if (resetForm.password !== resetForm.confirm) {
      setError('Passwords do not match')
      return
    }
    setError('')
    setBusy(true)
    try {
      await api(`/api/clients/${selected.id}/reset-password`, {
        method: 'POST',
        body: { username: resetForm.username, password: resetForm.password },
      })
      setResetting(false)
      setResetForm({ username: resetForm.username, password: '', confirm: '' })
      setNotice(`Password reset queued for ${resetForm.username}`)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const onlineCount = clients.filter((client) => isOnline(client.lastSeenAt)).length
  const shownClients = clients.filter((client) =>
    matchesSearch(search, client.name, client.clientId, client.storeName, client.phone, client.email, client.contactName)
  )

  if (!loaded) return <PageLoader label="Loading clients…" />

  return (
    <div className="space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Clients</h1>
          <p className="text-sm text-slate-500 mt-1">{clients.length} shop{clients.length === 1 ? '' : 's'} · {onlineCount} online</p>
        </div>
        <button type="button" onClick={() => { setCreating(true); setSavedTo(null); setForm({ name: '', phone: '', email: '', envPath: '' }); setError('') }} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 text-white font-bold px-4 py-2.5 shadow-sm shadow-indigo-600/20">
          <HiOutlinePlus className="w-5 h-5" />
          Add client
        </button>
      </header>
      {error && !creating && <p className="text-sm text-red-600">{error}</p>}
      {savedTo?.envFile && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950">
          License saved in the shop backend: <span className="font-mono">{savedTo.envFile}</span>
        </div>
      )}
      {savedTo?.shopEnv && (() => {
        const envText = Object.entries(savedTo.shopEnv).map(([key, value]) => `${key}=${value}`).join('\n')
        return (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <p>
                <b>Copy this into the shop's <span className="font-mono">billing-software/backend/.env</span>.</b> The key is shown only once.
              </p>
              <button type="button" onClick={() => setSavedTo(null)} className="p-1 rounded-md hover:bg-amber-100" aria-label="Dismiss">
                <HiOutlineX className="w-4 h-4" />
              </button>
            </div>
            <pre className="rounded-lg bg-slate-900 text-slate-100 p-3 text-xs overflow-auto">{envText}</pre>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(envText)
                setCopied(true)
                setTimeout(() => setCopied(false), 2000)
              }}
              className="rounded-lg bg-amber-600 text-white font-bold px-3 py-1.5 hover:bg-amber-700"
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        )
      })()}
      <div className="grid xl:grid-cols-[320px_1fr] gap-5">
        <div className="space-y-2">
          <SearchBox value={search} onChange={setSearch} placeholder="Search shop, ID, phone, email" />
          {clients.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">No clients yet.</div>
          )}
          {clients.length > 0 && shownClients.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">No shops match "{search.trim()}".</div>
          )}
          {shownClients.map((client) => {
            const online = isOnline(client.lastSeenAt)
            const paused = client.status === 'suspended'
            const active = selectedId === client.id
            return (
              <button
                key={client.id}
                type="button"
                onClick={() => setSelectedId(client.id)}
                className={`w-full text-left rounded-2xl border px-3.5 py-3 transition ${active ? 'bg-white border-indigo-300 shadow-sm ring-2 ring-indigo-100' : 'bg-white/80 border-slate-200 hover:border-slate-300 hover:bg-white'}`}
              >
                <div className="flex items-center gap-3">
                  <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white font-extrabold">
                    {(client.name || '?').slice(0, 1).toUpperCase()}
                    <span className="absolute -right-0.5 -bottom-0.5 rounded-full bg-white p-0.5">
                      <Presence online={online && !paused} />
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 truncate">{client.name}</span>
                      {paused && <span className="text-[10px] font-bold uppercase tracking-wide text-rose-700 bg-rose-100 rounded-full px-1.5 py-0.5">Paused</span>}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                      <span className={online && !paused ? 'text-emerald-600 font-semibold' : ''}>{online && !paused ? 'Online' : 'Offline'}</span>
                      <span className="text-slate-300">·</span>
                      <span className="truncate">{client.clientId}</span>
                    </span>
                  </span>
                </div>
              </button>
            )
          })}
        </div>
        {selected && (
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="px-6 py-5 bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-xl font-extrabold">
                    {(selected.name || '?').slice(0, 1).toUpperCase()}
                    <span className="absolute -right-0.5 -bottom-0.5 rounded-full bg-slate-950 p-0.5">
                      <Presence online={isOnline(selected.lastSeenAt) && selected.status !== 'suspended'} />
                    </span>
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-2xl font-extrabold truncate">{selected.name}</h2>
                    {selected.passwordReset?.status === 'pending' && (
                      <p className="text-xs text-amber-200 mt-1">Password reset waiting for {selected.passwordReset.username}</p>
                    )}
                    <p className="mt-1 flex items-center gap-2 text-sm text-indigo-100">
                      <Presence online={isOnline(selected.lastSeenAt) && selected.status !== 'suspended'} />
                      {selected.status === 'suspended' ? 'Paused' : isOnline(selected.lastSeenAt) ? 'Online' : 'Offline'}
                      <span className="text-white/30">·</span>
                      <span className="truncate">{selected.storeName || selected.clientId}</span>
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirm({
                      title: selected.status === 'suspended' ? 'Enable app' : 'Disable app',
                      message: selected.status === 'suspended'
                        ? `Turn ${selected.name} back on? The shop can use the billing app again.`
                        : `Disable ${selected.name}? The shop will see the pause message and cannot bill until you enable it again.`,
                      confirmLabel: selected.status === 'suspended' ? 'Enable app' : 'Disable app',
                      danger: selected.status !== 'suspended',
                      run: () => saveClient({ status: selected.status === 'suspended' ? 'active' : 'suspended' }),
                    })}
                    className={`rounded-xl px-3 py-2 text-sm font-bold ${selected.status === 'suspended' ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'}`}
                  >
                    {selected.status === 'suspended' ? 'Enable app' : 'Disable app'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirm({
                      title: 'Issue a new license key',
                      message: `The current key for ${selected.name} stops working. The new key is written into that shop's backend automatically.`,
                      confirmLabel: 'Issue new key',
                      danger: true,
                      run: rotateKey,
                    })}
                    className="rounded-xl bg-white/10 px-3 py-2 text-sm font-bold text-white hover:bg-white/15"
                  >
                    New key
                  </button>
                  <button
                    type="button"
                    onClick={() => { setResetting(true); setError('') }}
                    className="rounded-xl bg-white/10 px-3 py-2 text-sm font-bold text-white hover:bg-white/15"
                  >
                    Reset password
                  </button>
                </div>
              </div>
            </div>
            <div className="p-6 space-y-6">
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Message when the app is paused</span>
                <input className="field mt-2" defaultValue={selected.lockMessage} key={selected.id + selected.lockMessage} onBlur={(e) => saveClient({ lockMessage: e.target.value })} />
              </label>
              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Pages</p>
                  {notice && <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1"><HiOutlineCheckCircle /> {notice}</p>}
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {pages.map((page) => {
                    const on = selected.pages?.[page.id] !== false
                    return (
                      <button
                        key={page.id}
                        type="button"
                        role="switch"
                        aria-checked={on}
                        onClick={() => {
                          if (!on) {
                            saveClient({ pages: { [page.id]: true } })
                            return
                          }
                          setConfirm({
                            title: `Turn off ${page.label}`,
                            message: `${selected.name} will no longer be able to open ${page.label}.`,
                            confirmLabel: 'Turn off',
                            danger: true,
                            run: () => saveClient({ pages: { [page.id]: false } }),
                          })
                        }}
                        className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-sm font-semibold text-left ${on ? 'border-emerald-200 bg-emerald-50 text-emerald-950' : 'border-slate-200 bg-slate-50 text-slate-500'}`}
                      >
                        <span>{page.label}</span>
                        <span className={`relative h-5 w-9 shrink-0 rounded-full ${on ? 'bg-emerald-500' : 'bg-slate-300'}`}>
                          <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${on ? 'left-4' : 'left-0.5'}`} />
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.title || ''}
        message={confirm?.message || ''}
        confirmLabel={confirm?.confirmLabel || 'Confirm'}
        danger={Boolean(confirm?.danger)}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          const action = confirm?.run
          setConfirm(null)
          if (action) await action()
        }}
      />
      <Slider
        open={creating}
        title="Add client"
        subtitle="A license key is created and saved into the shop's backend."
        submitLabel="Create client"
        busy={busy}
        error={creating ? error : ''}
        onSubmit={createClient}
        onClose={() => setCreating(false)}
      >
        <Field label="Shop name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <Field
          label="Billing software folder (optional)"
          hint="On this computer, the license is written into this folder's backend .env. Leave empty to copy it yourself."
          value={form.envPath}
          onChange={(e) => setForm({ ...form, envPath: e.target.value })}
          placeholder="C:\shops\client-a\billing-software"
        />
        <Field label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <Field label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      </Slider>
      <Slider
        open={resetting}
        title="Reset shop password"
        subtitle={selected?.name || 'Client'}
        submitLabel="Reset password"
        busy={busy}
        error={resetting ? error : ''}
        onSubmit={resetPassword}
        onClose={() => setResetting(false)}
      >
        <Field label="Username" value={resetForm.username} onChange={(e) => setResetForm({ ...resetForm, username: e.target.value })} required />
        <Field label="New password" type="password" value={resetForm.password} onChange={(e) => setResetForm({ ...resetForm, password: e.target.value })} required />
        <Field
          label="Confirm password"
          type="password"
          hint="The shop applies this the next time it checks in (within a minute)."
          value={resetForm.confirm}
          onChange={(e) => setResetForm({ ...resetForm, confirm: e.target.value })}
          required
        />
      </Slider>
    </div>
  )
}

const TICKET_TABS = [
  { id: 'open', label: 'Open', empty: 'All caught up. No open tickets.' },
  { id: 'resolved', label: 'Closed', empty: 'No closed tickets yet.' },
  { id: 'errors', label: 'App errors', empty: 'No app errors reported.' },
]

function ticketTab(ticket) {
  if (ticket.status === 'resolved') return 'resolved'
  return ticket.source === 'error' ? 'errors' : 'open'
}

function needsReply(ticket) {
  const last = (ticket.messages || []).at(-1)
  return !last || last.author !== 'admin'
}

function TicketBadge({ ticket }) {
  if (ticket.status === 'resolved') {
    return <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">Closed</span>
  }
  if (ticket.source === 'error') {
    return <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">App error</span>
  }
  if (needsReply(ticket)) {
    return <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">Needs your reply</span>
  }
  return <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">Waiting for shop</span>
}

function TicketsPage() {
  const [tickets, setTickets] = useState([])
  const [filter, setFilter] = useState('open')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [reply, setReply] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const [loaded, setLoaded] = useState(false)

  const load = useCallback(async () => {
    const data = await api('/api/tickets')
    setTickets(data.tickets)
  }, [])

  useEffect(() => {
    load().catch((err) => setError(err.message)).finally(() => setLoaded(true))
    const timer = setInterval(() => load().catch(() => {}), 8000)
    return () => clearInterval(timer)
  }, [load])

  const matching = useMemo(
    () => tickets.filter((ticket) =>
      matchesSearch(
        search,
        ticket.subject,
        ticket.clientName,
        ticket.clientId,
        ticket.ticketNo,
        ticket.description,
        ticket.raisedBy?.name,
        ...(ticket.messages || []).map((message) => message.body)
      )
    ),
    [tickets, search]
  )
  const counts = useMemo(() => {
    const next = { open: 0, resolved: 0, errors: 0 }
    matching.forEach((ticket) => { next[ticketTab(ticket)] += 1 })
    return next
  }, [matching])
  const visible = useMemo(
    () => matching
      .filter((ticket) => ticketTab(ticket) === filter)
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)),
    [matching, filter]
  )
  const selected = tickets.find((ticket) => ticket.id === selectedId) || null
  const activeTab = TICKET_TABS.find((tab) => tab.id === filter)

  const openTicket = (id) => {
    setSelectedId(id)
    setReply('')
    setError('')
  }
  const closePanel = useCallback(() => setSelectedId(null), [])

  useEffect(() => {
    if (!selected) return
    const onKey = (event) => {
      if (event.key === 'Escape' && !confirm) closePanel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected, confirm, closePanel])

  const setStatus = async (status) => {
    const data = await api(`/api/tickets/${selected.id}`, { method: 'PATCH', body: { status } })
    setTickets((prev) => prev.map((ticket) => (ticket.id === data.ticket.id ? data.ticket : ticket)))
  }

  const sendReply = async (event) => {
    event.preventDefault()
    if (!reply.trim() || !selected) return
    setSending(true)
    setError('')
    try {
      const data = await api(`/api/tickets/${selected.id}/replies`, { method: 'POST', body: { body: reply.trim() } })
      setTickets((prev) => prev.map((ticket) => (ticket.id === data.ticket.id ? data.ticket : ticket)))
      setReply('')
    } catch (err) {
      setError(err.message)
    } finally {
      setSending(false)
    }
  }

  if (!loaded) return <PageLoader label="Loading tickets…" />

  return (
    <div className="space-y-5 max-w-4xl">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight">Support</h1>
        <p className="text-sm text-slate-500 mt-1">Click a ticket to read it and reply. Close it when the problem is fixed.</p>
      </header>
      {error && !selected && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
      <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
        {TICKET_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded-lg px-4 py-1.5 text-sm font-bold transition ${filter === tab.id ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-700'}`}
          >
            {tab.label}
            <span className={`ml-2 rounded-full px-1.5 text-xs ${filter === tab.id ? 'bg-indigo-100 text-indigo-700' : 'bg-white/60 text-slate-500'}`}>{counts[tab.id]}</span>
          </button>
        ))}
      </div>
      <div className="flex-1 min-w-[220px]">
        <SearchBox value={search} onChange={setSearch} placeholder="Search subject, shop, ticket no, message" />
      </div>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {visible.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-slate-500">
            {search.trim() ? `No ${activeTab.label.toLowerCase()} tickets match "${search.trim()}".` : activeTab.empty}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visible.map((ticket) => (
              <li key={ticket.id}>
                <button
                  type="button"
                  onClick={() => openTicket(ticket.id)}
                  className="w-full text-left flex items-center gap-4 px-5 py-4 hover:bg-slate-50"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 font-extrabold">
                    {(ticket.clientName || '?').slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold text-slate-900 truncate">{ticket.subject}</span>
                    <span className="block text-sm text-slate-500 truncate">
                      {ticket.clientName} · {ticket.ticketNo}
                      {(ticket.messages || []).length > 0 && ` · ${ticket.messages.length} repl${ticket.messages.length === 1 ? 'y' : 'ies'}`}
                    </span>
                  </span>
                  <span className="hidden sm:flex flex-col items-end gap-1 shrink-0">
                    <TicketBadge ticket={ticket} />
                    <span className="text-xs text-slate-400">{formatWhen(ticket.updatedAt)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {selected && createPortal(
        <div className="fixed inset-0 z-[70]">
          <div className="absolute inset-0 bg-slate-900/50" onClick={closePanel} />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={selected.subject}
            className="absolute inset-y-0 right-0 w-full sm:max-w-xl bg-white shadow-2xl flex flex-col"
          >
            <div className="shrink-0 flex items-start gap-3 px-6 py-5 border-b border-slate-200">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <TicketBadge ticket={selected} />
                  <span className="text-xs font-mono text-slate-400">{selected.ticketNo}</span>
                </div>
                <h2 className="text-lg font-extrabold text-slate-900 mt-1.5 break-words">{selected.subject}</h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  {selected.clientName} · raised by {selected.raisedBy?.name || 'shop'} · {formatWhen(selected.createdAt)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {selected.status !== 'resolved' ? (
                  <button
                    type="button"
                    onClick={() => setConfirm({
                      title: 'Close ticket',
                      message: `Close ${selected.ticketNo}? The shop will see this ticket as closed in Support.`,
                      confirmLabel: 'Close ticket',
                      run: () => setStatus('resolved'),
                    })}
                    className="rounded-lg bg-emerald-600 text-white px-3 py-2 text-sm font-bold hover:bg-emerald-700"
                  >
                    Close ticket
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirm({
                      title: 'Reopen ticket',
                      message: `Reopen ${selected.ticketNo}? It will show as open again in the shop’s Support page.`,
                      confirmLabel: 'Reopen',
                      run: () => setStatus('open'),
                    })}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold hover:bg-slate-50"
                  >
                    Reopen
                  </button>
                )}
                <button type="button" onClick={closePanel} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Close panel">
                  <HiOutlineX className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto px-6 py-5 space-y-3 bg-slate-50">
              {[
                {
                  id: 'first',
                  author: 'client',
                  authorName: selected.raisedBy?.name || 'Shop',
                  body: selected.description || selected.subject,
                  createdAt: selected.createdAt,
                },
                ...(selected.messages || []),
              ].map((message) => {
                const mine = message.author === 'admin'
                const technical = selected.source === 'error' && message.id === 'first'
                return (
                  <div key={message.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div className={`${technical ? 'w-full' : 'max-w-[85%]'} rounded-2xl px-4 py-2.5 text-sm ${mine ? 'bg-indigo-600 text-white rounded-br-sm' : 'bg-white border border-slate-200 rounded-bl-sm'}`}>
                      <p className={`text-xs font-bold ${mine ? 'text-indigo-100' : 'text-slate-500'}`}>
                        {mine ? 'You' : message.authorName} · {formatWhen(message.createdAt)}
                      </p>
                      {technical ? (
                        <pre className="mt-2 max-h-72 overflow-auto rounded-lg bg-slate-900 text-slate-100 p-3 text-xs leading-relaxed whitespace-pre-wrap break-words">{message.body}</pre>
                      ) : (
                        <p className="mt-1 whitespace-pre-wrap break-words">{message.body}</p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
            {selected.status === 'resolved' ? (
              <p className="shrink-0 border-t border-slate-200 px-6 py-4 text-sm text-slate-500">This ticket is closed. Reopen it to reply.</p>
            ) : (
              <form onSubmit={sendReply} className="shrink-0 border-t border-slate-200 px-6 py-4 space-y-2">
                <textarea
                  className="field min-h-[80px]"
                  rows={3}
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Write a reply. The shop sees it in their Support page."
                />
                {error && <p className="text-sm text-red-600">{error}</p>}
                <div className="flex justify-end">
                  <button type="submit" disabled={sending || !reply.trim()} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 text-white font-bold px-5 py-2.5 hover:bg-indigo-700 disabled:opacity-50">
                    {sending && <Spinner />}
                    {sending ? 'Sending…' : 'Send reply'}
                  </button>
                </div>
              </form>
            )}
          </aside>
        </div>,
        document.body
      )}
      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.title || ''}
        message={confirm?.message || ''}
        confirmLabel={confirm?.confirmLabel || 'Confirm'}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          const action = confirm?.run
          setConfirm(null)
          if (action) await action()
        }}
      />
    </div>
  )
}

const EMPTY_ADMIN = { name: '', username: '', password: '', confirm: '' }

function AdminsPage({ currentUser }) {
  const [admins, setAdmins] = useState([])
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState(EMPTY_ADMIN)
  const [passwordFor, setPasswordFor] = useState(null)
  const [passwordForm, setPasswordForm] = useState({ password: '', confirm: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirm, setConfirm] = useState(null)
  const [loaded, setLoaded] = useState(false)

  const load = useCallback(async () => {
    const data = await api('/api/admins')
    setAdmins(data.admins)
  }, [])

  useEffect(() => {
    load().catch((err) => setError(err.message)).finally(() => setLoaded(true))
  }, [load])

  const addAdmin = async (event) => {
    event.preventDefault()
    if (form.password.length < 6) return setError('Password must be at least 6 characters')
    if (form.password !== form.confirm) return setError('Passwords do not match')
    setBusy(true)
    setError('')
    try {
      await api('/api/admins', { method: 'POST', body: { name: form.name, username: form.username, password: form.password } })
      setAdding(false)
      setNotice(`${form.name || form.username} can now sign in`)
      setForm(EMPTY_ADMIN)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const changePassword = async (event) => {
    event.preventDefault()
    if (passwordForm.password.length < 6) return setError('Password must be at least 6 characters')
    if (passwordForm.password !== passwordForm.confirm) return setError('Passwords do not match')
    setBusy(true)
    setError('')
    try {
      await api(`/api/admins/${passwordFor.id}/password`, { method: 'POST', body: { password: passwordForm.password } })
      setNotice(`Password changed for ${passwordFor.name}`)
      setPasswordFor(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const removeAdmin = async (admin) => {
    try {
      await api(`/api/admins/${admin.id}`, { method: 'DELETE' })
      setNotice(`${admin.name} was removed`)
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  const sliderOpen = adding || Boolean(passwordFor)

  if (!loaded) return <PageLoader label="Loading admins…" />

  return (
    <div className="space-y-5 max-w-3xl">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Admins</h1>
          <p className="text-sm text-slate-500 mt-1">People who can sign in to this portal.</p>
        </div>
        <button
          type="button"
          onClick={() => { setAdding(true); setForm(EMPTY_ADMIN); setError(''); setNotice('') }}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 text-white font-bold px-4 py-2.5 shadow-sm shadow-indigo-600/20 hover:bg-indigo-700"
        >
          <HiOutlinePlus className="w-5 h-5" />
          Add admin
        </button>
      </header>
      {notice && (
        <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800">
          <HiOutlineCheckCircle className="w-5 h-5" /> {notice}
        </p>
      )}
      {error && !sliderOpen && <p className="text-sm text-red-600">{error}</p>}
      <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
        {admins.map((admin) => {
          const me = admin.id === currentUser.id
          return (
            <div key={admin.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white font-extrabold">
                {(admin.name || admin.username).slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-slate-900">
                  {admin.name}
                  {me && <span className="ml-2 text-[11px] font-bold uppercase tracking-wide text-indigo-700 bg-indigo-100 rounded-full px-2 py-0.5">You</span>}
                </p>
                <p className="text-sm text-slate-500">@{admin.username}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => { setPasswordFor(admin); setPasswordForm({ password: '', confirm: '' }); setError(''); setNotice('') }}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
                >
                  Change password
                </button>
                {!me && (
                  <button
                    type="button"
                    onClick={() => setConfirm({
                      title: 'Remove admin',
                      message: `Remove ${admin.name}? They will be signed out and can no longer use this portal.`,
                      run: () => removeAdmin(admin),
                    })}
                    className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-bold text-rose-700 hover:bg-rose-50"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
      <Slider
        open={adding}
        title="Add admin"
        subtitle="They sign in with this username and password."
        submitLabel="Add admin"
        busy={busy}
        error={adding ? error : ''}
        onSubmit={addAdmin}
        onClose={() => setAdding(false)}
      >
        <Field label="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <Field
          label="Username"
          hint="Letters, numbers, dots, dashes, or underscores."
          value={form.username}
          onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase() })}
          autoComplete="off"
          required
        />
        <Field label="Password" type="password" hint="At least 6 characters." value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" required />
        <Field label="Confirm password" type="password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} autoComplete="new-password" required />
      </Slider>
      <Slider
        open={Boolean(passwordFor)}
        title="Change password"
        subtitle={passwordFor ? `${passwordFor.name} (@${passwordFor.username})` : ''}
        submitLabel="Save password"
        busy={busy}
        error={passwordFor ? error : ''}
        onSubmit={changePassword}
        onClose={() => setPasswordFor(null)}
      >
        <Field label="New password" type="password" hint="At least 6 characters." value={passwordForm.password} onChange={(e) => setPasswordForm({ ...passwordForm, password: e.target.value })} autoComplete="new-password" required />
        <Field label="Confirm password" type="password" value={passwordForm.confirm} onChange={(e) => setPasswordForm({ ...passwordForm, confirm: e.target.value })} autoComplete="new-password" required />
      </Slider>
      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.title || ''}
        message={confirm?.message || ''}
        confirmLabel="Remove"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          const action = confirm?.run
          setConfirm(null)
          if (action) await action()
        }}
      />
    </div>
  )
}

export default function App() {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)
  const [page, setPage] = useState('dashboard')

  useEffect(() => {
    if (!getToken()) {
      setReady(true)
      return
    }
    api('/api/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => setToken(null))
      .finally(() => setReady(true))
  }, [])

  if (!ready) return <PageLoader fullScreen />
  if (!user) return <LoginScreen onSuccess={setUser} />

  return (
    <Shell
      user={user}
      page={page}
      setPage={setPage}
      onLogout={() => {
        setToken(null)
        setUser(null)
      }}
    >
      {page === 'dashboard' && <Dashboard user={user} onNavigate={setPage} />}
      {page === 'clients' && <ClientsPage />}
      {page === 'tickets' && <TicketsPage />}
      {page === 'admins' && <AdminsPage currentUser={user} />}
    </Shell>
  )
}
