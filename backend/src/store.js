import { mkdir, readFile, writeFile } from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import { defaultPages } from './pages.js'

const root = path.dirname(fileURLToPath(import.meta.url))
const dataDir = path.join(root, '..', 'data')
const dataFile = path.join(dataDir, 'store.json')

let cache = null
let queue = Promise.resolve()

export const DEV_LICENSE_KEY = 'dev-license-local-demo'

function emptyStore() {
  return { admins: [], clients: [], tickets: [], ticketSeq: 1 }
}

export function hashKey(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex')
}

export function newId(prefix) {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`
}

export function newLicenseKey() {
  return `lic_${crypto.randomBytes(18).toString('hex')}`
}

async function readStore() {
  if (cache) return cache
  try {
    const raw = await readFile(dataFile, 'utf8')
    cache = JSON.parse(raw)
  } catch {
    cache = emptyStore()
  }
  if (!cache.admins) cache.admins = []
  if (!cache.clients) cache.clients = []
  if (!cache.tickets) cache.tickets = []
  if (!cache.ticketSeq) cache.ticketSeq = 1
  return cache
}

async function writeStore(data) {
  await mkdir(dataDir, { recursive: true })
  await writeFile(dataFile, JSON.stringify(data, null, 2))
  cache = data
}

export function updateStore(mutator) {
  const run = queue.then(async () => {
    const data = await readStore()
    const result = await mutator(data)
    await writeStore(data)
    return result
  })
  queue = run.catch(() => {})
  return run
}

export async function getStore() {
  await queue
  return readStore()
}

export function publicClient(client) {
  const { licenseKeyHash, passwordReset, ...rest } = client
  return {
    ...rest,
    passwordReset: passwordReset?.username
      ? {
          username: passwordReset.username,
          status: passwordReset.status || 'pending',
          requestedAt: passwordReset.requestedAt || null,
          appliedAt: passwordReset.appliedAt || null,
        }
      : null,
  }
}

export async function seedStore() {
  await updateStore((data) => {
    const username = String(process.env.ADMIN_USERNAME || 'naga').trim().toLowerCase()
    const password = String(process.env.ADMIN_PASSWORD || '12345')
    const name = String(process.env.ADMIN_NAME || 'Naga').trim()
    if (!data.admins.some((admin) => admin.username === username)) {
      data.admins.push({
        id: 'adm-1',
        username,
        passwordHash: bcrypt.hashSync(password, 10),
        name,
      })
    }

    if (!data.clients.some((client) => client.clientId === 'local-demo')) {
      const now = new Date().toISOString()
      data.clients.push({
        id: 'cli-local-demo',
        clientId: 'local-demo',
        name: 'Local demo shop',
        contactName: '',
        phone: '',
        email: '',
        notes: 'Sample client stored in the local JSON file.',
        licenseKeyHash: hashKey(DEV_LICENSE_KEY),
        licenseKeyLast4: DEV_LICENSE_KEY.slice(-4),
        status: 'active',
        lockMessage: 'This billing app is paused. Please contact support.',
        pages: defaultPages(),
        passwordReset: null,
        lastSeenAt: null,
        storeName: '',
        version: '',
        createdAt: now,
        updatedAt: now,
      })
    }
  })
}
