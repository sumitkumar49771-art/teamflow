import { useState } from 'react'
import { useDispatch } from 'react-redux'
import { useMe, updateProfile, setPassword, deleteAccount } from '../store'
import TwoFactor from './TwoFactor'
import { Avatar, Field, ask, inputCls, btn, btn2, card } from '../ui'

export default function Settings() {
  const dispatch = useDispatch(); const me = useMe()
  const [p, setP] = useState({ name: me.name, email: me.email }); const [pm, setPm] = useState('')
  const [w, setW] = useState({ current: '', next: '' }); const [wm, setWm] = useState(''); const [dm, setDm] = useState('')
  const saveProfile = async (e) => {
    e.preventDefault()
    try { await dispatch(updateProfile({ name: p.name.trim(), email: p.email.trim().toLowerCase() })).unwrap(); setPm('Profile saved ✔') } catch (err) { setPm(String(err)) }
  }
  const savePw = async (e) => {
    e.preventDefault()
    try { await dispatch(setPassword(w)).unwrap(); setW({ current: '', next: '' }); setWm('Password changed ✔') } catch (err) { setWm(String(err)) }
  }
  return (
    <>
      <h1 className="text-2xl font-bold mb-4">Settings</h1>
      <div className="stagger grid lg:grid-cols-2 gap-4 max-w-4xl">
        <form onSubmit={saveProfile} className={card}>
          <div className="flex items-center gap-3 mb-4"><Avatar name={me.name} size={48} /><div><p className="font-semibold">Profile</p><p className="text-xs text-slate-500 capitalize">Access: {me.access}</p></div></div>
          <Field label="Name"><input className={inputCls} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></Field>
          <Field label="Email"><input type="email" className={inputCls} value={p.email} onChange={(e) => setP({ ...p, email: e.target.value })} /></Field>
          {pm && <p key={pm} role="status" className="anim-rise mb-2 text-sm text-slate-600">{pm}</p>}<button className={btn}>Save profile</button>
        </form>
        <form onSubmit={savePw} className={card}>
          <p className="font-semibold mb-4">Change password</p>
          <Field label="Current password"><input type="password" className={inputCls} value={w.current} onChange={(e) => setW({ ...w, current: e.target.value })} /></Field>
          <Field label="New password (min 6 characters)"><input type="password" className={inputCls} value={w.next} onChange={(e) => setW({ ...w, next: e.target.value })} /></Field>
          {wm && <p key={wm} role="status" className="anim-rise mb-2 text-sm text-slate-600">{wm}</p>}<button className={btn}>Update password</button>
        </form>
        {me.access === 'admin' && <TwoFactor enabled={me.twoFactor} />}
        <div className={`${card} lg:col-span-2`}>
          <p className="font-semibold mb-3">Danger zone</p>
          <button className={`${btn2} !text-red-600`} onClick={async () => (await ask('Your account and access will be permanently removed. This cannot be undone.', { title: 'Delete your account?', confirmLabel: 'Delete account' })) && dispatch(deleteAccount()).unwrap().catch((err) => setDm(String(err)))}>Delete my account</button>
          {dm && <p role="alert" className="mt-2 text-sm text-red-600">{dm}</p>}
        </div>
      </div>
    </>
  )
}
