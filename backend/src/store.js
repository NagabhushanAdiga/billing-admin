import { mkdir, readFile, writeFile } from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import { defaultPages } from './pages.js'

const root = path.dirname(fileURLToPath(import.meta.url))
const dataDir = path.join(root, '..', 'data')
const dataFile = path.join(dataDir, 'store.json')

const COLLECTIONS = ['admins', 'clients', 'tickets']

let cache = null
let queue = Promise.resolve()
let mongo = null
let saved = null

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

function normalize(data) {
  const next = data || emptyStore()
  if (!next.admins) next.admins = []
  if (!next.clients) next.clients = []
  if (!next.tickets) next.tickets = []
  if (!next.ticketSeq) next.ticketSeq = 1
  return next
}

async function readJsonFile() {
  try {
    return normalize(JSON.parse(await readFile(dataFile, 'utf8')))
  } catch {
    return null
  }
}

function snapshotOf(data) {
  const snap = { ticketSeq: data.ticketSeq }
  for (const name of COLLECTIONS) {
    snap[name] = new Map(data[name].map((doc) => [doc.id, JSON.stringify(doc)]))
  }
  return snap
}

function emptySnapshot() {
  return { ticketSeq: 0, admins: new Map(), clients: new Map(), tickets: new Map() }
}

export function storageMode() {
  return process.env.MONGODB_URI ? 'mongodb' : 'json'
}

let mongoPromise = null
function connectMongo() {
  if (!mongoPromise) {
    mongoPromise = (async () => {
      const { MongoClient } = await import('mongodb')
      const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 })
      await client.connect()
      return client.db(process.env.MONGODB_DB || 'billing-admin')
    })().catch((err) => {
      mongoPromise = null
      throw err
    })
  }
  return mongoPromise
}

async function loadFromMongo() {
  mongo = await connectMongo()
  const [admins, clients, tickets, meta] = await Promise.all([
    ...COLLECTIONS.map((name) => mongo.collection(name).find({}, { projection: { _id: 0 } }).toArray()),
    mongo.collection('meta').findOne({ _id: 'store' }),
  ])
  const loaded = normalize({ admins, clients, tickets, ticketSeq: meta?.ticketSeq })
  const isEmpty = !admins.length && !clients.length && !tickets.length

  if (isEmpty) {
    const fromFile = await readJsonFile()
    if (fromFile) {
      saved = emptySnapshot()
      await persistMongo(fromFile)
      console.log('Copied backend/data/store.json into MongoDB')
      return fromFile
    }
  }
  saved = snapshotOf(loaded)
  return loaded
}

async function persistMongo(data) {
  const next = snapshotOf(data)
  for (const name of COLLECTIONS) {
    const ops = []
    for (const [id, json] of next[name]) {
      if (saved[name].get(id) !== json) {
        ops.push({ replaceOne: { filter: { _id: id }, replacement: { ...JSON.parse(json), _id: id }, upsert: true } })
      }
    }
    for (const id of saved[name].keys()) {
      if (!next[name].has(id)) ops.push({ deleteOne: { filter: { _id: id } } })
    }
    if (ops.length) await mongo.collection(name).bulkWrite(ops, { ordered: false })
  }
  if (next.ticketSeq !== saved.ticketSeq) {
    await mongo.collection('meta').updateOne({ _id: 'store' }, { $set: { ticketSeq: data.ticketSeq } }, { upsert: true })
  }
  saved = next
}

// MongoDB is re-read on every call because serverless hosts run several copies at once.
async function readStore() {
  if (storageMode() === 'mongodb') {
    cache = await loadFromMongo()
    return cache
  }
  if (!cache) cache = (await readJsonFile()) || emptyStore()
  return cache
}

async function writeStore(data) {
  if (storageMode() === 'mongodb') {
    await persistMongo(data)
  } else {
    await mkdir(dataDir, { recursive: true })
    await writeFile(dataFile, JSON.stringify(data, null, 2))
  }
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

export function getStore() {
  const run = queue.then(readStore)
  queue = run.catch(() => {})
  return run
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
