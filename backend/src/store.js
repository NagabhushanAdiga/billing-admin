import bcrypt from 'bcryptjs'
import crypto from 'crypto'

const COLLECTIONS = ['admins', 'clients', 'tickets']

let queue = Promise.resolve()
let mongo = null
let saved = null

export function hashKey(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex')
}

export function newId(prefix) {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`
}

export function newLicenseKey() {
  return `lic_${crypto.randomBytes(18).toString('hex')}`
}

function snapshotOf(data) {
  const snap = { ticketSeq: data.ticketSeq }
  for (const name of COLLECTIONS) {
    snap[name] = new Map(data[name].map((doc) => [doc.id, JSON.stringify(doc)]))
  }
  return snap
}

let mongoPromise = null
function connectMongo() {
  if (!process.env.MONGODB_URI) {
    return Promise.reject(new Error('MONGODB_URI is not set. Add your MongoDB connection string to the environment.'))
  }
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

// Re-read on every call because serverless hosts run several copies at once.
async function readStore() {
  mongo = await connectMongo()
  const [admins, clients, tickets, meta] = await Promise.all([
    ...COLLECTIONS.map((name) => mongo.collection(name).find({}, { projection: { _id: 0 } }).toArray()),
    mongo.collection('meta').findOne({ _id: 'store' }),
  ])
  const data = { admins, clients, tickets, ticketSeq: meta?.ticketSeq || 1 }
  saved = snapshotOf(data)
  return data
}

async function writeStore(data) {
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

// Creates the first admin from ADMIN_USERNAME / ADMIN_PASSWORD when the database has none.
export async function ensureFirstAdmin() {
  const username = String(process.env.ADMIN_USERNAME || '').trim().toLowerCase()
  const password = String(process.env.ADMIN_PASSWORD || '')
  if (!username || !password) return
  await updateStore((data) => {
    if (data.admins.length) return
    data.admins.push({
      id: newId('adm'),
      username,
      passwordHash: bcrypt.hashSync(password, 10),
      name: String(process.env.ADMIN_NAME || username).trim(),
    })
  })
}
