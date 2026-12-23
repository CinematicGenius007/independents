/** The account screen for any app. The copy in services/accounts/client is the real one. The app brings the looks. */
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { AccountError, beginAdd, canPasskey, deleteAccount, exportAccount, finishAdd, login, logout, me, newCode, recover, register, removePasskey } from './account.ts'
import type { Begun, Me, Status, Sync } from './account.ts'

export interface Look { button: string; quiet: string; link: string; notice: string; row: string; field: string; soft: string; list: string }
const SAYS: Record<Status, string> = {
  off: '', saving: 'Saving.', saved: 'Everything is saved to your account.', out: '',
  offline: 'The account server did not answer. Your progress is safe in this browser and will be saved later.',
  old: 'A newer version of this app saved your progress. Load the page again to go on.',
  full: 'Your account is full, so new progress stays in this browser only.',
}
const day = (t: number) => new Date(t).toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' })
export const useSync = (s: Sync) => useSyncExternalStore(s.subscribe, s.snapshot)

export function AccountPanel({ sync, app, look }: { sync: Sync; app: string; look: Look }) {
  const status = useSync(sync)
  const [who, setWho] = useState<Me | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [code, setCode] = useState('')
  const [typing, setTyping] = useState<string | null>(null)
  const [adding, setAdding] = useState<Begun | null>(null)
  const [sure, setSure] = useState(false)
  const load = () => me().then(setWho, () => { setWho(null); setNote('The account server did not answer. Check your connection.') })
  useEffect(() => { void load() }, [])
  useEffect(() => { if (status === 'out') setWho(null) }, [status])
  const act = (f: () => Promise<string | void>) => async () => {
    setBusy(true); setNote('')
    try { setNote((await f()) ?? '') } catch (e) { setNote(e instanceof AccountError ? e.message : 'Something went wrong. Try again.'); if (e instanceof AccountError && e.code === 'out') setWho(null) }
    setBusy(false)
  }
  const enter = async () => { await load(); await sync.link() }
  const B = ({ on, kind = 'quiet', children }: { on: () => Promise<string | void>; kind?: 'button' | 'quiet' | 'link'; children: ReactNode }) => <button type="button" className={look[kind]} disabled={busy} onClick={act(on)}>{children}</button>
  const said = note && <p className={look.notice} role="status">{note}</p>

  if (code) return <>
    <h2>Keep this recovery code</h2>
    <p>It is the only way back if you lose every device with your passkey. We cannot show it again, and we have no email address to help you with.</p>
    <p className="account-code">{code}</p>
    <div className={look.row}>
      {B({ on: async () => { await navigator.clipboard.writeText(code); return 'Copied.' }, children: 'Copy it' })}
      {B({ on: async () => { save(`Recovery code for ${location.hostname}\n\n${code}\n`, 'recovery-code.txt', 'text/plain') }, children: 'Save as a file' })}
      <button type="button" className={look.button} onClick={() => { setCode(''); setNote('') }}>I have saved it</button>
    </div>
    {said}
  </>
  if (who === undefined) return <p aria-busy="true">Looking for your account.</p>
  if (!who) return <>
    {status === 'out' && <p className={look.notice} role="status">You were signed out. Your progress is still in this browser.</p>}
    <p>Without an account, your progress lives in this browser only. With one, it follows you to every device. You sign in with a passkey: your fingerprint, your face or your screen lock. There is no password and we do not ask for your name or email. What you have done in this browser is added to the account.</p>
    {!canPasskey() ? <p className={look.notice}>This browser cannot use passkeys. Try a newer one.</p> : typing === null ? <>
      <div className={look.row}>
        {B({ kind: 'button', on: async () => { const c = await register(); setCode(c); await enter() }, children: 'Create an account' })}
        {B({ on: async () => { await login(); await enter() }, children: 'Sign in' })}
        <button type="button" className={look.link} onClick={() => { setNote(''); setTyping('') }}>Use a recovery code</button>
      </div>
    </> : <>
      <label className={look.field}>Your recovery code<input value={typing} onChange={e => setTyping(e.target.value)} autoComplete="off" spellCheck={false} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" /></label>
      <p className={look.soft}>This makes a new passkey on this device and signs out all your other devices.</p>
      <div className={look.row}>
        {B({ kind: 'button', on: async () => { await recover(typing); setTyping(null); await enter(); return 'You are back in. If you lost a device, remove its passkey below. Your recovery code still works.' }, children: 'Get my account back' })}
        <button type="button" className={look.link} onClick={() => { setNote(''); setTyping(null) }}>Go back</button>
      </div>
    </>}
    {said}
    <p className={look.soft}>One account works in all our games that offer one.</p>
  </>
  return <>
    {sync.on ? <><p role="status">{SAYS[status]}</p>{(status === 'offline' || status === 'full') && <div className={look.row}>{B({ kind: 'button', on: () => sync.run(), children: 'Try now' })}</div>}</>
      : <><p>You are signed in, but {app} does not use your account in this browser yet. What is here will be added to what the account has.</p><div className={look.row}>{B({ kind: 'button', on: () => sync.link(), children: `Save ${app} to my account` })}</div></>}
    {said}
    <h2>Passkeys</h2>
    <ul className={look.list}>{who.passkeys.map(k => <li key={k.id}><span><b>{k.label}</b> <span className={look.soft}>Added {day(k.created)}, last used {day(k.used)}</span></span>
      {who.passkeys.length > 1 && B({ kind: 'link', on: async () => { await removePasskey(k.id); await load(); return 'Removed. Your other devices are signed out.' }, children: <>Remove<span className="account-hide"> {k.label}</span></> })}</li>)}</ul>
    <div className={look.row}>
      {adding ? B({ kind: 'button', on: async () => { const b = adding; setAdding(null); await finishAdd(b); await load(); return 'Added.' }, children: 'Now create the new passkey' })
        : B({ on: async () => { setAdding(await beginAdd()) }, children: 'Add a passkey' })}
      {B({ on: async () => { setCode(await newCode()) }, children: 'Get a new recovery code' })}
    </div>
    <p className={look.soft}>A second passkey, on another device or in a password manager, keeps you from being locked out. A new recovery code replaces the old one.</p>
    <h2>Your data</h2>
    <p className={look.soft}>We keep your passkeys’ public halves, the device names above, and your progress in each game. Nothing else.</p>
    <div className={look.row}>
      {B({ on: async () => { save(await exportAccount(), 'account.json', 'application/json') }, children: 'Download everything' })}
      {B({ on: async () => { if (sync.on) await sync.run(); await logout(); sync.unlink(); setWho(null); return 'You are signed out. Your progress is still in this browser. On a computer you share, erase it on the About page.' }, children: 'Sign out' })}
      {sure ? B({ kind: 'link', on: async () => { setSure(false); await deleteAccount(); sync.unlink(); setWho(null); return 'The account is deleted. Your progress is still in this browser.' }, children: 'Yes, delete it for every game' })
        : <button type="button" className={look.link} onClick={() => setSure(true)}>Delete the account</button>}
    </div>
    {sure && <p className={look.notice} role="status">This removes your account and the saved progress of every game in it, on all devices. It cannot be undone. Backups are gone after 30 days. What is in this browser stays.</p>}
  </>
}
function save(text: string, name: string, type: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
