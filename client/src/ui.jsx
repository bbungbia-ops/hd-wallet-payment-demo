import { useEffect, useState } from 'react'
import { CASE_STATUS, ORDER_STATUS, dayTime, ethFull, hms, short, usd } from './format.js'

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

// Gõ thẳng số lượng hoặc bấm −/+. Số chưa hợp lệ (để trống, 0) chỉ nằm trong ô; rời ô thì hiện lại số đang có.
export function Stepper({ value, min, max, onChange, name = '' }) {
  const [draft, setDraft] = useState(null)
  const type = (e) => {
    const n = Math.min(max, Number(e.target.value.replace(/\D/g, '')))
    setDraft(n > 0 ? null : e.target.value.replace(/\D/g, ''))
    if (n > 0) onChange(n)
  }
  return (
    <div className="stepper">
      <button type="button" aria-label={`One less ${name}`.trim()} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <input inputMode="numeric" autoComplete="off" aria-label={`Quantity ${name}`.trim()} disabled={max < 1} value={draft ?? value}
        onChange={type} onFocus={(e) => e.target.select()} onBlur={() => setDraft(null)} onKeyDown={(e) => e.key === 'Enter' && e.target.blur()} />
      <button type="button" aria-label={`One more ${name}`.trim()} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  )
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

// Trạng thái đơn của lần chạy trước. Đơn đang dở thì ghi là đã đóng, không để như còn đang xử lý.
export const PastBadge = ({ order: o, raw }) => {
  if (!o.closed) return <Badge code={o.status} raw={raw} />
  if (o.status === 'EXPIRED') return <><Badge code={o.status} raw={raw} /><small>Not paid before the network restarted</small></>
  return <><span className="badge">{raw ? 'CLOSED' : 'Closed'}</span><small>{ORDER_STATUS[o.status]} when the network restarted</small></>
}
// Đơn của những lần chạy trước của máy chủ. Chuỗi cũ không còn nên chỉ xem lại được.
export function PastOrders({ orders }) {
  if (!orders?.length) return null
  return (
    <section className="card past">
      <h2>Earlier orders</h2>
      <p className="hint">Saved records from before the local network last restarted. They are not part of the current balance.</p>
      <div className="scroll"><table className="list order-list">
        <thead><tr><th>Order</th><th>Items</th><th>Total</th><th>ETH amount</th><th>Status</th><th>Deliver to</th></tr></thead>
        <tbody>{orders.map((o) => (
          <tr key={`${o.order_id}-${o.created_at}`}>
            <td><strong>#{o.order_id}</strong><small>{dayTime(o.created_at)}</small></td>
            <td className="wrap">{o.items.map((i) => i.name + (i.quantity > 1 ? ` × ${i.quantity}` : '')).join(', ')}</td>
            <td data-label="Total">{usd(o.total_usd_cents)}</td><td className="mono" data-label="ETH amount">{ethFull(o.amount_eth_wei)}</td>
            <td><PastBadge order={o} /></td>
            <td className="wrap">{o.ship_name} · {o.ship_phone}<br />{o.ship_address}</td>
          </tr>
        ))}</tbody>
      </table></div>
    </section>
  )
}
