import express from 'express'
import cors from 'cors'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import dotenv from 'dotenv'
import { CONTROL_PAGES, defaultPages, normalizePages } from './pages.js'
import { resolveEnvFile, writeClientEnv } from './envFile.js'
import {
  ensureFirstAdmin,
  getStore,
  hashKey,
  newId,
  newLicenseKey,
  publicClient,
  updateStore,
} from './store.js'

dotenv.config()

const PORT = Number(process.env.PORT) || 4100
const JWT_SECRET = process.env.JWT_SECRET || 'billing-admin-dev-secret'
const app = express()
// Any origin is allowed: auth uses a bearer token header, never cookies.
app.use(cors())
app.use(express.json({ limit: '2mb' }))

app.get(['/', '/api'], (req, res) => {
  res.json({ ok: true, service: 'billing-admin' })
})

app.use(async (req, res, next) => {
  try {
    await whenReady()
    next()
  } catch (err) {
    console.error('Startup failed:', err)
    res.status(503).json({ ok: false, error: `Database not reachable: ${err.message}` })
  }
})

function ok(res, data, status = 200) {
  return res.status(status).json({ ok: true, data })
}

function fail(res, message, status = 400) {
  return res.status(status).json({ ok: false, error: message })
}

function signAdmin(admin) {
  return jwt.sign({ sub: admin.id, username: admin.username }, JWT_SECRET, { expiresIn: '7d' })
}

async function requireAdmin(req, res, next) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) return fail(res, 'Authentication required', 401)
  try {
    const payload = jwt.verify(token, JWT_SECRET)
    const data = await getStore()
    const admin = data.admins.find((item) => item.id === payload.sub)
    if (!admin) return fail(res, 'Invalid session', 401)
    req.admin = { id: admin.id, username: admin.username, name: admin.name }
    next()
  } catch {
    return fail(res, 'Invalid or expired token', 401)
  }
}

async function requireLicense(req, res, next) {
  const key = String(req.headers['x-license-key'] || '').trim()
  if (!key) return fail(res, 'License key required', 401)
  const data = await getStore()
  const client = data.clients.find((item) => item.licenseKeyHash === hashKey(key))
  if (!client) return fail(res, 'Invalid license key', 401)
  req.client = client
  next()
}

function slugify(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

function controlUrl() {
  return String(process.env.PUBLIC_CONTROL_URL || `http://localhost:${PORT}/api`).replace(/\/$/, '')
}

function policyFor(client) {
  const pending = client.passwordReset?.status !== 'applied' && client.passwordReset?.password
  return {
    enforced: true,
    clientId: client.clientId,
    clientName: client.name,
    suspended: client.status === 'suspended',
    lockMessage: client.lockMessage || 'This billing app is paused. Please contact support.',
    pages: normalizePages(client.pages),
    passwordReset: pending
      ? { username: client.passwordReset.username, password: client.passwordReset.password }
      : null,
  }
}

// A hosted admin cannot reach shop folders, so keys are shown once instead of written.
const canWriteEnv = !process.env.VERCEL && process.env.WRITE_CLIENT_ENV !== 'false'

async function saveLicenseToBackend(client, licenseKey) {
  if (!canWriteEnv || !client.envPath) return ''
  const envFile = resolveEnvFile(client.envPath)
  await writeClientEnv(envFile, {
    CONTROL_API_URL: controlUrl(),
    CLIENT_ID: client.clientId,
    LICENSE_KEY: licenseKey,
  })
  client.envPath = envFile
  return envFile
}

function keyResult(client, licenseKey, envFile) {
  if (envFile) return { client: publicClient(client), envFile }
  return {
    client: publicClient(client),
    envFile: '',
    licenseKey,
    shopEnv: { CONTROL_API_URL: controlUrl(), CLIENT_ID: client.clientId, LICENSE_KEY: licenseKey },
  }
}

function nextTicketNo(data) {
  const no = data.ticketSeq || 1
  data.ticketSeq = no + 1
  return `TK-${String(no).padStart(4, '0')}`
}

function publicTicket(ticket, clients) {
  const client = clients.find((item) => item.clientId === ticket.clientId)
  return {
    ...ticket,
    clientName: client?.name || ticket.clientId,
  }
}

app.get('/api/health', (req, res) => {
  ok(res, { service: 'billing-admin', ok: true })
})

app.post('/api/auth/login', async (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase()
  const password = String(req.body?.password || '')
  const data = await getStore()
  const admin = data.admins.find((item) => item.username === username)
  if (!admin || !bcrypt.compareSync(password, admin.passwordHash)) {
    return fail(res, 'Invalid username or password', 401)
  }
  return ok(res, {
    token: signAdmin(admin),
    user: { id: admin.id, username: admin.username, name: admin.name },
  })
})

app.get('/api/auth/me', requireAdmin, (req, res) => {
  return ok(res, { user: req.admin })
})

function publicAdmin(admin) {
  return { id: admin.id, username: admin.username, name: admin.name, createdAt: admin.createdAt || null }
}

app.get('/api/admins', requireAdmin, async (req, res) => {
  const data = await getStore()
  return ok(res, { admins: data.admins.map(publicAdmin) })
})

app.post('/api/admins', requireAdmin, async (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase()
  const name = String(req.body?.name || '').trim() || username
  const password = String(req.body?.password || '')
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    return fail(res, 'Username must be 3-32 letters, numbers, dots, dashes, or underscores')
  }
  if (password.length < 6) return fail(res, 'Password must be at least 6 characters')
  const created = await updateStore((data) => {
    if (data.admins.some((admin) => admin.username === username)) return null
    const admin = {
      id: newId('adm'),
      username,
      name,
      passwordHash: bcrypt.hashSync(password, 10),
      createdAt: new Date().toISOString(),
    }
    data.admins.push(admin)
    return publicAdmin(admin)
  })
  if (!created) return fail(res, 'That username is already taken', 409)
  return ok(res, { admin: created }, 201)
})

app.post('/api/admins/:id/password', requireAdmin, async (req, res) => {
  const password = String(req.body?.password || '')
  if (password.length < 6) return fail(res, 'Password must be at least 6 characters')
  const updated = await updateStore((data) => {
    const admin = data.admins.find((item) => item.id === req.params.id)
    if (!admin) return null
    admin.passwordHash = bcrypt.hashSync(password, 10)
    return publicAdmin(admin)
  })
  if (!updated) return fail(res, 'Admin not found', 404)
  return ok(res, { admin: updated })
})

app.delete('/api/admins/:id', requireAdmin, async (req, res) => {
  if (req.params.id === req.admin.id) return fail(res, 'You cannot remove your own account')
  const result = await updateStore((data) => {
    const index = data.admins.findIndex((item) => item.id === req.params.id)
    if (index === -1) return 'missing'
    if (data.admins.length <= 1) return 'last'
    data.admins.splice(index, 1)
    return 'ok'
  })
  if (result === 'missing') return fail(res, 'Admin not found', 404)
  if (result === 'last') return fail(res, 'At least one admin is required')
  return ok(res, { removed: true })
})

app.get('/api/dashboard', requireAdmin, async (req, res) => {
  const data = await getStore()
  const now = Date.now()
  const online = data.clients.filter((client) => {
    if (!client.lastSeenAt) return false
    return now - new Date(client.lastSeenAt).getTime() < 5 * 60 * 1000
  }).length
  const openTickets = data.tickets.filter((ticket) => ticket.status !== 'resolved')
  return ok(res, {
    clients: data.clients.length,
    online,
    suspended: data.clients.filter((client) => client.status === 'suspended').length,
    openTickets: openTickets.length,
    recentTickets: openTickets
      .slice()
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      .slice(0, 6)
      .map((ticket) => publicTicket(ticket, data.clients)),
    clientsPreview: data.clients.map((client) => publicClient(client)),
  })
})

app.get('/api/clients', requireAdmin, async (req, res) => {
  const data = await getStore()
  const clients = data.clients.map((client) => {
    const tickets = data.tickets.filter((ticket) => ticket.clientId === client.clientId)
    return {
      ...publicClient(client),
      openTickets: tickets.filter((ticket) => ticket.status !== 'resolved').length,
    }
  })
  return ok(res, { clients, pages: CONTROL_PAGES })
})

app.post('/api/clients', requireAdmin, async (req, res) => {
  const name = String(req.body?.name || '').trim()
  if (!name) return fail(res, 'Client name is required')
  const requestedId = slugify(req.body?.clientId || name)
  if (!requestedId) return fail(res, 'Client id is required')

  const created = await updateStore(async (data) => {
    if (data.clients.some((client) => client.clientId === requestedId)) {
      const err = new Error('That client id already exists')
      err.status = 409
      throw err
    }
    const licenseKey = newLicenseKey()
    const now = new Date().toISOString()
    const client = {
      id: newId('cli'),
      clientId: requestedId,
      name,
      contactName: String(req.body?.contactName || '').trim(),
      phone: String(req.body?.phone || '').trim(),
      email: String(req.body?.email || '').trim(),
      notes: String(req.body?.notes || '').trim(),
      envPath: canWriteEnv && req.body?.envPath ? resolveEnvFile(req.body.envPath) : '',
      licenseKeyHash: hashKey(licenseKey),
      licenseKeyLast4: licenseKey.slice(-4),
      status: 'active',
      lockMessage: 'This billing app is paused. Please contact support.',
      pages: defaultPages(),
      passwordReset: null,
      lastSeenAt: null,
      storeName: '',
      version: '',
      createdAt: now,
      updatedAt: now,
    }
    const envFile = await saveLicenseToBackend(client, licenseKey)
    data.clients.push(client)
    return keyResult(client, licenseKey, envFile)
  }).catch((err) => err)

  if (created instanceof Error) return fail(res, created.message, created.status || 400)
  return ok(res, created, 201)
})

app.get('/api/clients/:id', requireAdmin, async (req, res) => {
  const data = await getStore()
  const client = data.clients.find((item) => item.id === req.params.id)
  if (!client) return fail(res, 'Client not found', 404)
  const tickets = data.tickets
    .filter((ticket) => ticket.clientId === client.clientId)
    .map((ticket) => publicTicket(ticket, data.clients))
  return ok(res, { client: publicClient(client), tickets, pages: CONTROL_PAGES })
})

app.patch('/api/clients/:id', requireAdmin, async (req, res) => {
  const updated = await updateStore((data) => {
    const client = data.clients.find((item) => item.id === req.params.id)
    if (!client) return null
    if (req.body?.name !== undefined) {
      client.name = String(req.body.name).trim() || client.name
      client.autoName = false
    }
    if (req.body?.contactName !== undefined) client.contactName = String(req.body.contactName).trim()
    if (req.body?.phone !== undefined) client.phone = String(req.body.phone).trim()
    if (req.body?.email !== undefined) client.email = String(req.body.email).trim()
    if (req.body?.notes !== undefined) client.notes = String(req.body.notes).trim()
    if (req.body?.lockMessage !== undefined) {
      client.lockMessage = String(req.body.lockMessage).trim() || client.lockMessage
    }
    if (req.body?.status === 'active' || req.body?.status === 'suspended') {
      client.status = req.body.status
    }
    if (req.body?.pages) client.pages = normalizePages({ ...client.pages, ...req.body.pages })
    if (canWriteEnv && req.body?.envPath) client.envPath = resolveEnvFile(req.body.envPath)
    client.updatedAt = new Date().toISOString()
    return publicClient(client)
  })
  if (!updated) return fail(res, 'Client not found', 404)
  return ok(res, { client: updated })
})

app.post('/api/clients/:id/rotate-key', requireAdmin, async (req, res) => {
  try {
    const result = await updateStore(async (data) => {
      const client = data.clients.find((item) => item.id === req.params.id)
      if (!client) return null
      const licenseKey = newLicenseKey()
      const envFile = await saveLicenseToBackend(client, licenseKey)
      client.licenseKeyHash = hashKey(licenseKey)
      client.licenseKeyLast4 = licenseKey.slice(-4)
      client.updatedAt = new Date().toISOString()
      return keyResult(client, licenseKey, envFile)
    })
    if (!result) return fail(res, 'Client not found', 404)
    return ok(res, result)
  } catch (err) {
    return fail(res, err.message, err.status || 500)
  }
})

app.post('/api/clients/:id/reset-password', requireAdmin, async (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase()
  const password = String(req.body?.password || '')
  if (!username) return fail(res, 'Username is required')
  if (password.length < 4) return fail(res, 'Password must be at least 4 characters')
  const updated = await updateStore((data) => {
    const client = data.clients.find((item) => item.id === req.params.id)
    if (!client) return null
    const now = new Date().toISOString()
    client.passwordReset = { username, password, status: 'pending', requestedAt: now }
    client.updatedAt = now
    return publicClient(client)
  })
  if (!updated) return fail(res, 'Client not found', 404)
  return ok(res, { client: updated })
})

app.get('/api/tickets', requireAdmin, async (req, res) => {
  const data = await getStore()
  let tickets = data.tickets.map((ticket) => publicTicket(ticket, data.clients))
  if (req.query.status && req.query.status !== 'all') {
    tickets = tickets.filter((ticket) => ticket.status === req.query.status)
  }
  if (req.query.clientId) {
    tickets = tickets.filter((ticket) => ticket.clientId === req.query.clientId)
  }
  tickets.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
  return ok(res, { tickets })
})

app.get('/api/tickets/:id', requireAdmin, async (req, res) => {
  const data = await getStore()
  const ticket = data.tickets.find((item) => item.id === req.params.id)
  if (!ticket) return fail(res, 'Ticket not found', 404)
  return ok(res, { ticket: publicTicket(ticket, data.clients) })
})

app.patch('/api/tickets/:id', requireAdmin, async (req, res) => {
  const status = req.body?.status
  if (status && !['open', 'in-progress', 'resolved'].includes(status)) {
    return fail(res, 'Invalid status')
  }
  const updated = await updateStore((data) => {
    const ticket = data.tickets.find((item) => item.id === req.params.id)
    if (!ticket) return null
    if (status) ticket.status = status
    ticket.updatedAt = new Date().toISOString()
    return publicTicket(ticket, data.clients)
  })
  if (!updated) return fail(res, 'Ticket not found', 404)
  return ok(res, { ticket: updated })
})

app.post('/api/tickets/:id/replies', requireAdmin, async (req, res) => {
  const body = String(req.body?.body || '').trim()
  if (!body) return fail(res, 'Reply is required')
  const updated = await updateStore((data) => {
    const ticket = data.tickets.find((item) => item.id === req.params.id)
    if (!ticket) return null
    const now = new Date().toISOString()
    ticket.messages.push({
      id: newId('msg'),
      author: 'admin',
      authorName: req.admin.name,
      body,
      createdAt: now,
    })
    if (ticket.status === 'open') ticket.status = 'in-progress'
    ticket.updatedAt = now
    return publicTicket(ticket, data.clients)
  })
  if (!updated) return fail(res, 'Ticket not found', 404)
  return ok(res, { ticket: updated })
})

// New shop deployments add themselves. The shop generates its own install id and
// license key, so retries and parallel serverless instances always agree on one client.
app.post('/api/ingest/register', async (req, res) => {
  const token = process.env.REGISTRATION_TOKEN
  if (!token) return fail(res, 'Self-registration is turned off on the admin server', 403)
  if (String(req.headers['x-registration-token'] || '') !== token) return fail(res, 'Invalid registration token', 401)

  const installId = String(req.body?.installId || '').trim()
  const licenseKey = String(req.body?.licenseKey || '').trim()
  if (!/^[a-z0-9-]{12,80}$/i.test(installId) || licenseKey.length < 24) return fail(res, 'Invalid registration')
  const name = String(req.body?.name || '').trim().slice(0, 120) || 'New shop'

  const result = await updateStore((data) => {
    const existing = data.clients.find((client) => client.installId === installId)
    if (existing) {
      return existing.licenseKeyHash === hashKey(licenseKey) ? { client: existing } : { conflict: true }
    }
    const base = slugify(name) || 'shop'
    let clientId = base
    for (let n = 2; data.clients.some((client) => client.clientId === clientId); n += 1) clientId = `${base}-${n}`
    const now = new Date().toISOString()
    const client = {
      id: newId('cli'),
      clientId,
      installId,
      autoName: true,
      name,
      contactName: '',
      phone: '',
      email: '',
      notes: String(req.body?.siteUrl || '').trim().slice(0, 200),
      envPath: '',
      licenseKeyHash: hashKey(licenseKey),
      licenseKeyLast4: licenseKey.slice(-4),
      status: 'active',
      lockMessage: 'This billing app is paused. Please contact support.',
      pages: defaultPages(),
      passwordReset: null,
      lastSeenAt: now,
      storeName: '',
      version: '',
      createdAt: now,
      updatedAt: now,
    }
    data.clients.push(client)
    return { client, created: true }
  })

  if (result.conflict) return fail(res, 'This install is already registered with a different key', 409)
  return ok(res, { clientId: result.client.clientId, clientName: result.client.name }, result.created ? 201 : 200)
})

app.post('/api/ingest/heartbeat', requireLicense, async (req, res) => {
  const updated = await updateStore((data) => {
    const client = data.clients.find((item) => item.id === req.client.id)
    client.lastSeenAt = new Date().toISOString()
    if (req.body?.storeName) client.storeName = String(req.body.storeName).slice(0, 120)
    if (client.autoName && client.storeName) {
      client.name = client.storeName
      client.autoName = false
    }
    if (req.body?.version) client.version = String(req.body.version).slice(0, 40)
    client.updatedAt = client.lastSeenAt
    return policyFor(client)
  })
  return ok(res, updated)
})

app.get('/api/ingest/policy', requireLicense, async (req, res) => {
  await updateStore((data) => {
    const client = data.clients.find((item) => item.id === req.client.id)
    client.lastSeenAt = new Date().toISOString()
  })
  const data = await getStore()
  const client = data.clients.find((item) => item.id === req.client.id)
  return ok(res, policyFor(client))
})

app.get('/api/ingest/tickets', requireLicense, async (req, res) => {
  const data = await getStore()
  const tickets = data.tickets
    .filter((ticket) => ticket.clientId === req.client.clientId)
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
  return ok(res, { tickets })
})

app.post('/api/ingest/tickets', requireLicense, async (req, res) => {
  const subject = String(req.body?.subject || '').trim()
  const description = String(req.body?.description || '').trim()
  if (!subject) return fail(res, 'Subject is required')
  const ticket = await updateStore((data) => {
    const now = new Date().toISOString()
    const entry = {
      id: newId('tkt'),
      ticketNo: nextTicketNo(data),
      clientId: req.client.clientId,
      subject,
      description,
      category: String(req.body?.category || 'other'),
      priority: String(req.body?.priority || 'medium'),
      status: 'open',
      source: 'support',
      raisedBy: {
        name: String(req.body?.raisedBy?.name || 'Shop user').slice(0, 80),
        role: String(req.body?.raisedBy?.role || 'user').slice(0, 40),
      },
      messages: [],
      createdAt: now,
      updatedAt: now,
    }
    data.tickets.unshift(entry)
    return entry
  })
  return ok(res, { ticket }, 201)
})

app.post('/api/ingest/tickets/:id/replies', requireLicense, async (req, res) => {
  const body = String(req.body?.body || '').trim()
  if (!body) return fail(res, 'Reply is required')
  const updated = await updateStore((data) => {
    const ticket = data.tickets.find(
      (item) => item.id === req.params.id && item.clientId === req.client.clientId
    )
    if (!ticket) return null
    const now = new Date().toISOString()
    ticket.messages.push({
      id: newId('msg'),
      author: 'client',
      authorName: String(req.body?.authorName || 'Shop user').slice(0, 80),
      body,
      createdAt: now,
    })
    if (ticket.status === 'resolved') ticket.status = 'open'
    ticket.updatedAt = now
    return ticket
  })
  if (!updated) return fail(res, 'Ticket not found', 404)
  return ok(res, { ticket: updated })
})

app.patch('/api/ingest/tickets/:id', requireLicense, async (req, res) => {
  const status = req.body?.status
  if (!['open', 'in-progress', 'resolved'].includes(status)) return fail(res, 'Invalid status')
  const updated = await updateStore((data) => {
    const ticket = data.tickets.find(
      (item) => item.id === req.params.id && item.clientId === req.client.clientId
    )
    if (!ticket) return null
    ticket.status = status
    ticket.updatedAt = new Date().toISOString()
    return ticket
  })
  if (!updated) return fail(res, 'Ticket not found', 404)
  return ok(res, { ticket: updated })
})

app.delete('/api/ingest/tickets/:id', requireLicense, async (req, res) => {
  const removed = await updateStore((data) => {
    const before = data.tickets.length
    data.tickets = data.tickets.filter(
      (ticket) => !(ticket.id === req.params.id && ticket.clientId === req.client.clientId)
    )
    return data.tickets.length < before
  })
  if (!removed) return fail(res, 'Ticket not found', 404)
  return ok(res, { deleted: true })
})

app.delete('/api/ingest/tickets', requireLicense, async (req, res) => {
  await updateStore((data) => {
    data.tickets = data.tickets.filter((ticket) => ticket.clientId !== req.client.clientId)
  })
  return ok(res, { cleared: true })
})

app.post('/api/ingest/password-reset/ack', requireLicense, async (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase()
  await updateStore((data) => {
    const client = data.clients.find((item) => item.id === req.client.id)
    if (!client?.passwordReset || client.passwordReset.username !== username) return
    client.passwordReset = {
      username,
      status: 'applied',
      requestedAt: client.passwordReset.requestedAt,
      appliedAt: new Date().toISOString(),
    }
    client.updatedAt = client.passwordReset.appliedAt
  })
  return ok(res, { applied: true })
})

app.post('/api/ingest/errors', requireLicense, async (req, res) => {
  const message = String(req.body?.message || '').trim().slice(0, 300)
  const detail = String(req.body?.detail || '').trim().slice(0, 2000)
  const page = String(req.body?.path || '').trim().slice(0, 120)
  if (!message) return fail(res, 'Error message is required')

  const ticket = await updateStore((data) => {
    const cutoff = Date.now() - 60 * 60 * 1000
    const existing = data.tickets.find((item) => {
      return (
        item.clientId === req.client.clientId &&
        item.source === 'error' &&
        item.status !== 'resolved' &&
        item.subject === `App error: ${message}` &&
        new Date(item.updatedAt).getTime() > cutoff
      )
    })
    const now = new Date().toISOString()
    if (existing) {
      existing.updatedAt = now
      existing.messages.push({
        id: newId('msg'),
        author: 'client',
        authorName: 'App',
        body: detail || message,
        createdAt: now,
      })
      return existing
    }
    const entry = {
      id: newId('tkt'),
      ticketNo: nextTicketNo(data),
      clientId: req.client.clientId,
      subject: `App error: ${message}`,
      description: [page ? `Page: ${page}` : '', detail || message].filter(Boolean).join('\n\n'),
      category: 'other',
      priority: 'high',
      status: 'open',
      source: 'error',
      raisedBy: { name: 'Billing app', role: 'system' },
      messages: [],
      createdAt: now,
      updatedAt: now,
    }
    data.tickets.unshift(entry)
    return entry
  })
  return ok(res, { ticket }, 201)
})

app.use((req, res) => {
  res.status(404).json({
    ok: false,
    error: `No route for ${req.method} ${req.originalUrl || '(empty path)'}`,
    matchedPath: req.headers['x-matched-path'] || null,
  })
})

app.use((err, req, res, next) => {
  console.error(err)
  if (res.headersSent) return next(err)
  return fail(res, err.message || 'Server error', err.status || 500)
})

let ready = null
function whenReady() {
  if (!ready) {
    ready = ensureFirstAdmin().catch((err) => {
      ready = null
      throw err
    })
  }
  return ready
}

if (!process.env.VERCEL) {
  await whenReady()
  app.listen(PORT, () => {
    console.log(`Billing admin API running on http://localhost:${PORT} (MongoDB: ${process.env.MONGODB_DB || 'billing-admin'})`)
  })
}

// Express rejects an empty request path before any middleware runs.
export default function handler(req, res) {
  if (!req.url || !req.url.startsWith('/')) req.url = `/${req.url || ''}`
  return app(req, res)
}
