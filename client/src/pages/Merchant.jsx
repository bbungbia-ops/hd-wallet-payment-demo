import { useState } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import { api, useAction, usePoll } from '../api.js'
import { BUYER_TURN, CASE_STATUS, LATE_CHOICE, ORDER_STATUS, SOURCE, block, caseId, dayTime, eth6, ethFull, hms, short, usd } from '../format.js'
import { useStore } from '../store.jsx'
import { Ago, Badge, Bar, CaseBadge, CopyButton, DeliverTo, ErrorLine, Hash, Loading, Note, PastBadge, Row, Steps, Tabs, Tag } from '../ui.jsx'

const OrderLink = ({ id }) => <Link to={`/merchant/orders/${id}`}><strong>#{id}</strong></Link>
const Mono = ({ wei }) => <span className="mono">{ethFull(wei)}</span>

export function MerchantLogin() {
  const { me, reloadMe, expired } = useStore()
  const [form, setForm] = useState({ email: '', password: '' })
  const { busy, error, run } = useAction()
  const { state } = useLocation()
  if (me.merchant) return <Navigate to={state?.from ?? '/merchant'} replace />
  const send = (body) => run('login', async () => { await api('/merchant/login', body); await reloadMe() })
  const field = (name) => ({ value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }) })
  return (
    <main className="staff">
      <img className="drum" src="/drum.webp" alt="" />
      <div className="staff-text">
        <h1>Merchant console</h1>
        <p>Revenue, transactions and exception cases. Refunds are signed in the Merchant’s own signing wallet – this site never asks for a seed phrase or private key.</p>
        <img src="/lotus.svg" alt="" width="76" />
      </div>
      <section className="card">
        <h2>Merchant sign-in</h2>
        <p className="hint">Staff only. Buyer accounts cannot sign in here.</p>
        {error ? <ErrorLine>{error}</ErrorLine> : expired && <Note tone="amber">Your session expired. Sign in again to continue.</Note>}
        <form onSubmit={(e) => { e.preventDefault(); send(form) }}>
          <label className="field">Email<input type="email" autoComplete="email" required {...field('email')} /></label>
          <label className="field">Password<input type="password" autoComplete="current-password" required {...field('password')} /></label>
          <button className="wide" disabled={busy}>{busy ? 'One moment…' : 'Sign in'}</button>
        </form>
      </section>
    </main>
  )
}

// Sổ cái: doanh thu và số dư trên chuỗi ở trên, số dư đó thuộc về ai ở dưới. R + C + P + U cộng lại đúng bằng B.
const PARTS = [
  ['R', 'Confirmed revenue', 'COMPLETED orders, order value only. Excess, underpaid and unreviewed late money are never counted.', '/merchant/transactions'],
  ['C', 'Confirming – not revenue yet', 'Order value of RECEIVED, CONFIRMING, OVERPAID (order part) and LATE_CONFIRMING orders.'],
  ['P', 'Pending refunds', 'Amount due in open refund cases: underpaid, late refund, overpaid excess.', '/merchant/cases'],
  ['U', 'Unreconciled', 'Late payments without a decision and cases in NEEDS_REVIEW (e.g. refund not larger than gas).', '/merchant/cases'],
]
const Sum = ({ wei }) => <p className="sum-eth"><span className="mono">{eth6(wei)}</span> ETH</p>

function Ledger({ data }) {
  const { totals, refunds, past } = data
  const received = refunds.count > 0 || Object.values(totals).some((wei) => wei !== '0')
  const all = PARTS.reduce((sum, [key]) => sum + BigInt(totals[key]), 0n)
  const share = (key) => (all ? Number((BigInt(totals[key]) * 1000n) / all) / 10 : 0)
  const shown = PARTS.filter(([key]) => BigInt(totals[key]) > 0n)
  return (
    <section className="ledger">
      <div className="ledger-top">
        <div className="R">{past.completed ? <>
          <h2>Confirmed revenue</h2><Sum wei={BigInt(totals.R) + BigInt(past.revenueWei)} /><p className="locked">{usd(data.revenueCents + past.revenueCents)} at locked rates</p>
          <p className="origin"><span><i>R</i><b>{eth6(totals.R)} ETH</b> on the current chain</span> <span><b>{eth6(past.revenueWei)} ETH</b> from {past.completed} earlier {past.completed === 1 ? 'order' : 'orders'}</span></p>
        </> : <><h2><i>R</i>Confirmed revenue</h2><Sum wei={totals.R} /><p className="locked">{usd(data.revenueCents)} at locked rates</p></>}</div>
        <div className="B"><h2><i>B</i>On-chain balance</h2><Sum wei={totals.B} /><p>{!received && past.orders ? 'The local chain starts empty after each restart. Earlier revenue is kept as a record, not as ETH on this chain.' : 'Live sum of balances of all order addresses. Not revenue.'}</p></div>
      </div>
      {received ? <>
      <div className="ledger-split">
        <div className="title"><h2>Whose ETH is in the order addresses?</h2><p>Only the green part is yours to count as revenue</p></div>
        {all > 0n && <div className="split-bar" aria-hidden="true">{shown.map(([key, name]) => <i key={key} className={key} style={{ flexGrow: Math.max(share(key), 1) }} title={`${name}: ${eth6(totals[key])} ETH, ${share(key)}%`} />)}</div>}
        <ul className="parts">{PARTS.map(([key, name, help, to]) => (
          <li key={key} className={key}>
            <h3><i>{key}</i>{to ? <Link to={to}>{name}</Link> : name}</h3>
            <strong>{eth6(totals[key])} ETH<small>{share(key)}%</small></strong>
            <p>{help}</p>
          </li>
        ))}</ul>
      </div>
      <div className="balance">
        <h2>Balance check</h2>
        <p className="mono"><span>B {ethFull(totals.B)}</span> {['R', 'C', 'P', 'U', 'residual'].map((key, n) => <span key={key}>{n ? '+' : '='} {key} {ethFull(totals[key])} </span>)}</p>
        {data.balanced ? <Tag tone="green">difference 0 wei ✓</Tag> : <Tag tone="amber">difference {data.differenceWei} wei</Tag>}
      </div>
      <p>The balance check uses exact values; the amounts above it are rounded down to 6 decimals. Paid out in {refunds.count} {refunds.count === 1 ? 'refund' : 'refunds'} (received + gas): <b className="mono">{ethFull(refunds.paidWei)} ETH</b> – already left the order addresses, so it is not in B.</p>
      </> : <p className="waiting">No payment on the current chain yet. When the first one arrives, this shows whose ETH it is and checks it against the balance.</p>}
    </section>
  )
}

export function Dashboard() {
  const { data: past } = usePoll('/merchant/orders/past', 0)
  const { config } = useStore()
  const { data, error, at, refresh } = usePoll('/merchant/dashboard')
  const [status, setStatus] = useState('ALL')
  const [q, setQ] = useState('')
  const { busy, run } = useAction()
  if (!data) return <main className="page"><Loading error={error} retry={refresh} /></main>
  const { counts, caseCounts, orders, scan } = data
  const saved = (past ?? []).map((o) => ({ ...o, saved: true, tx_hashes: o.tx_hashes.join(' ') }))
  const total = (s) => (counts[s] ?? 0) + (data.past.counts[s] ?? 0)
  const ok = orders.filter((o) => o.integrity_status === 'OK').length
  const bad = orders.filter((o) => o.integrity_status === 'MISMATCH')
  const down = error || scan.last_error
  // "#1003" chỉ tìm mã đơn. Toàn chữ số thì tìm mã đơn và email, vì địa chỉ ví có thể tình cờ chứa số đó.
  const text = q.trim().toLowerCase()
  const found = (o) => text.startsWith('#')
    ? String(o.order_id).startsWith(text.slice(1))
    : String(o.order_id).includes(text) || o.email.includes(text) || (!/^\d+$/.test(text) && (o.address?.toLowerCase().includes(text) || o.tx_hashes?.includes(text)))
  const rows = [...orders, ...saved].filter((o) => (status === 'ALL' || (o.status === status && (!o.saved || !o.closed || status === 'EXPIRED'))) && found(o))
  return (
    <main className="page">
      <div className="title"><h1>Dashboard</h1><button type="button" className="ghost small aside" disabled={busy} onClick={() => run('check', refresh)}>{busy ? 'Checking…' : 'Re-check child addresses'}</button></div>
      <section className="health" aria-label="System health">
        <p><i className={down ? 'light bad' : 'light'} /><b>{down ? 'Watcher error' : 'Watcher OK'}</b></p>
        <p>Network <b>Hardhat Local · {config.chainId}</b></p>
        <p>Latest block <b>{block(scan.latest_seen_block)}</b></p>
        <p>Last scanned <b>{block(scan.last_scanned_block)}</b>{at && <> · updated <Ago at={at} /></>}</p>
        <p>Address check <b>{orders.length ? `${ok} / ${orders.length} match` : 'no address yet'}</b></p>
      </section>
      {down && <Note tone="red"><b>Cannot reach the blockchain node.</b> Confirmations and the on-chain balance B may be stale; no order status was changed. Retrying every 10 s.</Note>}
      {bad.map((o) => <Note key={o.order_id} tone="red"><b>Address mismatch at index {o.derivation_index}</b> (order #{o.order_id}). The stored address differs from the one derived from xpub. Refunds are blocked until the Merchant reviews it.</Note>)}
      <Ledger data={data} />
      <div className="cols-dash">
        <div>
          <section className="card">
            <div className="title"><h2>Orders by status</h2><span className="hint">{orders.length} on the current chain{orders.length > 0 && ` (address index 0–${orders.length - 1})`}{data.past.orders > 0 && ` · ${data.past.orders} earlier`}{data.past.cutOff > 0 && `, ${data.past.cutOff} of them closed by a restart`}</span></div>
            <ul className="counts">{Object.keys(ORDER_STATUS).map((s) => <li key={s} className={total(s) ? undefined : 'none'}><Badge code={s} raw /><strong>{total(s)}</strong></li>)}</ul>
          </section>
          <section className="card">
            <div className="title">
              <h2>Orders</h2>
              <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="ALL">Status: All</option>{Object.keys(ORDER_STATUS).map((s) => <option key={s}>{s}</option>)}</select>
              <input type="search" aria-label="Search orders" placeholder="Search order ID, address, tx hash, email…" value={q} onChange={(e) => setQ(e.target.value)} />
              <span className="aside">{rows.length} of {orders.length + saved.length} · newest first</span>
            </div>
            <div className="scroll"><table className="list">
              <thead><tr><th>Order</th><th>Buyer</th><th>Total</th><th>Amount (ETH)</th><th>Index · address</th><th>Status</th><th>Conf.</th></tr></thead>
              <tbody>{rows.slice(0, 50).map((o) => o.saved ? (
                <tr key={`${o.order_id}-${o.created_at}`}>
                  <td><OrderLink id={o.order_id} /></td><td>{o.email}</td><td>{usd(o.total_usd_cents)}</td><td><Mono wei={o.amount_eth_wei} /></td>
                  <td className="muted">Earlier · {dayTime(o.created_at)}</td><td><PastBadge order={o} raw /></td><td>–</td>
                </tr>
              ) : (
                <tr key={o.order_id}>
                  <td><OrderLink id={o.order_id} /></td><td>{o.email}</td><td>{usd(o.total_usd_cents)}</td><td><Mono wei={o.amount_eth_wei} /></td>
                  <td className="mono" title={`${o.path} ${o.address}`}>{o.derivation_index} · {short(o.address)}</td><td><Badge code={o.status} raw /></td>
                  <td>{o.confirmations === null ? '–' : `${Math.min(o.confirmations, config.required)}/${config.required}`}</td>
                </tr>
              ))}</tbody>
            </table></div>
            {!orders.length && !saved.length ? <p>No orders yet. Place one in the <Link to="/">shop</Link>.</p> : !rows.length && <p>No order matches this filter.</p>}
          </section>
        </div>
        <aside className="card">
          <h2>Exception cases</h2>
          <p className="hint">Separate from order status</p>
          {Object.keys(caseCounts).length > 0
            ? <dl className="case-counts">{Object.keys(CASE_STATUS).map((s) => <div key={s}><dt className="mono">{s}</dt><dd>{caseCounts[s] ?? 0}</dd></div>)}</dl>
            : <p>No cases on the current chain. One opens when a payment is too low, too high or late.</p>}
          <Link className="button blue" to="/merchant/cases">Open exception cases</Link>
          <Note>No “auto refund” anywhere: every refund is checked and signed by the Merchant.</Note>
        </aside>
      </div>
    </main>
  )
}

// Đơn của lần chạy trước: chỉ còn bản ghi, không có địa chỉ hay số xác nhận để đọc từ chuỗi.
const SavedOrder = ({ order }) => (
  <main className="page">
    <p><Link to="/merchant">Back to dashboard</Link></p>
    <div className="cols-2">
      <section className="card">
        <div className="title"><h1>Order #{order.order_id}</h1><div><PastBadge order={order} raw /></div></div>
        <Note>This order is from before the local network last restarted. Its chain is gone, so this is a saved record.</Note>
        <table>
          <thead><tr><th>Product</th><th>Qty</th></tr></thead>
          <tbody>
            {order.items.map((i) => <tr key={i.name}><td>{i.name}</td><td>{i.quantity}</td></tr>)}
            <tr className="sum"><td>Total</td><td><strong>{usd(order.total_usd_cents)}</strong></td></tr>
          </tbody>
        </table>
        <DeliverTo order={order} />
      </section>
      <section className="card">
        <h2 className="label">Order details</h2>
        <dl>
          <Row label="Buyer">{order.email}</Row>
          <Row label="Created">{dayTime(order.created_at)}</Row>
          {order.completed_at && <Row label="Completed">{dayTime(order.completed_at)}</Row>}
          <Row label="Amount"><Mono wei={order.amount_eth_wei} /> ETH</Row>
          <Row label="Locked rate">1 ETH = {usd(order.exchange_rate_usd_cents)}</Row>
          {order.tx_hashes.map((hash) => <Row key={hash} label="Payment tx"><Hash value={hash} /> <CopyButton value={hash} /></Row>)}
        </dl>
      </section>
    </div>
  </main>
)

export function Transactions() {
  const { config } = useStore()
  const { data, error, at, refresh } = usePoll('/merchant/transactions')
  const [tab, setTab] = useState('all')
  const [picked, setPicked] = useState(null)
  if (!data) return <main className="page"><Loading error={error} retry={refresh} /></main>
  const late = (t) => t.timing === 'LATE'
  const match = { all: () => true, confirming: (t) => t.chain_status === 'CONFIRMING', confirmed: (t) => t.chain_status === 'CONFIRMED', dropped: (t) => t.chain_status === 'DROPPED', late, linked: (t) => t.case_id }
  const tabs = [['all', 'All'], ['confirming', 'Confirming'], ['confirmed', 'Confirmed'], ['dropped', 'Dropped'], ['late', 'Late'], ['linked', 'Linked to a case']].map(([k, l]) => [k, l, data.filter(match[k]).length])
  const rows = data.filter(match[tab])
  const tx = data.find((t) => t.tx_id === picked) ?? data[0]
  const Timing = ({ t }) => (late(t) ? <Tag tone="amber">LATE</Tag> : <Tag tone="green">ON_TIME</Tag>)
  return (
    <main className="page">
      <div className="title"><h1>Transactions</h1><span className="aside">{error && 'Connection lost. '}Updated {hms(at / 1000)} · confirmations = latest − block + 1</span></div>
      <Tabs tone="blue" tabs={tabs} value={tab} onChange={setTab} />
      <section className="card scroll"><table className="list">
        <thead><tr><th>Tx hash</th><th>Order</th><th>From</th><th>Amount (ETH, exact)</th><th>Block</th><th>Block time</th><th>Timing</th><th>Confirmations</th><th>Chain status</th><th>Case</th></tr></thead>
        <tbody>{rows.map((t) => {
          const n = Math.min(t.confirmations, config.required)
          const lost = t.chain_status === 'DROPPED'
          return (
            <tr key={t.tx_id} className={t === tx ? 'picked' : ''}>
              <td><button type="button" className="text mono" aria-pressed={t === tx} title={t.tx_hash} onClick={() => setPicked(t.tx_id)}>{short(t.tx_hash)}</button></td>
              <td><OrderLink id={t.order_id} /></td><td><Hash value={t.from_address} /></td><td><Mono wei={t.amount_wei} /></td>
              <td>{lost ? <s>{block(t.block_number)}</s> : block(t.block_number)}</td><td>{hms(t.block_timestamp)}</td><td><Timing t={t} /></td>
              <td>{lost ? '–' : <div className="mini-bar"><Bar value={n} total={config.required} tone={n >= config.required ? 'green' : 'blue'} label={`Confirmations of order ${t.order_id}`} /><b>{n}/{config.required}</b></div>}</td>
              <td><Tag tone={{ CONFIRMING: 'blue', CONFIRMED: 'green', DROPPED: 'red' }[t.chain_status]}>{t.chain_status}</Tag></td>
              <td>{t.case_id ? <Link to={`/merchant/cases/${t.case_id}`}>{caseId(t.case_id)}</Link> : '–'}</td>
            </tr>
          )
        })}</tbody>
      </table>{!rows.length && <p>No transactions here yet.</p>}</section>
      {tx && <section className="card selected">
        <div><h2 className="label">Selected transaction</h2><p className="mono">{short(tx.tx_hash)}<br />to {short(tx.address)}<br />block hash {short(tx.block_hash)}<br />block timestamp {tx.block_timestamp}</p></div>
        <div><h2 className="label">Order #{tx.order_id}</h2><p>Required <Mono wei={tx.amount_eth_wei} /><br />This tx <Mono wei={tx.amount_wei} /></p><Badge code={tx.order_status} raw /></div>
        <div><h2 className="label">Deadline check</h2><p>Expires {hms(tx.expires_at)} · block time {hms(tx.block_timestamp)}</p><Timing t={tx} /></div>
        <div><h2 className="label">Related case</h2>{tx.case_id ? <><p>{caseId(tx.case_id)} · {tx.case_type}</p><CaseBadge code={tx.case_status} raw /></> : <p>None</p>}</div>
      </section>}
    </main>
  )
}

const ACTION = { AWAITING_CONTACT: 'Record choice', AWAITING_MERCHANT_VERIFICATION: 'Verify address', REFUND_IN_PROGRESS: 'Record refund', NEEDS_REVIEW: 'Review' }
const CLOSED = ['REFUNDED', 'LATE_ACCEPTED']

export function Cases() {
  const { config } = useStore()
  const { data, error, at, refresh } = usePoll('/merchant/cases')
  const [tab, setTab] = useState('open')
  if (!data) return <main className="page"><Loading error={error} retry={refresh} /></main>
  const match = {
    open: (c) => !CLOSED.includes(c.status), buyer: (c) => BUYER_TURN.includes(c.status),
    merchant: (c) => ['AWAITING_MERCHANT_VERIFICATION', 'REFUND_IN_PROGRESS'].includes(c.status),
    wait: (c) => !CLOSED.includes(c.status) && !c.unlocked, review: (c) => c.status === 'NEEDS_REVIEW', refunded: (c) => c.status === 'REFUNDED', all: () => true,
  }
  const tabs = [['open', 'Open'], ['buyer', 'Waiting for buyer'], ['merchant', 'Merchant action'], ['wait', 'Waiting for confirmations'], ['review', 'Needs review'], ['refunded', 'Refunded'], ['all', 'All']].map(([k, l]) => [k, l, data.filter(match[k]).length])
  const rows = data.filter(match[tab])
  return (
    <main className="page">
      <div className="title"><h1>Exception cases</h1><span className="aside">{error && 'Connection lost. '}Updated {hms(at / 1000)} · amounts are the amount due before gas</span></div>
      <Tabs tone="blue" tabs={tabs} value={tab} onChange={setTab} />
      <section className="card scroll"><table className="list">
        <thead><tr><th>Case</th><th>Order</th><th>Amount due (ETH)</th><th>Original tx</th><th>Case status · refund address</th><th>Last email</th><th className="act"><span className="sr">Open</span></th></tr></thead>
        <tbody>{rows.map((c) => (
          <tr key={c.case_id}>
            <td><strong>{caseId(c.case_id)}</strong><div><span className={`badge t-${c.case_type}`}>{c.case_type}</span></div></td><td><OrderLink id={c.order_id} /><div><Badge code={c.order_status} raw /></div></td>
            <td><Mono wei={c.amount_wei} /></td><td>{c.confirmations === null ? '–' : `${c.confirmations}/${config.required}`}{!c.unlocked && <small>locked</small>}</td>
            <td><CaseBadge code={c.status} raw /><small className="mono">address: {c.refund_address_status}</small></td>
            <td>{c.last_email ? <small className="mono">{c.last_email.email_type}<br />{c.last_email.status.toLowerCase()} {c.last_email.sent_at && hms(c.last_email.sent_at)}</small> : '–'}</td>
            <td className="act"><Link className={`button small ${ACTION[c.status] ? 'blue' : 'ghost'}`} to={`/merchant/cases/${c.case_id}`}>{ACTION[c.status] ?? (CLOSED.includes(c.status) ? 'View' : 'Open')}</Link></td>
          </tr>
        ))}</tbody>
      </table>{!rows.length && <p>{data.length ? 'No cases in this group.' : 'No cases. Payments that are too low, too high, late or do not match the balance appear here.'}</p>}</section>
    </main>
  )
}

function LateDecision({ act, busy }) {
  const [choice, setChoice] = useState('KEEP_ORDER')
  const [stock, setStock] = useState(false)
  const [reason, setReason] = useState('')
  const keep = choice === 'KEEP_ORDER'
  const send = (accept) => act('late-choice', { choice, accept: keep ? accept : undefined, reason })
  return (
    <form className="card focus" onSubmit={(e) => { e.preventDefault(); send(true) }}>
      <h2>Late payment decision</h2>
      <label className="field">Buyer’s choice (from Telegram)
        <select value={choice} onChange={(e) => setChoice(e.target.value)}>{Object.entries(LATE_CHOICE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      </label>
      <label className="field">Reason<input value={reason} onChange={(e) => setReason(e.target.value)} required maxLength={300} placeholder="e.g. 2 vases left in stock" /></label>
      {keep && <label className="check"><input type="checkbox" checked={stock} onChange={(e) => setStock(e.target.checked)} />Stock checked by Merchant (no stock data in system)</label>}
      <div className="actions">
        <button className="blue grow" disabled={busy || (keep && !stock)}>{keep ? 'Accept late payment' : 'Record choice'}</button>
        {keep && <button type="button" className="ghost danger" disabled={busy || !reason.trim()} onClick={() => send(false)}>Reject</button>}
      </div>
      <p className="hint">Accepting keeps the locked rate and moves the order to LATE_CONFIRMING. Cancel, change product or reject lead to a full refund.</p>
    </form>
  )
}

function Verify({ kase, order, fundsSafe, act, busy }) {
  const [told, setTold] = useState(false)
  const active = kase.status === 'AWAITING_MERCHANT_VERIFICATION'
  const tx = order.transactions.find((t) => t.case_id === kase.case_id) ?? order.transactions[0]
  return (
    <section className={active ? 'card focus' : 'card'}>
      <div className="title"><h2>Verify refund address</h2><Tag tone={kase.refund_address_status === 'VERIFIED' ? 'green' : 'blue'}>{kase.refund_address_status}</Tag></div>
      {kase.refund_address ? <div className="address"><code>{kase.refund_address}</code></div> : <p>Waiting for the buyer to enter an address on their Shop account. Never accept one sent by email or Telegram.</p>}
      {kase.refund_address && <p className="hint">Buyer paid from {SOURCE[order.payment_source_type][2]}.</p>}
      {active && <>
        <ul className="checks">
          <li className="yes">Order ID #{order.order_id} matches the case</li>
          <li className={fundsSafe ? 'yes' : 'no'}>{tx ? <>Original tx {short(tx.tx_hash)} is in this order and has {fundsSafe ? '' : 'not yet '}{order.required}/{order.required}</> : <>Balance is {fundsSafe ? '' : 'not yet '}{order.required} blocks deep</>}</li>
          <li className="yes">Network: Hardhat Local 31337 (buyer ticked)</li>
          <li className="yes">EIP-55 checksum valid</li>
        </ul>
        <label className="check"><input type="checkbox" checked={told} onChange={(e) => setTold(e.target.checked)} />I checked the address against what the buyer said</label>
        {!fundsSafe && <Note tone="amber">Original payment is still confirming. Refunds are locked until {order.required}/{order.required}.</Note>}
        <div className="actions">
          <button type="button" className="blue grow" disabled={busy || !fundsSafe || !told} onClick={() => act('verify', { approve: true })}>Mark as verified</button>
          <button type="button" className="ghost danger" disabled={busy} onClick={() => act('verify', { approve: false })}>Reject address</button>
        </div>
      </>}
    </section>
  )
}

function RecordRefund({ kase, order, fee, act, busy, run }) {
  const [hash, setHash] = useState('')
  const open = kase.status === 'REFUND_IN_PROGRESS'
  const net = BigInt(kase.amount_wei) - BigInt(fee)
  if (kase.status === 'REFUNDED') return (
    <section className="card"><div className="title"><h2>Refund recorded</h2><CaseBadge code="REFUNDED" raw /></div><dl>
      <Row label="Refund tx"><Hash value={kase.refund_tx_hash} /> <CopyButton value={kase.refund_tx_hash} /></Row>
      <Row label="To"><Hash value={kase.refund_address} /></Row><Row label="Value"><Mono wei={kase.refund_received_wei} /></Row>
      <Row label="Gas fee"><Mono wei={kase.refund_gas_fee_wei} /></Row><Row label="Recorded">{dayTime(kase.refunded_at)}</Row>
    </dl></section>
  )
  const sign = () => run('sign', async () => setHash((await api('/merchant/signer/refund', { caseId: kase.case_id })).txHash))
  return (
    <section className={open ? 'card focus' : 'card'}>
      <div className="title"><h2>Record refund</h2>{!open && <Tag tone="grey">locked</Tag>}</div>
      <dl>
        <Row label="Amount due"><Mono wei={kase.amount_wei} /> ETH</Row>
        <Row label="Expected sender"><Hash value={order.address} /> (order address)</Row>
        <Row label="Send to">{kase.refund_address ? <Hash value={kase.refund_address} /> : '–'}{!open && ' after verification'}</Row>
        {open && <Row label="Buyer gets about"><span className="mono">{eth6(net > 0n ? net : 0n)}</span> ETH after gas</Row>}
      </dl>
      {open && <div className="signer">
        <p><b>Signing wallet.</b> Holds the private keys. The Shop backend only has the xpub, so it cannot sign.</p>
        <button type="button" className="ghost small" disabled={busy} onClick={sign}>{busy === 'sign' ? 'Signing…' : 'Sign and send refund'}</button>
      </div>}
      <form onSubmit={(e) => { e.preventDefault(); act('refund', { txHash: hash.trim() }) }}>
        <input className="mono" aria-label="Refund tx hash" value={hash} disabled={!open} onChange={(e) => setHash(e.target.value)} placeholder="Refund tx hash 0x…" spellCheck="false" autoComplete="off" required />
        <button className="blue wide" disabled={busy || !open}>{busy === 'refund' ? 'Checking…' : 'Check on chain and record'}</button>
      </form>
      <p className="hint">{open ? 'The backend reads the transaction and compares sender, recipient and value plus gas.' : 'Unlocks when the address is VERIFIED. Signing happens in the Merchant signing wallet; this page never asks for a key.'}</p>
    </section>
  )
}

export function CaseDetail() {
  const { id } = useParams()
  const { data, error, at, refresh, setData } = usePoll(`/merchant/cases/${id}`)
  const { busy, error: actError, run } = useAction()
  if (!data) return <main className="page"><Loading error={error} retry={refresh} /></main>
  const { case: kase, order, emails, fundsSafe, estimatedFeeWei } = data
  const act = (name, body = {}) => run(name, async () => setData(await api(`/merchant/cases/${id}/${name}`, body)))
  const { status } = kase
  const refundable = status === 'NEEDS_REVIEW' && kase.case_type !== 'BALANCE_MISMATCH' && BigInt(kase.amount_wei) > BigInt(estimatedFeeWei)
  const live = order.transactions.filter((t) => t.chain_status !== 'DROPPED')
  const received = live.reduce((t, x) => t + BigInt(x.amount_wei), 0n)
  const at7 = { AWAITING_CONTACT: 3, AWAITING_REFUND_ADDRESS: 5, AWAITING_BUYER_CONFIRMATION: 5, AWAITING_MERCHANT_VERIFICATION: 7, REFUND_IN_PROGRESS: 8, REFUNDED: 11 }[status] ?? 0
  const s = (n) => (at7 > n ? 'done' : at7 === n ? 'now' : 'todo')
  const late = kase.case_type === 'LATE_PAYMENT' || kase.late_choice
  const accepted = status === 'LATE_ACCEPTED'
  const first = emails[0]
  const steps = [
    ['done', 'Case opened by the Backend', `${kase.case_type} · amount due ${ethFull(kase.amount_wei)} ETH · ${dayTime(kase.created_at)}`],
    first ? [first.status === 'SENT' ? 'done' : 'now', first.status === 'SENT' ? `Email sent to ${order.email}` : `Email to ${order.email} not sent yet`, `${first.email_type} · ${first.status}${first.sent_at ? ` ${hms(first.sent_at)}` : ''}`] : ['off', 'No email for this case', 'The amount needs a manual review first'],
    late ? [at7 > 3 || accepted ? 'done' : 'now', 'Buyer contacted on Telegram', 'Outside the system'] : ['off', 'Buyer contacted on Telegram', 'Outside the system – optional for this case'],
    late ? [kase.late_choice ? 'done' : 'todo', 'Late payment choice recorded', kase.late_choice ? `${kase.late_choice} · ${kase.decision_reason}` : 'Keep, cancel or change product'] : ['off', 'Late payment choice recorded', 'Only for LATE_PAYMENT cases'],
    ...(accepted ? [['done', 'Accepted at the locked rate', 'The order continues to 40 confirmations; no refund']] : [
      [s(5), 'Refund address confirmed by buyer', kase.refund_address_status],
      [fundsSafe ? 'done' : 'lock', `Original payment ≥ ${order.required} confirmations`, fundsSafe ? 'Block hash matches' : 'Still confirming'],
      [s(7), 'Merchant verifies the address', 'Order ID, original tx, network, checksum'],
      [s(8), 'Merchant signs the refund in the signing wallet', 'Outside this system · value = amount − gas'],
      [at7 === 11 ? 'done' : 'todo', 'Merchant records the refund tx hash', 'Backend checks it on the chain'],
      [at7 === 11 ? 'done' : 'todo', 'Refunded + confirmation email', 'REFUND_COMPLETED'],
    ]),
  ]
  return (
    <main className="page">
      <p><Link to="/merchant/cases">All exception cases</Link></p>
      <div className="cols-merchant">
        <section className="card">
          <h1>Case {caseId(kase.case_id)}</h1>
          <p className="badges"><span className={`badge t-${kase.case_type}`}>{kase.case_type}</span> <CaseBadge code={status} raw /></p>
          <p>Order <OrderLink id={order.order_id} /> <Badge code={order.status} raw /> · {order.email} · order value <Mono wei={order.amount_eth_wei} /> · received <Mono wei={received} /></p>
          <h2 className="label">Handling steps</h2>
          <Steps numbered items={steps} />
          <p className="hint">{error && 'Connection lost. '}Updated {hms(at / 1000)}, refreshes every 10 s.</p>
        </section>
        <div>
          <ErrorLine>{actError}</ErrorLine>
          {status === 'AWAITING_CONTACT' ? <LateDecision act={act} busy={busy} />
            : accepted ? <section className="card"><h2>Late payment accepted</h2><p>{kase.decision_reason}</p></section>
            : status === 'NEEDS_REVIEW' ? <section className="card focus"><h2>Manual review</h2><Note tone="red">{kase.case_type === 'BALANCE_MISMATCH'
                ? 'The address balance is higher than its recorded transactions, e.g. ETH sent by an exchange contract, which has no normal tx hash. The buyer enters a refund address on the order page.'
                : BigInt(kase.amount_wei) === 0n ? 'A reorg removed this money from the chain, so there is nothing to refund.'
                : refundable ? 'A reorg changed the money on this order. The amount due is still large enough to refund: ask the buyer for a refund address to continue.'
                : 'The amount due is not larger than the gas fee, so a refund would send nothing. Settle it with the buyer by hand.'}</Note>
              {refundable && <button type="button" className="blue wide" disabled={busy} onClick={() => act('resume')}>Ask the buyer for a refund address</button>}</section>
            : <><Verify kase={kase} order={order} fundsSafe={fundsSafe} act={act} busy={busy} /><RecordRefund kase={kase} order={order} fee={estimatedFeeWei} act={act} busy={busy} run={run} /></>}
        </div>
        <div>
          <section className="card">
            <h2 className="label">Incoming transactions of this order</h2>
            <div className="scroll"><table>
              <thead><tr><th>Tx / from</th><th>Amount</th><th>Conf.</th></tr></thead>
              <tbody>{order.transactions.map((t) => <tr key={t.tx_id}><td><Hash value={t.tx_hash} /><small>from <Hash value={t.from_address} /></small></td><td><Mono wei={t.amount_wei} /></td><td>{t.chain_status === 'DROPPED' ? <Tag tone="red">DROPPED</Tag> : `${Math.min(t.confirmations, order.required)}/${order.required}`}</td></tr>)}</tbody>
            </table></div>
            {!order.transactions.length && <p>No direct transaction. The address balance grew through a contract call.</p>}
            <p className="hint">A case can hold several transactions. Refund unlocks when <b>all</b> have {order.required}/{order.required}.</p>
          </section>
          <section className="card">
            <h2 className="label">Emails</h2>
            {emails.length ? <table><tbody>{emails.map((e) => <tr key={e.notification_id}><td className="mono"><small>{e.email_type}</small></td><td><Tag tone={{ SENT: 'green', FAILED: 'red' }[e.status] ?? 'amber'}>{e.status}</Tag></td><td>{dayTime(e.sent_at ?? e.created_at)}</td></tr>)}</tbody></table> : <p>No email was sent for this case.</p>}
            {(BUYER_TURN.includes(status) || (status === 'NEEDS_REVIEW' && kase.case_type === 'BALANCE_MISMATCH')) && <button type="button" className="ghost small" disabled={busy} onClick={() => act('remind')}>Send reminder email</button>}
          </section>
        </div>
      </div>
    </main>
  )
}

// Chi tiết một đơn (FR22): chủ shop biết khách mua gì để chuẩn bị hàng.
export function MerchantOrder() {
  const { id } = useParams()
  const { data: order, error, at, refresh } = usePoll(`/merchant/orders/${id}`)
  if (!order) return <main className="page"><Loading error={error} retry={refresh} /></main>
  if (order.saved) return <SavedOrder order={order} />
  return (
    <main className="page">
      <p><Link to="/merchant">Back to dashboard</Link></p>
      {!order.intact && <Note tone="red"><b>Address mismatch at index {order.derivation_index}.</b> The stored address differs from the one derived from xpub. The buyer cannot see it and refunds are blocked.</Note>}
      <div className="cols-2">
        <section className="card">
          <div className="title"><h1>Order #{order.order_id}</h1><Badge code={order.status} raw /></div>
          {order.status === 'COMPLETED' ? <Note tone="green"><b>Paid in full.</b> You can prepare and send these items.</Note> : <Note tone="amber"><b>Do not ship yet.</b> Only a COMPLETED order is fully paid and confirmed.</Note>}
          <table>
            <thead><tr><th>Product</th><th>Qty</th><th>Subtotal</th></tr></thead>
            <tbody>
              {order.items.map((i) => <tr key={i.product_id}><td><div className="item small"><img src={i.image_url} alt="" /><span>{i.name}</span></div></td><td>{i.quantity} × {usd(i.unit_price_usd_cents)}</td><td>{usd(i.unit_price_usd_cents * i.quantity)}</td></tr>)}
              <tr className="sum"><td colSpan="2">Total</td><td><strong>{usd(order.total_usd_cents)}</strong></td></tr>
            </tbody>
          </table>
          <DeliverTo order={order} />
          <p className="hint">{error && 'Connection lost. '}Updated {hms(at / 1000)}, refreshes every 10 s.</p>
        </section>
        <section className="card">
          <h2 className="label">Order details</h2>
          <dl>
            <Row label="Buyer">{order.email}</Row>
            <Row label="Paying from">{SOURCE[order.payment_source_type][2]}</Row>
            <Row label="Created">{dayTime(order.created_at)}</Row>
            <Row label="Deadline">{hms(order.expires_at)}</Row>
            {order.completed_at && <Row label="Completed">{dayTime(order.completed_at)}</Row>}
            <Row label="Amount"><Mono wei={order.amount_eth_wei} /> ETH</Row>
            <Row label="Locked rate">1 ETH = {usd(order.exchange_rate_usd_cents)} · {order.rate_provider ?? 'FALLBACK'}</Row>
            <Row label="Address"><Hash value={order.address} /> <CopyButton value={order.address} /></Row>
            <Row label="HD path"><code>{order.path}</code></Row>
          </dl>
          <h2 className="label">Payments</h2>
          {order.transactions.length ? <dl>{order.transactions.map((t) => <Row key={t.tx_id} label={<Hash value={t.tx_hash} />}><Mono wei={t.amount_wei} /> ETH · {t.chain_status === 'DROPPED' ? 'DROPPED' : `${Math.min(t.confirmations, order.required)}/${order.required}`} <Tag tone={t.timing === 'LATE' ? 'amber' : 'green'}>{t.timing}</Tag></Row>)}</dl> : <p>No transaction yet.</p>}
          {order.cases.length > 0 && <>
            <h2 className="label">Exception cases</h2>
            {order.cases.map((c) => <p key={c.case_id}><Link to={`/merchant/cases/${c.case_id}`}>{caseId(c.case_id)}</Link> <CaseBadge code={c.status} raw /></p>)}
          </>}
        </section>
      </div>
    </main>
  )
}
