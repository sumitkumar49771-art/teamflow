import axios from 'axios'

const mem = {}
const ls = {
  get: (k) => { try { return localStorage.getItem(k) } catch { return mem[k] || null } },
  set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k) } catch { mem[k] = v } },
}
export const API_URL = import.meta.env?.VITE_API_URL || 'http://localhost:5000/api'
export const getToken = () => ls.get('tf_token')
export const setToken = (t) => ls.set('tf_token', t)

let onAuthFail = () => {}
export const setAuthFailHandler = (f) => { onAuthFail = f }

export const api = axios.create({ baseURL: API_URL })
api.interceptors.request.use((c) => { const t = getToken(); if (t) c.headers.Authorization = `Bearer ${t}`; return c })
api.interceptors.response.use((r) => r, (e) => {
  // a request sent with an older token (just before a password change) must not sign this device out
  const current = e.config?.headers?.Authorization === `Bearer ${getToken()}`
  if (e.response?.status === 401 && current && getToken() && !/\/auth\/(login|register)/.test(e.config?.url || '')) onAuthFail()
  return Promise.reject(e)
})
