import { io } from 'socket.io-client'
import { API_URL } from './api'

let s = null
export const disconnectSocket = () => { if (s) s.close(); s = null }
export const connectSocket = (token, handlers) => {
  disconnectSocket()
  s = io(API_URL.replace(/\/api\/?$/, ''), { auth: { token }, transports: ['websocket', 'polling'] })
  Object.entries(handlers).forEach(([event, fn]) => s.on(event, fn))
  return s
}
export const socketId = () => s?.id || ''
// used when the connection reconnects later
export const setSocketToken = (token) => { if (s) s.auth = { token } }
