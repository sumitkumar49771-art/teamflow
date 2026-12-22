import { configureStore, createSlice, createAsyncThunk, combineReducers, isRejected, isAnyOf } from '@reduxjs/toolkit'
import { useSelector } from 'react-redux'
import { api, setSession, hasSession, legacyToken, clearLegacyToken, setAuthFailHandler } from './api'
import { connectSocket, disconnectSocket, socketId } from './socket'

export const COLS = ['To Do', 'In Progress', 'Review', 'Done']
export const ACCESS = ['admin', 'member']

// ---- backend → frontend shapes -------------------------------------------
const day = (d) => (d ? String(d).slice(0, 10) : '')
const nUser = (u) => ({
  id: u.id || u._id,
  name: u.name,
  email: u.email,
  role: u.title || 'Member',
  access: u.role,
  avatar: u.avatar,
  joined: u.createdAt || '',
  timezone: u.timezone || '',
  prefs: u.prefs || {},
})
const nProject = (p) => ({
  id: p._id,
  name: p.name,
  desc: p.description || '',
  status: p.status,
  due: day(p.dueDate),
  created: p.createdAt || '',
  owner: p.owner?._id || p.owner,
  ownerName: p.owner?.name || '',
  members: (p.members || []).map((m) => ({ id: m._id || m.id, name: m.name })),
})
const nTask = (t) => ({
  id: t._id,
  title: t.title,
  project: t.project?._id || t.project || '',
  assignee: t.assignee?._id || t.assignee || '',
  priority: t.priority,
  col: t.status,
  due: day(t.dueDate),
  doneAt: day(t.completedAt) || undefined,
  created: t.createdAt || '',
  updated: t.updatedAt || '',
  createdBy: t.createdBy?._id || t.createdBy || '',
})
const nNotif = (n) => ({ id: n._id, text: n.text, title: n.title || '', type: n.type || 'system', time: n.createdAt, read: n.read, link: n.link || '' })
const toTask = (f) => ({
  description: f.desc || undefined,
  title: f.title,
  project: f.project || null,
  assignee: f.assignee || null,
  priority: f.priority,
  status: f.col,
  dueDate: f.due || null,
})
const toProject = (f) => ({ name: f.name, description: f.desc || '', status: f.status, dueDate: f.due || null, members: (f.members || []).map((m) => m.id) })

// ---- thunks ----------------------------------------------------------------
const run =
  (fn) =>
  async (arg, { rejectWithValue, dispatch }) => {
    try {
      return await fn(arg, dispatch)
    } catch (e) {
      return rejectWithValue(e.response?.data?.message || e.message)
    }
  }
const T = (name, fn) => createAsyncThunk(name, run(fn))
let signingOut = Promise.resolve() // a sign-out still on its way must not clear the cookie of the next sign-in
const signIn = (path) => async (body) => {
  await signingOut
  const { data } = await api.post(path, body)
  setSession(true)
  return nUser(data.user)
}

export const boot = createAsyncThunk('auth/boot', async () => {
  const old = legacyToken()
  if (old) {
    // signed in before the cookie login existed: swap the stored token for the cookie once, so nobody is signed out by the update
    try {
      await api.post('/auth/session', null, { headers: { Authorization: `Bearer ${old}` }, timeout: 30000 })
      setSession(true)
    } catch (e) {
      if (!e.response) throw e
    }
    clearLegacyToken()
  }
  if (!hasSession()) return null
  // a sleeping server or a network drop must not sign the person out: retry, and stay signed in unless the server rejects the login
  for (let attempt = 1; ; attempt++) {
    try {
      return nUser((await api.get('/auth/me', { timeout: 30000 })).data.user)
    } catch (e) {
      if (e.response?.status === 401) {
        setSession(false)
        return null
      }
      if (attempt === 3) throw e
      await new Promise((r) => setTimeout(r, attempt * 2000))
    }
  }
})
export const login = T('auth/login', signIn('/auth/login'))
export const register = T('auth/register', signIn('/auth/register'))
export const adminLogin = T('auth/adminLogin', signIn('/auth/admin/login'))
export const adminRegister = T('auth/adminRegister', signIn('/auth/admin/register'))
export const loadAll = T('data/loadAll', async () => {
  const [u, p, t, n] = await Promise.all([api.get('/users'), api.get('/projects'), api.get('/tasks'), api.get('/notifications')])
  return {
    team: u.data.users.map(nUser),
    projects: p.data.projects.map(nProject),
    tasks: t.data.tasks.map(nTask),
    notifications: n.data.notifications.map(nNotif),
  }
})
export const fetchTasks = T('tasks/fetch', async () => (await api.get('/tasks')).data.tasks.map(nTask))
export const addProject = T('projects/add', async (f) => nProject((await api.post('/projects', toProject(f))).data.project))
export const updateProject = T('projects/update', async (f) => nProject((await api.patch(`/projects/${f.id}`, toProject(f))).data.project))
export const leaveProject = T('projects/leave', async ({ id, me }) => {
  await api.post(`/projects/${id}/leave`)
  return { id, me }
})
export const removeProject = T('projects/remove', async (id) => {
  await api.delete(`/projects/${id}`)
  return id
})
export const addTask = T('tasks/add', async (f) => nTask((await api.post('/tasks', toTask(f))).data.task))
export const updateTask = T('tasks/update', async (f) => nTask((await api.patch(`/tasks/${f.id}`, toTask(f))).data.task))
export const removeTask = T('tasks/remove', async (id) => {
  await api.delete(`/tasks/${id}`)
  return id
})
export const setRole = T('team/role', async ({ id, role, title }) => nUser((await api.patch(`/users/${id}/role`, { role, title })).data.user))
export const inviteMember = T('team/invite', async (b) => (await api.post('/users/invite', b)).data)
export const removeMember = T('team/remove', async (id) => {
  await api.delete(`/users/${id}`)
  return id
})
export const updateProfile = T('auth/profile', async (b) => nUser((await api.patch('/users/me', b)).data.user))
export const setPassword = T('auth/password', async (b) => {
  await api.patch('/users/me/password', b, { headers: { 'x-socket-id': socketId() } })
  setSession(true) // every other device is signed out; the answer carried a new login cookie, so this one carries on
})
// preferences (notification switches, theme) and the profile photo
export const savePrefs = T('auth/prefs', async (prefs) => nUser((await api.patch('/users/me', { prefs })).data.user))
export const uploadAvatar = T('auth/avatar', async (file) => {
  const fd = new FormData()
  fd.append('file', file)
  return nUser((await api.post('/users/me/avatar', fd)).data.user)
})
export const logoutOthers = T('auth/logoutAll', async () => {
  await api.post('/users/me/logout-all', null, { headers: { 'x-socket-id': socketId() } })
  setSession(true) // every other device is signed out; the answer carried a new login cookie, so this one carries on
})
// workspace settings (name, logo, who may invite) and what each role may do; read by every signed-in person, changed by admins
export const loadSettings = T('settings/load', async () => (await api.get('/settings')).data)
export const saveWorkspace = T('settings/workspace', async (b) => (await api.patch('/settings/workspace', b)).data.workspace)
export const uploadLogo = T('settings/logo', async (file) => {
  const fd = new FormData()
  fd.append('file', file)
  return (await api.post('/settings/workspace/logo', fd)).data.workspace
})
export const removeLogo = T('settings/logoRemove', async () => (await api.delete('/settings/workspace/logo')).data.workspace)
export const deleteAccount = T('auth/delete', async (_a, dispatch) => {
  await api.delete('/users/me')
  dispatch(logout())
})
export const markAllRead = T('notifs/readAll', async () => {
  await api.patch('/notifications/read-all')
})
export const clearNotifications = T('notifs/clear', async () => {
  await api.delete('/notifications')
})
export const deleteNotification = T('notifs/delete', async (id) => {
  await api.delete(`/notifications/${id}`)
  return id
})
export const loadNotifPrefs = T('notifs/prefsLoad', async () => (await api.get('/notifications/preferences')).data.preferences)
export const saveNotifPrefs = T('notifs/prefsSave', async (changes) => (await api.patch('/notifications/preferences', changes)).data.preferences)
export const loadOlder = T('chat/older', async ({ channel, before }) => (await api.get('/chat/messages', { params: { channel, before } })).data.messages)
export const loadMessages = T('chat/load', async (channel) => (await api.get('/chat/messages', { params: { channel } })).data.messages)
export const sendMessage = T(
  'chat/send',
  async ({ channel, text, replyTo }) => (await api.post('/chat/messages', { channel, text, ...(replyTo ? { replyTo: replyTo.id } : {}) })).data.message
)
// scope 'me' hides it only for me; 'all' (sender only) turns it into "This message was deleted" for everyone
export const reactMessage = T('chat/react', async ({ id, emoji }) => (await api.post(`/chat/messages/${id}/reactions`, { emoji })).data)
export const sendFile = T('chat/sendFile', async ({ channel, file, text, duration }) => {
  const fd = new FormData()
  fd.append('channel', channel)
  fd.append('text', text || '')
  if (duration) fd.append('duration', duration)
  fd.append('file', file)
  return (await api.post('/chat/messages/upload', fd)).data.message
})
export const deleteMessage = T('chat/delete', async ({ id, channel, scope }) => {
  await api.delete(`/chat/messages/${id}`, { params: { scope } })
  return { id, channel, scope }
})

// optimistic drag & drop: move locally first, then confirm with the server
// cards that were just moved to Done get a one-time "stamp" (the card remounts in its new column and reads this)
export const stamped = new Map() // task id -> time
export const moveTask =
  ({ id, col }) =>
  async (dispatch, getState) => {
    const before = getState().tasks.find((x) => x.id === id)
    if (col === 'Done' && before?.col !== 'Done') stamped.set(id, Date.now())
    dispatch(tasksSlice.actions.localMove({ id, col }))
    try {
      dispatch(tasksSlice.actions.upsert(nTask((await api.patch(`/tasks/${id}/move`, { status: col })).data.task)))
      if (col === 'Done' && before?.col !== 'Done') dispatch(uiSlice.actions.notify(`Nice work! "${(before?.title || 'Task').slice(0, 40)}" is done 🎉`))
    } catch (e) {
      dispatch(uiSlice.actions.showToast(e.response?.data?.message || 'Could not move the task'))
      dispatch(fetchTasks())
    } // the card snaps back, and you are told why
  }
// optimistic: mark one notification read locally, then tell the server
export const markRead = (id) => async (dispatch) => {
  dispatch(notifSlice.actions.localRead(id))
  try {
    await api.patch(`/notifications/${id}/read`)
  } catch {
    /* stays read locally; server retries on next load */
  }
}
// after a dropped connection: fetch whatever was missed while offline
const resync = () => (dispatch, getState) => {
  dispatch(loadAll())
  Object.keys(getState().chat).forEach((channel) => dispatch(loadMessages(channel)))
}
export const startSession = () => (dispatch) => {
  dispatch(loadAll())
  let connected = false
  connectSocket({
    connect: () => {
      if (connected) dispatch(resync())
      connected = true
    },
    // the server closed the connection (password changed or account removed): this check signs the device out
    disconnect: (reason) => {
      if (reason === 'io server disconnect') api.get('/auth/me').catch(() => {})
    },
    message: (m) => {
      dispatch(chatSlice.actions.addMessage(m))
      if (m.sender?.id) dispatch(typingSlice.actions.setTyping({ channel: m.channel, user: m.sender, on: false }))
    }, // a sent message ends "is typing"
    // "Priya is typing...": shown for a few seconds, renewed while she keeps typing, so a lost "stopped" never leaves it stuck
    typing: (p) => {
      const at = Date.now()
      dispatch(typingSlice.actions.setTyping({ ...p, at }))
      if (p.on) setTimeout(() => dispatch(typingSlice.actions.expire({ channel: p.channel, id: p.user.id, at })), 4500)
    },
    'message:deleted': (m) => dispatch(chatSlice.actions.markDeleted(m)),
    'message:reaction': (m) => dispatch(chatSlice.actions.setReactions(m)),
    'message:status': (p) => dispatch(chatSlice.actions.setStatus(p)),
    'chat:cleared': (p) => dispatch(chatSlice.actions.clearChannel(p)),
    'presence:init': (ids) => dispatch(onlineSlice.actions.setOnline(ids)),
    presence: (p) => dispatch(onlineSlice.actions.presence(p)),
    notification: (n) => {
      const x = nNotif(n)
      dispatch(notifSlice.actions.addNotification(x))
      dispatch(uiSlice.actions.notify(`🔔 ${x.title ? `${x.title}: ` : ''}${x.text}`.slice(0, 110)))
    },
    'notification:read': (p) => dispatch(notifSlice.actions.syncRead(p)),
    'notification:deleted': (p) => dispatch(notifSlice.actions.syncDeleted(p)),
  })
}
export const logout = () => (dispatch) => {
  signingOut = api.post('/auth/logout').catch(() => {})
  setSession(false)
  disconnectSocket()
  dispatch({ type: 'session/clear' })
}

// ---- slices ----------------------------------------------------------------
const replace = (list, item) => {
  const i = list.findIndex((x) => x.id === item.id)
  if (i > -1) list[i] = item
  else list.push(item)
}
const authSlice = createSlice({
  name: 'auth',
  initialState: { user: null, ready: false, error: null },
  reducers: {
    clearError: (s) => {
      s.error = null
    },
  },
  extraReducers: (b) =>
    b
      .addCase(boot.fulfilled, (s, { payload }) => {
        s.user = payload
        s.ready = true
      })
      .addCase(boot.rejected, (s) => {
        s.ready = true
        s.offline = true
      })
      .addCase(boot.pending, (s) => {
        s.ready = false
        s.offline = false
      })
      .addCase(updateProfile.fulfilled, (s, { payload }) => {
        s.user = payload
      })
      .addCase(savePrefs.fulfilled, (s, { payload }) => {
        s.user = payload
      })
      .addCase(uploadAvatar.fulfilled, (s, { payload }) => {
        s.user = payload
      })
      .addMatcher(isAnyOf(login.fulfilled, register.fulfilled, adminLogin.fulfilled, adminRegister.fulfilled), (s, { payload }) => {
        s.user = payload
        s.error = null
      })
      .addMatcher(isAnyOf(login.rejected, register.rejected, adminLogin.rejected, adminRegister.rejected), (s, a) => {
        s.error = a.payload || 'Something went wrong'
      }),
})
const settingsSlice = createSlice({
  name: 'settings',
  initialState: { workspace: { name: 'TeamFlow', logo: '', invitePolicy: 'owners' }, roles: [], matrix: [], integrations: null, canEdit: false, loaded: false },
  extraReducers: (b) =>
    b
      .addCase(loadSettings.fulfilled, (s, { payload }) => ({ ...payload, loaded: true }))
      .addMatcher(isAnyOf(saveWorkspace.fulfilled, uploadLogo.fulfilled, removeLogo.fulfilled), (s, { payload }) => {
        s.workspace = payload
      }),
})
const teamSlice = createSlice({
  name: 'team',
  initialState: [],
  extraReducers: (b) =>
    b
      .addCase(loadAll.fulfilled, (_s, { payload }) => payload.team)
      .addCase(setRole.fulfilled, (s, { payload }) => {
        replace(s, payload)
      })
      .addCase(updateProfile.fulfilled, (s, { payload }) => {
        replace(s, payload)
      })
      .addCase(uploadAvatar.fulfilled, (s, { payload }) => {
        replace(s, payload)
      })
      .addCase(removeMember.fulfilled, (s, { payload }) => s.filter((m) => m.id !== payload)),
})
const projectsSlice = createSlice({
  name: 'projects',
  initialState: [],
  extraReducers: (b) =>
    b
      .addCase(loadAll.fulfilled, (_s, { payload }) => payload.projects)
      .addCase(addProject.fulfilled, (s, { payload }) => {
        s.unshift(payload)
      })
      .addCase(updateProject.fulfilled, (s, { payload }) => {
        replace(s, payload)
      })
      .addCase(leaveProject.fulfilled, (s, { payload: { id, me } }) => {
        const p = s.find((x) => x.id === id)
        if (p) p.members = p.members.filter((m) => m.id !== me)
      })
      .addCase(removeProject.fulfilled, (s, { payload }) => s.filter((p) => p.id !== payload)),
})
const tasksSlice = createSlice({
  name: 'tasks',
  initialState: [],
  reducers: {
    localMove: (s, { payload: { id, col } }) => {
      const t = s.find((x) => x.id === id)
      if (t) t.col = col
    },
    upsert: (s, { payload }) => {
      replace(s, payload)
    },
  },
  extraReducers: (b) =>
    b
      .addCase(loadAll.fulfilled, (_s, { payload }) => payload.tasks)
      .addCase(fetchTasks.fulfilled, (_s, { payload }) => payload)
      .addCase(addTask.fulfilled, (s, { payload }) => {
        s.push(payload)
      })
      .addCase(updateTask.fulfilled, (s, { payload }) => {
        replace(s, payload)
      })
      .addCase(removeTask.fulfilled, (s, { payload }) => s.filter((t) => t.id !== payload))
      .addCase(removeProject.fulfilled, (s, { payload }) => s.filter((t) => t.project !== payload))
      .addCase(removeMember.fulfilled, (s, { payload }) => {
        s.forEach((t) => {
          if (t.assignee === payload) t.assignee = ''
        })
      }),
})
const notifSlice = createSlice({
  name: 'notifications',
  initialState: { items: [] },
  reducers: {
    addNotification: (s, { payload }) => {
      if (!s.items.some((n) => n.id === payload.id)) s.items.unshift(payload)
    },
    localRead: (s, { payload }) => {
      const n = s.items.find((x) => x.id === payload)
      if (n) n.read = true
    },
    syncRead: (s, { payload }) => {
      s.items.forEach((n) => {
        if (payload.all || n.id === payload.id) n.read = true
      })
    },
    syncDeleted: (s, { payload }) => {
      s.items = payload.all ? [] : s.items.filter((n) => n.id !== payload.id)
    },
  },
  extraReducers: (b) =>
    b
      .addCase(loadAll.fulfilled, (s, { payload }) => {
        s.items = payload.notifications
      })
      .addCase(markAllRead.fulfilled, (s) => {
        s.items.forEach((n) => {
          n.read = true
        })
      })
      .addCase(clearNotifications.fulfilled, (s) => {
        s.items = []
      })
      .addCase(deleteNotification.fulfilled, (s, { payload }) => {
        s.items = s.items.filter((n) => n.id !== payload)
      }),
})
const union = (a = [], b = []) => [...new Set([...a, ...b])]
// ticks only ever grow, so a late or repeated update can never take a tick away
const mergeStatus = (old, m) => {
  if (m.deliveredTo) {
    old.deliveredTo = union(old.deliveredTo, m.deliveredTo)
    old.seenBy = union(old.seenBy, m.seenBy)
  }
}
const pushMsg = (s, m) => {
  const l = (s[m.channel] ||= [])
  const old = l.find((x) => x.id === m.id)
  if (!old) l.push(m)
  else mergeStatus(old, m)
}
const chatSlice = createSlice({
  name: 'chat',
  initialState: {},
  reducers: {
    addMessage: (s, { payload }) => {
      pushMsg(s, payload)
    },
    clearChannel: (s, { payload }) => {
      s[payload.channel] = []
    },
    setStatus: (s, { payload }) => {
      payload.updates.forEach((u) => {
        const m = (s[u.channel] || []).find((x) => x.id === u.id)
        if (m) mergeStatus(m, u)
      })
    },
    setReactions: (s, { payload }) => {
      const m = (s[payload.channel] || []).find((x) => x.id === payload.id)
      if (m) m.reactions = payload.reactions
    },
    markDeleted: (s, { payload }) => {
      const m = (s[payload.channel] || []).find((x) => x.id === payload.id)
      if (m) {
        m.deleted = true
        m.text = ''
      }
    },
  },
  extraReducers: (b) =>
    b
      .addCase(loadMessages.fulfilled, (s, { payload, meta }) => {
        s[meta.arg] = payload
      })
      .addCase(loadOlder.fulfilled, (s, { payload, meta }) => {
        const have = new Set((s[meta.arg.channel] || []).map((m) => m.id))
        s[meta.arg.channel] = [...payload.filter((m) => !have.has(m.id)), ...(s[meta.arg.channel] || [])]
      })
      // the message shows up the moment you press send (grey clock), and is swapped for the real one when the server answers
      .addCase(sendMessage.pending, (s, { meta: { arg } }) => {
        if (arg.tmpId)
          pushMsg(s, {
            id: arg.tmpId,
            channel: arg.channel,
            text: arg.text,
            createdAt: new Date().toISOString(),
            sender: arg.me,
            reactions: [],
            pending: true,
            ...(arg.replyTo ? { replyTo: arg.replyTo } : {}),
          })
      })
      .addCase(sendMessage.rejected, (s, { meta: { arg } }) => {
        if (arg.tmpId) s[arg.channel] = (s[arg.channel] || []).filter((m) => m.id !== arg.tmpId)
      })
      .addCase(sendMessage.fulfilled, (s, { payload, meta: { arg } }) => {
        if (arg.tmpId) s[payload.channel] = (s[payload.channel] || []).filter((m) => m.id !== arg.tmpId)
        pushMsg(s, payload)
      })
      .addCase(sendFile.fulfilled, (s, { payload }) => {
        pushMsg(s, payload)
      })
      .addCase(reactMessage.fulfilled, (s, { payload }) => {
        chatSlice.caseReducers.setReactions(s, { payload })
      })
      .addCase(deleteMessage.fulfilled, (s, { payload: { id, channel, scope } }) => {
        if (scope === 'all') chatSlice.caseReducers.markDeleted(s, { payload: { id, channel } })
        else s[channel] = (s[channel] || []).filter((m) => m.id !== id)
      }),
})
// who is typing right now, per chat: { [channel]: { [userId]: { name, at } } }
const typingSlice = createSlice({
  name: 'typing',
  initialState: {},
  reducers: {
    setTyping: (s, { payload: { channel, user, on, at } }) => {
      const c = (s[channel] ||= {})
      if (on) c[user.id] = { name: user.name, at }
      else delete c[user.id]
      if (!Object.keys(c).length) delete s[channel]
    },
    expire: (s, { payload: { channel, id, at } }) => {
      const c = s[channel]
      if (!c || c[id]?.at !== at) return // a newer "typing" arrived: keep it
      delete c[id]
      if (!Object.keys(c).length) delete s[channel]
    },
  },
})
// who is online right now (only the people I share a project with are ever sent to me)
const onlineSlice = createSlice({
  name: 'online',
  initialState: {},
  reducers: {
    setOnline: (_s, { payload }) => Object.fromEntries(payload.map((id) => [id, true])),
    presence: (s, { payload: { id, online } }) => {
      if (online) s[id] = true
      else delete s[id]
    },
  },
})
const OK = {
  'tasks/add': 'Task created',
  'projects/add': 'Project created',
  'tasks/update': 'Task saved',
  'projects/update': 'Project saved',
  'projects/leave': 'You left the project',
  'tasks/remove': 'Task deleted',
  'projects/remove': 'Project deleted',
  'auth/profile': 'Profile updated',
  'auth/password': 'Password changed',
  'auth/prefs': 'Preferences saved',
  'auth/avatar': 'Photo updated',
  'auth/logoutAll': 'Signed out of all other devices',
  'settings/workspace': 'Workspace settings saved',
  'settings/logo': 'Logo updated',
  'settings/logoRemove': 'Logo removed',
  'chat/delete': 'Message deleted',
  'team/role': 'Role updated',
  'team/remove': 'Member removed',
  'notifs/clear': 'Notifications cleared',
  'notifs/readAll': 'All caught up',
  'notifs/delete': 'Notification deleted',
  'notifs/prefsSave': 'Preferences saved',
}
const uiSlice = createSlice({
  name: 'ui',
  initialState: { toast: null, notice: null },
  reducers: {
    clearToast: (s) => {
      s.toast = null
    },
    showToast: (s, { payload }) => {
      s.toast = payload
    },
    notify: (s, { payload }) => {
      s.notice = { text: payload, id: Date.now() }
    },
    clearNotice: (s) => {
      s.notice = null
    },
  },
  extraReducers: (b) =>
    b
      .addMatcher(isRejected, (s, a) => {
        if (typeof a.payload === 'string' && !a.type.startsWith('auth/') && a.type !== 'chat/load/rejected') s.toast = a.payload
      })
      .addMatcher(
        (a) => a.type.endsWith('/fulfilled') && OK[a.type.slice(0, -10)],
        (s, a) => {
          s.notice = { text: OK[a.type.slice(0, -10)], id: Date.now() }
        }
      ),
})

export const { clearError } = authSlice.actions
export const { clearToast, clearNotice, notify } = uiSlice.actions

const root = combineReducers({
  auth: authSlice.reducer,
  settings: settingsSlice.reducer,
  team: teamSlice.reducer,
  projects: projectsSlice.reducer,
  tasks: tasksSlice.reducer,
  notifications: notifSlice.reducer,
  chat: chatSlice.reducer,
  typing: typingSlice.reducer,
  online: onlineSlice.reducer,
  ui: uiSlice.reducer,
})
export const store = configureStore({
  reducer: (s, a) => root(a.type === 'session/clear' ? { auth: { user: null, ready: true, error: null } } : s, a),
})
setAuthFailHandler(() => store.dispatch(logout()))

export const useMe = () => useSelector((s) => s.auth.user)
