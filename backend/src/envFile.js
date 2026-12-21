import { mkdir, readFile, writeFile } from 'fs/promises'
import path from 'path'

export function resolveEnvFile(input) {
  const raw = String(input || '').trim().replace(/^["']|["']$/g, '')
  if (!raw) {
    const err = new Error('Backend folder is required')
    err.status = 400
    throw err
  }
  const resolved = path.resolve(raw)
  if (path.basename(resolved).toLowerCase() === '.env') return resolved
  const base = path.basename(resolved).toLowerCase()
  if (base === 'backend') return path.join(resolved, '.env')
  return path.join(resolved, 'backend', '.env')
}

function upsert(text, key, value) {
  const line = `${key}=${value}`
  const pattern = new RegExp(`^${key}=.*$`, 'm')
  if (pattern.test(text)) return text.replace(pattern, line)
  const trimmed = text.replace(/\s*$/, '')
  return `${trimmed}${trimmed ? '\n' : ''}${line}\n`
}

export async function writeClientEnv(envFile, values) {
  let text = ''
  try {
    text = await readFile(envFile, 'utf8')
  } catch (err) {
    if (err.code !== 'ENOENT') throw err
  }
  let next = text
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === null || value === '') continue
    next = upsert(next, key, value)
  }
  await mkdir(path.dirname(envFile), { recursive: true })
  await writeFile(envFile, next.endsWith('\n') ? next : `${next}\n`)
  return envFile
}

export async function readEnvValue(envFile, key) {
  try {
    const text = await readFile(envFile, 'utf8')
    const match = text.match(new RegExp(`^${key}=(.*)$`, 'm'))
    return match ? match[1].trim().replace(/^["']|["']$/g, '') : ''
  } catch {
    return ''
  }
}
