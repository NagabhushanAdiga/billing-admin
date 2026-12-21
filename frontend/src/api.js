const TOKEN_KEY = 'billing_admin_token'
const API_BASE = String(import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

export async function api(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (auth) {
    const token = getToken()
    if (token) headers.Authorization = `Bearer ${token}`
  }
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const payload = await res.json().catch(() => ({ ok: false, error: 'Request failed' }))
  if (!res.ok || payload.ok === false) {
    const err = new Error(payload.error || 'Request failed')
    err.status = res.status
    throw err
  }
  return payload.data
}
