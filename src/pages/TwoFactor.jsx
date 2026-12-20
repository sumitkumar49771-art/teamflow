import { useState } from 'react'
import { ShieldCheck, Copy, Check } from 'lucide-react'
import { api } from '../api'
import { Field, inputCls, btn, btn2, card } from '../ui'

// Admin settings card: two-factor sign-in with an authenticator app (Google Authenticator, Microsoft Authenticator, Authy ...)
const msg = (e, d) => e.response?.data?.message || d
const groups = (k) => k.match(/.{1,4}/g).join(' ')

export default function TwoFactor({ enabled: on }) {
  const [enabled, setEnabled] = useState(!!on)
  const [step, setStep] = useState('idle') // idle | setup | codes | off
  const [setup, setSetup] = useState(null); const [code, setCode] = useState('')
  const [codes, setCodes] = useState([]); const [saved, setSaved] = useState(false); const [copied, setCopied] = useState(false)
  const [off, setOff] = useState({ password: '', code: '' }); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const go = async (fn) => { setErr(''); setBusy(true); try { await fn() } catch (e) { setErr(msg(e, 'Something went wrong. Please try again.')) } finally { setBusy(false) } }

  const start = () => go(async () => { setSetup((await api.post('/auth/2fa/setup')).data); setCode(''); setStep('setup') })
  const enable = (e) => { e.preventDefault(); go(async () => { setCodes((await api.post('/auth/2fa/enable', { code })).data.recoveryCodes); setEnabled(true); setSaved(false); setStep('codes') }) }
  const disable = (e) => { e.preventDefault(); go(async () => { await api.post('/auth/2fa/disable', off); setEnabled(false); setOff({ password: '', code: '' }); setStep('idle') }) }
  const copy = async () => { try { await navigator.clipboard.writeText(codes.join('\n')); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* the codes stay visible to copy by hand */ } }

  return (
    <div className={`${card} lg:col-span-2`}>
      <div className="mb-1 flex items-center gap-2"><ShieldCheck size={18} className="text-violet-600" /><p className="font-semibold">Two-factor authentication</p>
        <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-medium ${enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{enabled ? 'On' : 'Off'}</span></div>
      <p className="mb-4 text-sm text-slate-500">Adds a 6-digit code from your phone to the admin sign-in, so a stolen password alone is not enough.</p>
      {err && <p role="alert" className="mb-3 text-sm text-red-600">{err}</p>}

      {step === 'idle' && !enabled && <button className={btn} disabled={busy} onClick={start}>Set up two-factor</button>}
      {step === 'idle' && enabled && <button className={`${btn2} !text-red-600`} onClick={() => { setErr(''); setStep('off') }}>Turn off two-factor</button>}

      {step === 'setup' && setup && (
        <form onSubmit={enable} className="max-w-md">
          <ol className="mb-4 list-decimal space-y-2 pl-5 text-sm text-slate-700">
            <li>Open your authenticator app and choose <b>Add account</b> &rarr; <b>Enter a setup key</b>.</li>
            <li>Account: your email. Key (time based):
              <p className="mt-1 select-all break-all rounded-lg bg-slate-100 px-3 py-2 font-mono text-sm tracking-wider text-slate-900">{groups(setup.secret)}</p>
              <a href={setup.otpauth} className="text-xs text-violet-600 hover:underline">Or open it directly in an app on this device</a></li>
            <li>Type the 6-digit code the app shows now:</li>
          </ol>
          <Field label="Code"><input className={inputCls} inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" autoFocus /></Field>
          <div className="flex gap-2"><button className={btn} disabled={busy || code.trim().length < 6}>Turn on</button><button type="button" className={btn2} onClick={() => setStep('idle')}>Cancel</button></div>
        </form>
      )}

      {step === 'codes' && (
        <div className="max-w-md">
          <p className="mb-2 text-sm font-medium text-slate-800">Two-factor is on. Save your recovery codes now.</p>
          <p className="mb-3 text-sm text-slate-500">Each code works once if you lose your phone. They are shown only this time.</p>
          <ul className="mb-3 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-3 font-mono text-sm text-slate-900">{codes.map((c) => <li key={c} className="select-all">{c}</li>)}</ul>
          <button type="button" className={`${btn2} mb-3 inline-flex items-center gap-2`} onClick={copy}>{copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copied' : 'Copy codes'}</button>
          <label className="mb-3 flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> I have saved these codes somewhere safe</label>
          <button className={btn} disabled={!saved} onClick={() => { setCodes([]); setStep('idle') }}>Done</button>
        </div>
      )}

      {step === 'off' && (
        <form onSubmit={disable} className="max-w-md">
          <Field label="Your password"><input type="password" className={inputCls} value={off.password} onChange={(e) => setOff({ ...off, password: e.target.value })} autoComplete="current-password" /></Field>
          <Field label="Authenticator code or recovery code"><input className={inputCls} value={off.code} onChange={(e) => setOff({ ...off, code: e.target.value })} autoComplete="one-time-code" /></Field>
          <div className="flex gap-2"><button className={`${btn} !bg-red-600`} disabled={busy || !off.password || off.code.trim().length < 6}>Turn off</button><button type="button" className={btn2} onClick={() => setStep('idle')}>Cancel</button></div>
        </form>
      )}
    </div>
  )
}
