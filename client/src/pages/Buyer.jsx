import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, useAction, usePoll } from '../api.js'
import { BUYER_TURN, CASE_NAME, SOURCE, block, caseId, dayTime, ethFull, hms, mmss, usd, zone } from '../format.js'
import { useCount } from '../motion.js'
import { useStore } from '../store.jsx'
import { Address, Ago, Badge, Bar, CaseBadge, CopyButton, DeliverTo, ErrorLine, Hash, Loading, Note, PastOrders, Row, Steps, Tabs, Tag, useNow } from '../ui.jsx'
import { fund, payWithMetaMask, topUpEth } from '../wallet.js'

const sentKey = (order) => `sent:${order.address}`
const Eth = ({ wei }) => <span className="mono">{ethFull(wei)} ETH</span>
const sum = (txs) => txs.reduce((t, x) => t + BigInt(x.amount_wei), 0n)

// Đồng hồ theo hạn của Backend, bù lệch giờ giữa máy khách và máy chủ.
function useCountdown(order, at) {
  const now = useNow(500)
  return order ? Math.max(0, Math.ceil(order.expires_at - order.server_time - (now - at) / 1000)) : 0
}

const Safety = () => <Note tone="green"><b>We never ask for your seed phrase, private key, password or OTP.</b> Support is only via the Telegram link on this site.</Note>

export function Pay() {
  const { id } = useParams()
  const { config } = useStore()
  const { data: order, error, at, refresh } = usePoll(`/orders/${id}`)
  const left = useCountdown(order, at)
  const { busy, error: payError, run } = useAction()
  const [needsFunds, setNeedsFunds] = useState(null)
  const navigate = useNavigate()
  const again = useOrderAgain(order)
  // Máy chủ vừa thấy tiền trong lúc khách đang mở trang này thì chuyển sang trang trạng thái.
  const last = useRef(null)
  useEffect(() => {
    if (last.current === 'PENDING_PAYMENT' && !['PENDING_PAYMENT', 'EXPIRED'].includes(order?.status)) navigate(`/orders/${id}/status`, { replace: true })
    last.current = order?.status ?? null
  }, [order?.status])
  if (!order) return <main className="page"><Loading error={error} retry={refresh} /></main>

  const sent = (hash) => {
    sessionStorage.setItem(sentKey(order), hash)
    navigate(`/orders/${id}/status`)
  }
  const metamask = () => run('mm', async () => {
    setNeedsFunds(null)
    try {
      sent(await payWithMetaMask(order, config.chainId))
    } catch (e) {
      setNeedsFunds(e.code?.needsFunds ?? null)
      throw e
    }
  })
  const topUp = () => run('fund', async () => { await fund(needsFunds, topUpEth(order.amount_eth_wei), config.chainId); setNeedsFunds(null) })
  const pending = order.status === 'PENDING_PAYMENT'
  const open = pending && left > 0
  const uri = `ethereum:${order.address}@${config.chainId}?value=${order.amount_eth_wei}`
  const items = order.items.reduce((n, i) => n + i.quantity, 0)

  return (
    <main className="page">
      <div className="cols-pay">
        <div>
        <section className="card">
          <div className="title"><h1>Order #{order.order_id}</h1><Badge code={order.status} /><span className="aside">Created {hms(order.created_at)} · {items} {items === 1 ? 'item' : 'items'} · {usd(order.total_usd_cents)}</span></div>
          {!pending && order.status !== 'EXPIRED' && <Note tone="amber"><p>We already see a payment for this order. <b>Do not send again.</b></p><Link className="button blue" to={`/orders/${id}`}>Go to payment status</Link></Note>}
          {(order.status === 'EXPIRED' || (pending && left === 0)) && <Note tone="grey"><p>Payment window closed. <b>Do not send ETH to this address.</b> The QR and address are hidden. If you already sent, we still watch this address and will email you.</p><div className="actions"><button type="button" onClick={again}>Create a new order (same items)</button><Link className="button ghost" to={`/orders/${id}`}>View order</Link></div></Note>}
          {open && <div className="pay">
            <div>
              <h2 className="label">Send exactly</h2>
              <p className="amount"><span className="mono">{ethFull(order.amount_eth_wei)}</span> <b>ETH</b> <CopyButton value={ethFull(order.amount_eth_wei)} label="Copy ETH amount" /></p>
              <p className="hint">= {usd(order.total_usd_cents)} at <b>1 ETH = {usd(order.exchange_rate_usd_cents)}</b> · rate source {order.rate_source === 'API' ? <Tag tone="green">API · {order.rate_provider}</Tag> : <Tag tone="amber">FALLBACK</Tag>} · locked {hms(order.created_at)}</p>
              <h2 className="label">To this address (only for order #{order.order_id})</h2>
              <Address value={order.address} />
              <Note tone="amber">Network: <b>Hardhat Local, chain ID {config.chainId}</b>. Send ETH on this network only. ETH sent on Ethereum mainnet <b>will not reach us and cannot be recovered</b>.</Note>
              <p className="hint">Derived from the HD wallet at <code>{order.path}</code>.</p>
              <div className="actions">
                <button type="button" className="grow" disabled={!!busy} onClick={metamask}>{busy === 'mm' ? 'Waiting for MetaMask…' : payError ? 'Try MetaMask again' : 'Pay with MetaMask'}</button>
                <Link className="button ghost grow" to={`/orders/${id}/status`}>I paid from another wallet</Link>
              </div>
              <p className="hint">MetaMask fills in the address and amount; you only confirm and sign. The second button only opens the status page – it does not mark the order as paid.</p>
              <ErrorLine>{payError}</ErrorLine>
              {needsFunds && <button type="button" className="blue" disabled={!!busy} onClick={topUp}>{busy === 'fund' ? 'Sending…' : `Get ${topUpEth(order.amount_eth_wei)} ETH on Hardhat Local`}</button>}
            </div>
            <figure>
              <div className="qr"><QRCodeSVG value={uri} size={208} fgColor="#241812" title="Payment QR code" /></div>
              <figcaption>Scan with a mobile wallet. QR holds address, chain and amount (EIP-681). Scanning is not a payment.</figcaption>
            </figure>
          </div>}
        </section>
      {pending && <p className="strip" role="status"><i className="pulse" /><b>{error ? 'Connection lost, showing the last known state.' : 'Waiting for your payment on the blockchain.'}</b> <span>Checked <Ago at={at} /> · refreshes every 10 s. The order changes only when our server sees your transaction in a block.</span></p>}
        </div>
        <aside className="card">
          <h2 className="label">Rate and address valid for</h2>
          <p className={left < 120 ? 'timer low' : 'timer'}><strong>{mmss(open ? left : 0)}</strong> left</p>
          <div className={`plainbar ${left < 120 ? 'red' : ''}`}><i style={{ transform: `scaleX(${open ? left / config.windowSec : 0})` }} /></div>
          {open && left < 120
            ? <Note tone="amber">Less than 2 minutes left. A transaction that lands in a block <b>after {hms(order.expires_at)}</b> is a late payment and is held for review.</Note>
            : <p className="hint">Deadline <b>{hms(order.expires_at)}</b> ({zone()}). On time means the <b>block</b> holding your payment has a timestamp before the deadline.</p>}
          <hr />
          <h2 className="label">Payment rules</h2>
          <ul className="rules">
            <li>Send the exact amount in <b>one</b> transaction.</li>
            <li>Less than the amount: <b>cannot be topped up</b>; the full amount is refunded minus network fee.</li>
            <li>More than the amount: the order goes ahead; the excess is refunded minus network fee.</li>
            <li>In a block after the deadline: late payment, held for review.</li>
            <li>Paying from: <b>{SOURCE[order.payment_source_type][2]}</b> (chosen at checkout).</li>
          </ul>
          <Safety />
          <HelpButton order={order} />
        </aside>
      </div>
    </main>
  )
}

function useOrderAgain(order) {
  const { setCart } = useStore()
  const navigate = useNavigate()
  return () => {
    setCart(Object.fromEntries(order.items.map((i) => [i.product_id, i.quantity])))
    navigate('/checkout')
  }
}

function StatusNote({ order, sent }) {
  const live = order.transactions.filter((t) => t.chain_status !== 'DROPPED')
  const received = sum(live)
  const due = BigInt(order.amount_eth_wei)
  const excess = received > due ? received - due : 0n
  const waiting = sent && !order.transactions.some((t) => t.tx_hash === sent)
  const moved = order.transactions.find((t) => t.reorgs > 0 && t.chain_status === 'CONFIRMING')
  const dropped = order.transactions.find((t) => t.chain_status === 'DROPPED')
  if (moved) return <Note tone="amber">The chain replaced a block (reorg). Your transaction was found again in block <b>{block(moved.block_number)}</b>; the amount was re-checked and counting restarted. The 15-minute deadline is <b>not</b> applied again.</Note>
  switch (order.status) {
    case 'PENDING_PAYMENT': return waiting
      ? <Note>Your wallet reported <Hash value={sent} />, but we have <b>not seen it in a block yet</b>. Do not send again. On time or late is decided by the block time, not by when you pressed Send.</Note>
      : <Note tone="amber">We have not seen a payment for this order yet. We read new blocks every 10 seconds.</Note>
    case 'RECEIVED': case 'CONFIRMING': return <Note tone="green">Payment received <b>on time</b> and the <b>amount matches</b> exactly. We are waiting for the network to confirm it.</Note>
    case 'OVERPAID': return <Note tone="orange">Received <Eth wei={received} />; order value <Eth wei={due} />. The order continues; the excess <b><Eth wei={excess} /></b> will be refunded (minus network fee) after {order.required} confirmations.</Note>
    case 'UNDERPAID': return <Note tone="red">You sent <b>less</b> than the order amount. Top-ups are <b>not accepted</b>; the order will not be delivered and the <b>full amount</b> you sent will be refunded, minus the network fee.</Note>
    case 'EXPIRED': return waiting
      ? <Note tone="amber">The payment window has closed. We are looking for the transaction you just sent.</Note>
      : <Note tone="grey">No payment reached a block within 15 minutes. The old rate is no longer valid. <b>Do not send to the old address.</b></Note>
    case 'LATE_REVIEW': {
      const late = live.at(-1)
      return <Note tone="purple">Your payment landed in a block at <b>{late && hms(late.block_timestamp)}</b>, after the deadline {hms(order.expires_at)}. Contact us on the official <b>Telegram</b> channel and choose what to do.</Note>
    }
    case 'LATE_CONFIRMING': return <Note tone="purple">Paid after the deadline. You chose to keep the order and the Merchant accepted it at the <b>original locked rate</b>. Completes at {order.required}/{order.required}.</Note>
    case 'LATE_REFUND': return <Note tone="pink">The order is cancelled. The <b>full amount</b> will be refunded, minus the network fee.</Note>
    case 'NEEDS_REVIEW': return dropped
      ? <Note tone="red">After a block change, your transaction is <b>no longer on the chain</b>. The order cannot complete automatically. The Merchant will review it. <b>Do not send a new payment to this address.</b> To buy now, create a new order.</Note>
      : <Note tone="red">The balance of this order’s address does not match a direct payment, for example a transfer through a contract. The Merchant is reviewing it.</Note>
    case 'COMPLETED': return <Note tone="green"><b>Payment complete.</b> {order.required}/{order.required} confirmations and the block hash still matches. Your order is being prepared.</Note>
    case 'REFUNDED': return <Note tone="green"><b>Refund sent.</b> The network fee was deducted from the refund.</Note>
  }
}

function Confirmations({ order, live, error }) {
  const n = live.length ? Math.min(order.required, ...live.map((t) => t.confirmations)) : 0
  const shown = useCount(n)
  if (!live.length) return null
  const tone = error || order.scan.last_error ? 'grey' : n >= order.required ? 'green' : order.status.startsWith('LATE') ? 'purple' : 'blue'
  return <>
    <p className={`count ${tone}`}><strong>{shown} / {order.required}</strong> confirmations</p>
    <Bar value={n} total={order.required} tone={tone} label="Block confirmations" />
    <p className="hint">{n < order.required ? `${order.required - n} more ${order.required - n === 1 ? 'block' : 'blocks'} needed. About ${Math.round(order.required * 12 / 60)} minutes on Ethereum; about ${order.required} seconds on Hardhat Local (1 block per second).` : 'The threshold is reached.'} The threshold comes from server settings (REQUIRED_CONFIRMATIONS = {order.required}).</p>
  </>
}

const Timing = ({ tx }) => (tx.timing === 'ON_TIME' ? <Tag tone="green">ON TIME</Tag> : <Tag tone="amber">LATE</Tag>)

function StatusSteps({ order, live }) {
  const tx = live[0]
  const n = tx ? Math.min(order.required, ...live.map((t) => t.confirmations)) : 0
  const done = order.status === 'COMPLETED'
  return <Steps items={[
    ['done', 'Order created, rate locked', `${hms(order.created_at)} · 1 ETH = ${usd(order.exchange_rate_usd_cents)} · address index ${order.derivation_index}`],
    tx ? ['done', `Payment seen in block ${block(tx.block_number)}`, `Block time ${hms(tx.block_timestamp)} – ${tx.timing === 'ON_TIME' ? 'on time' : 'late'}, deadline ${hms(order.expires_at)}`]
      : ['now', 'Payment seen in a block', 'We read new blocks every 10 s'],
    tx ? ['done', 'Amount checked', `Received ${ethFull(sum(live))} ETH, required ${ethFull(order.amount_eth_wei)} ETH (compared in wei)`] : ['todo', 'Amount checked', 'Compared in wei'],
    done ? ['done', `Confirmed ${order.required} / ${order.required}`, 'The block hash still matches'] : [tx ? 'now' : 'todo', `Confirming ${n} / ${order.required}`, `Block hash checked every 10 s; the order completes only at ${order.required}/${order.required}`],
    [done ? 'done' : 'todo', 'Completed', 'Final status; no further action needed from you'],
  ]} />
}

// Biểu mẫu địa chỉ hoàn: xác nhận địa chỉ đã gửi, hoặc tự điền.
function RefundForm({ order, kase, setOrder }) {
  const { config } = useStore()
  const [address, setAddress] = useState('')
  const [other, setOther] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const { busy, error, setError, run } = useAction()
  const canPropose = kase.status === 'AWAITING_BUYER_CONFIRMATION'
  const proposed = canPropose && !other
  const submit = (e) => {
    e.preventDefault()
    run('send', async () => setOrder(await api(`/orders/${order.order_id}/cases/${kase.case_id}/address`, { address: proposed ? undefined : address.trim(), confirmed: agreed })))
  }
  const agree = <label className="check"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /><span>I will receive the refund on <b>Hardhat Local (chain ID {config.chainId})</b>.</span></label>
  return (
    <form onSubmit={submit}>
      <h2 className="label">Refund address · you paid from {SOURCE[order.payment_source_type][2]}</h2>
      {proposed ? <>
        <p>Your payment came from this address. Is it a wallet <b>you control</b>?</p>
        <div className="address"><code>{kase.refund_address}</code></div>
      </> : <>
        {kase.refund_address_status === 'REJECTED' && <Note tone="amber">The Merchant did not accept the previous address. Check it and enter it again.</Note>}
        <p>Enter a <b>personal wallet</b> address for the refund:</p>
        <input aria-label="Refund address" className="mono" value={address} onChange={(e) => { setAddress(e.target.value); setError('') }} placeholder="0x…" spellCheck="false" autoComplete="off" required />
      </>}
      <ErrorLine>{error}</ErrorLine>
      {!proposed && <Note tone="amber">Do not enter an exchange deposit address. Several different sending addresses also require you to enter one.</Note>}
      {agree}
      <div className="actions">
        <button className="blue grow" disabled={busy || !agreed}>{busy ? 'Saving…' : proposed ? 'Yes, refund to this address' : 'Save refund address'}</button>
        {canPropose && <button type="button" className="ghost" onClick={() => { setOther(!other); setError('') }}>{other ? 'Use sending address' : 'No – enter another'}</button>}
      </div>
      <p className="hint">We only refund to an address confirmed here, never to one sent by email or chat.</p>
    </form>
  )
}

const HelpButton = ({ order, main }) => order.support_url && <a className={`button ${main ? 'blue' : 'ghost small'}`} href={order.support_url} target="_blank" rel="noreferrer">Get help on Telegram</a>

function CaseAction({ order, kase, setOrder }) {
  const { config } = useStore()
  const manual = kase.status === 'NEEDS_REVIEW' && kase.case_type === 'BALANCE_MISMATCH'
  if (['AWAITING_REFUND_ADDRESS', 'AWAITING_BUYER_CONFIRMATION'].includes(kase.status) || manual) return <RefundForm order={order} kase={kase} setOrder={setOrder} />
  if (kase.status === 'AWAITING_CONTACT') return <>
    <h2 className="label">Tell us what to do</h2>
    <ul className="rules">
      <li><b>Keep the order</b> – if in stock, at the original locked rate (amount still checked)</li>
      <li><b>Cancel</b> – full refund</li>
      <li><b>Change product</b> – full refund, then a new order</li>
    </ul>
    {config.telegramUrl ? <HelpButton order={order} main /> : <Note>Telegram support is not available right now. The Merchant will contact you by email.</Note>}
    <p className="hint">Our Telegram bot opens on this order and passes your choice to the Merchant, who records the decision.</p>
  </>
  if (kase.status === 'REFUNDED') return <>
    <h2 className="label">Refund sent</h2>
    <dl>
      <Row label="Refund tx"><Hash value={kase.refund_tx_hash} /> <CopyButton value={kase.refund_tx_hash} /></Row>
      <Row label="To"><Hash value={kase.refund_address} /></Row>
      <Row label="Amount due"><Eth wei={kase.amount_wei} /></Row>
      <Row label="Network fee"><Eth wei={kase.refund_gas_fee_wei} /></Row>
      <Row label="You received"><b><Eth wei={kase.refund_received_wei} /></b></Row>
    </dl>
  </>
  if (kase.status === 'LATE_ACCEPTED') return <><h2 className="label">Late payment accepted</h2><Note tone="purple">Your order continues at the original locked rate.{kase.decision_reason && ` Merchant’s note: ${kase.decision_reason}`}</Note></>
  if (kase.status === 'NEEDS_REVIEW') return <><h2 className="label">Under review</h2><Note tone="red">This amount cannot be refunded automatically, for example because it is <b>not more than the network fee</b> or a block change affected it. The Merchant will review it and contact you.</Note></>
  return <>
    <h2 className="label">Refund address</h2>
    <p>You confirmed:</p>
    <div className="address"><code>{kase.refund_address}</code></div>
    <Note>{kase.status === 'REFUND_IN_PROGRESS' ? 'The address is verified. The Merchant is signing the refund.' : 'The Merchant is checking the address. It is now read-only; to change it, contact Telegram.'}</Note>
  </>
}

function CaseCard({ order, kase, live }) {
  const { me, config } = useStore()
  const n = live.length ? Math.min(order.required, ...live.map((t) => t.confirmations)) : 0
  const safe = kase.case_type === 'BALANCE_MISMATCH' || (live.length > 0 && n >= order.required)
  const at = { AWAITING_CONTACT: 2, AWAITING_REFUND_ADDRESS: 3, AWAITING_BUYER_CONFIRMATION: 3, AWAITING_MERCHANT_VERIFICATION: 5, REFUND_IN_PROGRESS: 6, REFUNDED: 8 }[kase.status]
  const late = kase.case_type === 'LATE_PAYMENT' || kase.late_choice
  const state = (i) => (at > i ? 'done' : at === i ? 'now' : 'todo')
  const steps = [
    ['done', `Case opened – ${CASE_NAME[kase.case_type]}`, `${dayTime(kase.created_at)} · amount due ${ethFull(kase.amount_wei)} ETH`],
    ...(at || kase.status === 'LATE_ACCEPTED' ? [['done', config.emailCodes ? `Email to ${me.buyer}` : 'Message on your Emails page', 'Explains the case and the official Telegram channel']] : []),
    ...(late ? [[kase.status === 'LATE_ACCEPTED' ? 'done' : state(2), 'Tell us your choice on Telegram', 'Keep, cancel or change product']] : []),
  ]
  if (kase.status === 'LATE_ACCEPTED') steps.push(['done', 'Accepted by the Merchant', 'The order continues, no refund'])
  else if (at) steps.push(
    [state(3), 'Confirm your refund address', 'On this page, signed in to your Shop account'],
    [safe ? 'done' : 'lock', `Original payment reaches ${order.required} confirmations`, `Now ${n} / ${order.required}${safe ? '' : ` – no refund can be sent before ${order.required}/${order.required}`}`],
    [state(5), 'Merchant verifies the address', 'Order ID, original tx, network and checksum'],
    [state(6), 'Merchant sends the refund', 'Network fee is deducted from the refund'],
    [at === 8 ? 'done' : 'todo', 'Refunded', 'Refund tx hash shown here; confirmation email'],
  )
  else steps.push(['now', 'Merchant reviews the case', 'We will contact you'])
  return <section className="card"><div className="title"><h2 className="label">Case {caseId(kase.case_id)}</h2><CaseBadge code={kase.status} /></div><Steps items={steps} /></section>
}

export function OrderPage() {
  const { id } = useParams()
  const { data: order, error, at, refresh, setData } = usePoll(`/orders/${id}`)
  const again = useOrderAgain(order)
  if (!order) return <main className="page"><Loading error={error} retry={refresh} /></main>
  const live = order.transactions.filter((t) => t.chain_status !== 'DROPPED')
  const sent = sessionStorage.getItem(sentKey(order))
  const pick = (c) => BUYER_TURN.includes(c.status) || (c.status === 'NEEDS_REVIEW' && c.case_type === 'BALANCE_MISMATCH')
  const cases = [...order.cases].sort((a, b) => pick(b) - pick(a) || b.case_id - a.case_id)
  const offerAgain = ['EXPIRED', 'REFUNDED', 'LATE_REFUND'].includes(order.status) || (order.status === 'NEEDS_REVIEW' && !live.length && !order.cases.length)
  const offline = error || order.scan.last_error
  const updated = <p className="hint" role="status">{offline && <b>We cannot reach the blockchain node. Status and count are kept, not reset. </b>}Last updated <Ago at={at} /> · latest block {block(order.scan.last_scanned_block)} · refreshes every 10 s.</p>
  const head = <div className="title"><h1>Order #{order.order_id}</h1><Badge code={order.status} />{!cases.length && <span className="aside">{usd(order.total_usd_cents)} · <span className="mono">{ethFull(order.amount_eth_wei)} ETH</span></span>}</div>
  const newOrder = offerAgain && <><button type="button" className="wide" onClick={again}>Create a new order (same items)</button><p className="hint">New order = new address, new rate, new 15 minutes.</p></>
  return (
    <main className="page">
      {cases.length ? cases.map((kase, i) => (
        <div className="cols-case" key={kase.case_id}>
          {i === 0 ? <section className="card">
            {head}
            <StatusNote order={order} sent={sent} />
            {!['COMPLETED', 'REFUNDED'].includes(order.status) && <Confirmations order={order} live={live} error={offline} />}
            <dl>
              <Row label="Required"><Eth wei={order.amount_eth_wei} /> ({usd(order.total_usd_cents)})</Row>
              <Row label="Received"><Eth wei={live.length ? sum(live) : cases[0].amount_wei} />{!live.length && ' (seen in the address balance)'}</Row>
              {live.map((t) => <Row key={t.tx_id} label="Payment tx"><Hash value={t.tx_hash} /> · block {block(t.block_number)} <Timing tx={t} /></Row>)}
            </dl>
            <DeliverTo order={order} />
            {newOrder}
            <Safety />
            <HelpButton order={order} />
            {updated}
          </section> : <section className="card"><h2>Another case on order #{order.order_id}</h2><p>{CASE_NAME[kase.case_type]}, <Eth wei={kase.amount_wei} /></p></section>}
          <section className={pick(kase) ? 'card focus' : 'card'}><CaseAction order={order} kase={kase} setOrder={setData} /></section>
          <CaseCard order={order} kase={kase} live={live} />
        </div>
      )) : (
        <div className="cols-status">
          <section className="card">
            {order.status === 'COMPLETED' && <img className="bloom" src="/drum.webp" alt="" />}
            {head}
            <StatusNote order={order} sent={sent} />
            <Confirmations order={order} live={live} error={offline} />
            {order.status === 'PENDING_PAYMENT' && <Link className="button" to={`/orders/${id}/pay`}>Back to payment</Link>}
            {newOrder}
            {!['EXPIRED', 'NEEDS_REVIEW'].includes(order.status) && <StatusSteps order={order} live={live} />}
          </section>
          <section className="card">
            <h2 className="label">Transaction (read from the blockchain)</h2>
            {order.transactions.map((t) => (
              <dl key={t.tx_id} className={t.chain_status === 'DROPPED' ? 'gone' : ''}>
                <Row label="Tx hash"><Hash value={t.tx_hash} /> <CopyButton value={t.tx_hash} /></Row>
                <Row label="From"><Hash value={t.from_address} /></Row>
                <Row label="To"><Hash value={order.address} /> (order #{order.order_id})</Row>
                <Row label="Amount"><Eth wei={t.amount_wei} /></Row>
                <Row label="Block">{t.chain_status === 'DROPPED' ? <Tag tone="red">DROPPED</Tag> : <>{block(t.block_number)} · <Hash value={t.block_hash} /></>}</Row>
                <Row label="Block time">{hms(t.block_timestamp)} <Timing tx={t} /></Row>
              </dl>
            ))}
            <DeliverTo order={order} />
            {!order.transactions.length && <p>No transaction to <Hash value={order.address} /> yet.</p>}
            {updated}
            <HelpButton order={order} />
            <p className="hint">You can close this page; the order stays in <Link to="/orders">My orders</Link>. We email you only if something needs your action.</p>
          </section>
        </div>
      )}
    </main>
  )
}

const Again = ({ order }) => <button type="button" className="ghost small" onClick={useOrderAgain(order)}>Create new order</button>

const GROUPS = {
  progress: ['PENDING_PAYMENT', 'RECEIVED', 'CONFIRMING', 'LATE_CONFIRMING', 'OVERPAID'],
  review: ['UNDERPAID', 'LATE_REVIEW', 'LATE_REFUND', 'NEEDS_REVIEW'],
  done: ['COMPLETED', 'EXPIRED', 'REFUNDED'],
}
export function Orders() {
  const { data: past } = usePoll('/orders/past', 0)
  const { data, error, at, refresh } = usePoll('/orders')
  const { config: { required } } = useStore()
  const [tab, setTab] = useState('all')
  const now = useNow()
  if (!data) return <main className="page"><Loading error={error} retry={refresh} /></main>
  const turn = (o) => o.status === 'PENDING_PAYMENT' || o.cases.some((c) => BUYER_TURN.includes(c.status) || (c.status === 'NEEDS_REVIEW' && c.case_type === 'BALANCE_MISMATCH'))
  const match = { all: () => true, action: turn, progress: (o) => GROUPS.progress.includes(o.status), review: (o) => GROUPS.review.includes(o.status), done: (o) => GROUPS.done.includes(o.status) }
  const tabs = [['all', 'All'], ['action', 'Needs my action'], ['progress', 'Payment in progress'], ['review', 'Refund / review'], ['done', 'Completed or expired']].map(([k, l]) => [k, l, data.filter(match[k]).length])
  const rows = data.filter(match[tab])
  const meaning = (o) => {
    const left = Math.max(0, Math.ceil(o.expires_at - o.server_time - (now - at) / 1000))
    return {
      PENDING_PAYMENT: left ? `Waiting for your payment – ${mmss(left)} left` : 'Payment window closed, checking the last blocks',
      RECEIVED: 'Payment detected, checking time and amount', CONFIRMING: `On time, exact amount – ${o.confirmations}/${required} confirmations`,
      OVERPAID: `Paid more – order confirming ${o.confirmations}/${required}, excess to be refunded`, UNDERPAID: 'Paid less – cannot top up, full refund',
      EXPIRED: 'No payment in a block within 15 minutes', LATE_REVIEW: 'Paid after the deadline – contact us on Telegram',
      LATE_CONFIRMING: `Late payment accepted at locked rate – ${o.confirmations}/${required}`, LATE_REFUND: 'Order cancelled – full refund',
      NEEDS_REVIEW: 'Under manual review by the Merchant', COMPLETED: `Paid and confirmed (${required}/${required})`, REFUNDED: 'Full refund sent',
    }[o.status]
  }
  const step = (o) => {
    if (o.status === 'PENDING_PAYMENT') return ['Pay now', '/pay']
    if (o.cases.some((c) => ['AWAITING_REFUND_ADDRESS', 'AWAITING_BUYER_CONFIRMATION'].includes(c.status))) return ['Confirm refund address', '']
    if (o.status === 'LATE_REVIEW') return ['See options', '']
    return [{ REFUNDED: 'View refund', COMPLETED: 'View order', NEEDS_REVIEW: 'Details & support' }[o.status] ?? 'View status', '']
  }
  return (
    <main className="page">
      <div className="title"><h1>My orders</h1><span className="aside">{error && 'Connection lost. '}Updated {hms(at / 1000)} · statuses come from our server after it reads the blockchain</span></div>
      {!data.length ? <section className="card empty"><img src="/lotus.svg" alt="" width="96" /><p>{past?.length ? 'No current orders.' : 'You have no orders yet.'}</p><Link className="button" to="/">View products</Link></section> : <>
        <Tabs tabs={tabs} value={tab} onChange={setTab} />
        <div className="card scroll"><table className="list order-list">
          <thead><tr><th>Order</th><th>Items</th><th>Total</th><th>ETH amount</th><th>Status</th><th>What it means</th><th className="act">Next step</th></tr></thead>
          <tbody>{rows.map((o) => {
            const [label, path] = step(o)
            return (
              <tr key={o.order_id}>
                <td><Link to={`/orders/${o.order_id}`}><strong>#{o.order_id}</strong></Link><small>{dayTime(o.created_at)}</small></td>
                <td className="wrap">{o.items.map((i) => i.name + (i.quantity > 1 ? ` × ${i.quantity}` : '')).join(', ')}</td>
                <td data-label="Total">{usd(o.total_usd_cents)}</td><td className="mono" data-label="ETH amount">{ethFull(o.amount_eth_wei)}</td>
                <td><Badge code={o.status} /><small className="mono">{o.status}</small></td>
                <td className="wrap">{turn(o) && <i className="alert" />}{meaning(o)}{o.cases.filter((c) => c.status !== 'LATE_ACCEPTED').map((c) => <div key={c.case_id}><CaseBadge code={c.status} /></div>)}</td>
                <td className="act">{o.status === 'EXPIRED' ? <Again order={o} /> : <Link className={turn(o) ? 'button small' : 'button ghost small'} to={`/orders/${o.order_id}${path}`}>{label}</Link>}</td>
              </tr>
            )
          })}</tbody>
        </table>{!rows.length && <p>No orders in this group.</p>}</div>
      </>}
      <PastOrders orders={past} />
    </main>
  )
}

export function Inbox() {
  const { me, config } = useStore()
  const { data, error, refresh } = usePoll('/emails')
  if (!data) return <main className="page"><Loading error={error} retry={refresh} /></main>
  return (
    <main className="page narrow">
      <div className="title"><h1>Emails</h1></div>
      <p>Messages about your orders.{config.emailCodes && <> We also send them to <b>{me.buyer}</b>; check the spam folder if you do not see them.</>}</p>
      {!data.length && <section className="card empty"><p>No emails yet. We only write when a payment is too low, too high or late.</p></section>}
      {data.map((m) => (
        <article key={m.notification_id} className="card">
          <div className="title"><h2>{m.subject}</h2><span className="aside">{dayTime(m.created_at)}</span></div>
          {m.body.map((line, i) => <p key={i}>{line}</p>)}
          <Link to={`/orders/${m.order_id}`}>Open order #{m.order_id}</Link>
        </article>
      ))}
    </main>
  )
}
