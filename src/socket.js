import { io } from 'socket.io-client'
import { API_URL } from './api'

let s = null
export const disconnectSocket = () => { if (s) s.close(); s = null }
// no token here: the browser sends the httpOnly login cookie with the connection by itself
export const connectSocket = (handlers) => {
  disconnectSocket()
  s = io(API_URL.replace(/\/api\/?$/, ''), { withCredentials: true, transports: ['websocket', 'polling'] })
  Object.entries(handlers).forEach(([event, fn]) => s.on(event, fn))
  return s
}
export const socketId = () => s?.id || ''
// fire-and-forget hint to the server (typing...): nothing happens when the connection is down
export const emitSocket = (event, payload) => { if (s?.connected) s.emit(event, payload) }
