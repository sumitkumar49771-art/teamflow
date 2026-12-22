import { io } from 'socket.io-client'
import { API_URL } from './api'

let s = null
const auditListeners = new Set()
// the Audit Trail page listens here: a new audit row was saved (the message has no data, the page reloads through the API)
export const onAuditPing = (fn) => {
  auditListeners.add(fn)
  return () => auditListeners.delete(fn)
}
export const disconnectSocket = () => {
  if (s) s.close()
  s = null
}
// no token here: the browser sends the httpOnly login cookie with the connection by itself
export const connectSocket = (handlers) => {
  disconnectSocket()
  s = io(API_URL.replace(/\/api\/?$/, ''), { withCredentials: true, transports: ['websocket', 'polling'] })
  Object.entries(handlers).forEach(([event, fn]) => s.on(event, fn))
  s.on('audit:new', (p) => auditListeners.forEach((fn) => fn(p)))
  return s
}
export const socketId = () => s?.id || ''
// fire-and-forget hint to the server (typing...): nothing happens when the connection is down
export const emitSocket = (event, payload) => {
  if (s?.connected) s.emit(event, payload)
}
