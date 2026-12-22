import axios from 'axios'

// The login lives in an httpOnly cookie that the server sets: JavaScript on the page (an attacker's injected script too) cannot read it.
// All we keep here is a harmless flag "someone is signed in on this device", so the app knows whether to ask the server who it is.
const mem = {}
const ls = {
  get: (k) => {
    try {
      return localStorage.getItem(k)
    } catch {
      return mem[k] || null
    }
  },
  set: (k, v) => {
    try {
      v ? localStorage.setItem(k, v) : localStorage.removeItem(k)
    } catch {
      mem[k] = v
    }
  },
}
export const API_URL = import.meta.env?.VITE_API_URL || 'http://localhost:5000/api'

let sessionAt = 0 // when this device last signed in or changed its login
export const hasSession = () => ls.get('tf_session') === '1'
export const setSession = (on) => {
  sessionAt = Date.now()
  ls.set('tf_session', on ? '1' : null)
}
// older versions kept the login token itself in localStorage: boot() turns it into the cookie once, then forgets it
export const legacyToken = () => ls.get('tf_token')
export const clearLegacyToken = () => ls.set('tf_token', null)

let onAuthFail = () => {}
export const setAuthFailHandler = (f) => {
  onAuthFail = f
}

// withCredentials: the cookie is also sent when the API is on another address (local development). The header proves a request comes from our own page.
export const api = axios.create({ baseURL: API_URL, withCredentials: true, headers: { 'X-Requested-With': 'teamflow' } })
api.interceptors.request.use((c) => {
  c.metadata = { t: Date.now() }
  return c
})
api.interceptors.response.use(
  (r) => r,
  (e) => {
    // a request that started before the login changed (just before a password change) must not sign this device out
    const older = (e.config?.metadata?.t || 0) < sessionAt
    if (e.response?.status === 401 && hasSession() && !older && !/\/auth\/(login|register|admin|session|logout)/.test(e.config?.url || '')) onAuthFail()
    return Promise.reject(e)
  }
)
