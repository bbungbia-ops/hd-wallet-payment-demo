import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { api, useAction } from './api.js'
import { usd } from './format.js'
import { flyToCart } from './motion.js'
import { useStore } from './store.jsx'
import { ErrorLine, Note } from './ui.jsx'

// Ô mật khẩu có nút đèn: bật lên thì một vệt sáng quét qua và chữ hiện ra.
export function Field({ label, type, ...rest }) {
  const [lit, setLit] = useState(false)
  if (type !== 'password') return <label className="field">{label}<input required type={type} {...rest} /></label>
  return (
    <div className={lit ? 'secret lit' : 'secret'}>
      <label className="field">{label}<input required type={lit ? 'text' : 'password'} {...rest} /></label>
      <button type="button" className="text" aria-label={lit ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`} aria-pressed={lit} onClick={() => setLit(!lit)}>{lit ? 'Hide' : 'Show'}</button>
    </div>
  )
}

const MODES = {
  login: ['Log in', '/login'],
  register: ['Create account', '/register'],
  confirm: ['Confirm email', '/register/confirm'],
  forgot: ['Email me a code', '/password/forgot'],
  reset: ['Save new password', '/password/reset'],
}

// Đăng nhập, đăng ký và quên mật khẩu. Dùng chung cho trang đăng nhập và các thông báo bên dưới.
export function AccountForm({ note, onDone }) {
  const { config, reloadMe } = useStore()
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ email: '', password: '', again: '', code: '' })
  const { busy, error, setError, run } = useAction()
  const open = (next) => { setMode(next); setError(''); setForm((f) => ({ ...f, code: '', ...(next === 'reset' && { password: '', again: '' }) })) }
  const [label, path] = MODES[mode]
  const newPassword = ['register', 'reset'].includes(mode)
  const submit = (e) => {
    e.preventDefault()
    if (newPassword && form.password !== form.again) return setError('The two passwords do not match.')
    const { email, password, code } = form
    run('login', async () => {
      const r = await api(path, { email, password, code })
      if (r.codeSent) open(mode === 'forgot' ? 'reset' : 'confirm')
      else { await reloadMe(); onDone?.() }
    })
  }
  const field = (name) => ({ value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }) })
  const tab = (key, text) => <button type="button" aria-pressed={mode === key} onClick={() => open(key)}>{text}</button>
  const link = (key, text) => <button type="button" className="text" onClick={() => open(key)}>{text}</button>
  return (
    <>
      <div className="switch">{tab('login', 'Log in')}{tab('register', 'Sign up')}</div>
      {error ? <ErrorLine>{error}</ErrorLine> : mode === 'login' && note && <Note tone="amber">{note}</Note>}
      {mode === 'confirm' && <p>We sent a 6-digit code to <b>{form.email}</b>. Enter it to finish. Check the spam folder too.</p>}
      {mode === 'forgot' && <p>Enter your account email. We will send you a code to set a new password.</p>}
      {mode === 'reset' && <p>If <b>{form.email}</b> has an account, a 6-digit code is on its way. Check the spam folder too.</p>}
      <form key={mode} onSubmit={submit}>
        {['login', 'register', 'forgot'].includes(mode) && <Field label="Email" type="email" autoComplete="email" {...field('email')} />}
        {['confirm', 'reset'].includes(mode) && <Field label="Verification code" inputMode="numeric" autoComplete="one-time-code" pattern="\s*\d{6}\s*" title="6 digits" autoFocus {...field('code')} />}
        {(mode === 'login' || newPassword) && <Field label={mode === 'reset' ? 'New password' : 'Password'} type="password" minLength={8} autoComplete={newPassword ? 'new-password' : 'current-password'} {...field('password')} />}
        {newPassword && <Field label="Confirm password" type="password" minLength={8} autoComplete="new-password" {...field('again')} />}
        {newPassword && <p className="hint">At least 8 characters. Do not reuse a password from another site.</p>}
        <button className="wide" disabled={busy}>{busy ? 'One moment…' : label}</button>
      </form>
      {mode === 'login' && config.emailCodes && <p className="center">{link('forgot', 'Forgot password?')}</p>}
      {mode === 'confirm' && <p className="center">{link('register', 'Change email or send a new code')}</p>}
      {mode === 'reset' && <p className="center">{link('forgot', 'Send a new code')}</p>}
    </>
  )
}

// Khung thông báo: bên trái nói vì sao cần đăng nhập, bên phải đăng nhập luôn tại chỗ.
function Gate({ photo, title, why, Heading = 'h1', headingRef, children }) {
  return (
    <>
      <div className="gate-side">
        <img className="drum" src="/drum.webp" alt="" />
        {photo ? <img className="gate-photo" src={photo} alt="" /> : <img className="gate-lotus" src="/lotus.svg" alt="" />}
        <div><Heading ref={headingRef} tabIndex={-1} id="gate-title">{title}</Heading><p>{why}</p></div>
      </div>
      <div className="gate-form">{children}</div>
    </>
  )
}

// Trang riêng của khách: chưa đăng nhập thì thấy thông báo ngay tại địa chỉ đó, đăng nhập xong trang hiện ra.
export function RequireBuyer({ title, why, children }) {
  const { me, expired, kept } = useStore()
  const { pathname } = useLocation()
  if (me.buyer) return children
  const items = kept.reduce((n, l) => n + l.quantity, 0)
  const waiting = ['/cart', '/checkout'].includes(pathname) && items > 0
  return (
    <main className="page">
      <section className="gate">
        <Gate photo={waiting ? kept[0].image_url : null} title={expired ? 'Your session expired' : title} why={expired ? 'Log in again to continue on this page.' : why}>
          <AccountForm note={waiting && `${items} ${items === 1 ? 'item is' : 'items are'} waiting in your cart.`} />
        </Gate>
      </section>
    </main>
  )
}

// Khách chưa đăng nhập bấm Add to cart. Đăng nhập xong thì món đó vào giỏ luôn, khách vẫn ở trang đang xem.
export function LoginNotice() {
  const { wanted } = useStore()
  return wanted && <LoginDialog {...wanted} />
}

function LoginDialog({ product: p, quantity }) {
  const { put, setWanted, say } = useStore()
  const { key } = useLocation()
  const [openedAt] = useState(key)
  const dialog = useRef(null)
  const heading = useRef(null)
  const close = () => setWanted(null)
  useLayoutEffect(() => {
    const el = dialog.current
    el.showModal()
    heading.current.focus()
    return () => el.close()
  }, [])
  useEffect(() => { if (key !== openedAt) close() }, [key]) // bấm nút quay lại của trình duyệt
  // Bấm ra ngoài thì đóng, trừ lúc đang chờ nhập mã trong email.
  const outside = (e) => { if (e.target === dialog.current && !dialog.current.querySelector('[autocomplete="one-time-code"]')) close() }
  const done = () => {
    put(p.product_id, quantity)
    flyToCart(dialog.current?.querySelector('.gate-photo'))
    close()
    say(`You are logged in. ${p.name} is in your cart.`)
  }
  return (
    <dialog ref={dialog} className="gate" aria-labelledby="gate-title" onCancel={(e) => { e.preventDefault(); close() }} onPointerDown={outside}>
      <Gate photo={p.image_url} title="Log in to add this to your cart" why={<>{p.name}<b>{quantity > 1 && `${quantity} × `}{usd(p.price_usd_cents)}</b></>} Heading="h2" headingRef={heading}>
        <AccountForm onDone={done} />
        <p className="center"><button type="button" className="text" onClick={close}>Keep browsing</button></p>
      </Gate>
      <button type="button" className="ghost gate-close" aria-label="Close" onClick={close}>×</button>
    </dialog>
  )
}

export function Toast() {
  const { toast, say } = useStore()
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => say(''), 5000)
    return () => clearTimeout(t)
  }, [toast])
  return <div className="toast" role="status">{toast && <p>{toast}</p>}</div>
}
