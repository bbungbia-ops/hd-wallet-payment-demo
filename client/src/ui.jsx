import { useEffect, useState } from 'react'
import { useMotion } from './motion.js'
import { CASE_STATUS, ORDER_STATUS, hms, short } from './format.js'

export function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

// raw: người bán xem mã gốc trong CSDL.
export const Badge = ({ code, raw }) => <span className={`badge s-${code}`}>{raw ? code : ORDER_STATUS[code]}</span>
export const CaseBadge = ({ code, raw }) => <span className={raw ? `badge c-${code}` : 'badge line'}>{raw ? code : CASE_STATUS[code]}</span>
export const Tag = ({ tone, children }) => <span className={`badge ${tone}`}>{children}</span>

// Mỗi vạch là một block xác nhận.
export function Bar({ value, total, tone = 'blue', label }) {
  const n = Math.min(value, total)
  return (
    <div className={`meter ${tone}`} role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={n} aria-label={label}
      style={{ '--part': n / total, '--steps': total }}><i /></div>
  )
}

export function MotionButton() {
  const [on, toggle] = useMotion()
  return <button type="button" className="text gold motion" onClick={toggle}>{on ? 'Pause animations' : 'Play animations'}</button>
}

export function CopyButton({ value, label = 'Copy' }) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(false), 1500)
    return () => clearTimeout(t)
  }, [done])
  return (
    <button type="button" className="copy" aria-label={`${label} ${value}`} onClick={() => navigator.clipboard.writeText(value).then(() => setDone(true), () => {})}>
      {done ? 'Copied' : 'Copy'}
    </button>
  )
}
export const Address = ({ value }) => <div className="address"><code>{value}</code><CopyButton value={value} /></div>
export const Hash = ({ value }) => <code title={value}>{short(value)}</code>
export const Note = ({ tone = 'blue', children }) => <div className={`note ${tone}`}>{children}</div>
export const ErrorLine = ({ children }) => (children ? <div className="note red" role="alert">{children}</div> : null)
export const Row = ({ label, children }) => <div className="row"><dt>{label}</dt><dd>{children}</dd></div>

export const DeliverTo = ({ order }) => <dl><Row label="Deliver to"><b>{order.ship_name}</b> · {order.ship_phone}<br />{order.ship_address}</Row></dl>

// state: done, now, lock, off, todo
export const Steps = ({ items, numbered }) => (
  <ol className="steps">
    {items.map(([state, title, detail], i) => (
      <li key={i} className={state}>
        <span className="dot" aria-hidden="true">{numbered ? i + 1 : state === 'done' ? '✓' : ''}</span>
        <div><strong>{title}</strong>{detail && <small>{detail}</small>}</div>
      </li>
    ))}
  </ol>
)

export function Loading({ error, retry }) {
  if (!error) return <p className="loading" role="status">Loading…</p>
  return (
    <Note tone="red">
      <h1 className="error-title">{error.message}</h1>
      {retry && <button type="button" className="ghost small" onClick={retry}>Try again</button>}
    </Note>
  )
}
export function Ago({ at }) {
  const now = useNow()
  return <>{hms(at / 1000)} ({Math.max(0, Math.round((now - at) / 1000))} s ago)</>
}
export const Tabs = ({ tabs, value, onChange, tone = '' }) => (
  <div className={`tabs ${tone}`} role="group" aria-label="Filter">
    {tabs.map(([key, label, count]) => (
      <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{label} ({count})</button>
    ))}
  </div>
)
