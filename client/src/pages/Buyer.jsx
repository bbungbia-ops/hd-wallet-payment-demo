import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, useAction, usePoll } from '../api.js'
import { DemoTools } from '../DemoTools.jsx'
import { CASE_STATUS, CASE_TYPE, LATE_CHOICE, ORDER_STATUS, clock, eth, ethFull, ethShort, usd } from '../format.js'
import { useStore } from '../store.jsx'
import { Badge, ErrorLine, Hash, Copy, Loading, Note, Row, Updated, Weave } from '../ui.jsx'
import { fund, payWithMetaMask } from '../wallet.js'

const sentKey = (order) => `sent:${order.address}`

// Đồng hồ theo hạn của Backend, bù lệch giờ giữa máy khách và máy chủ.
function useCountdown(order, at) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [])
  return order ? Math.max(0, Math.ceil(order.expires_at - order.server_time - (now - at) / 1000)) : 0
}

const OrderLines = ({ order }) => (
  <ul className="lines compact">
    {order.items.map((l) => (
      <li key={l.product_id}>
        <img src={l.image_url} alt="" width="72" height="58" />
        <div><strong>{l.name}</strong><span>{l.quantity} x {usd(l.unit_price_usd_cents)}</span></div>
        <strong className="money">{usd(l.quantity * l.unit_price_usd_cents)}</strong>
      </li>
    ))}
  </ul>
)

export function Pay() {
  const { id } = useParams()
  const { config } = useStore()
  const { data: order, error, at, refresh } = usePoll(`/orders/${id}`)
  const left = useCountdown(order, at)
  const { busy, error: payError, setError, run } = useAction()
  const [needsFunds, setNeedsFunds] = useState(null)
  const navigate = useNavigate()
  if (!order) return <main className="page"><Loading error={error} retry={refresh} /></main>

  const sent = (hash) => {
    sessionStorage.setItem(sentKey(order), hash)
    navigate(`/don/${id}`)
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
  const topUp = () => run('fund', async () => { await fund(needsFunds, config.chainId); setNeedsFunds(null) })
  const open = order.status === 'PENDING_PAYMENT' && left > 0
  const uri = `ethereum:${order.address}@${config.chainId}?value=${order.amount_eth_wei}`

  return (
    <main className="page with-demo">
      <div>
        <h1>Thanh toán đơn #{order.order_id}</h1>
        {order.status !== 'PENDING_PAYMENT' ? (
          <Note tone={order.status === 'EXPIRED' ? 'warn' : 'info'}>
            <p>{order.status === 'EXPIRED' ? 'Đơn đã hết hạn thanh toán, tỷ giá không còn hiệu lực.' : 'Shop đã thấy giao dịch của đơn này. Đừng gửi thêm tiền.'}</p>
            <Link className="button" to={`/don/${id}`}>Xem trạng thái đơn</Link>
          </Note>
        ) : left === 0 ? (
          <Note tone="warn"><p>Đã hết 15 phút, đừng chuyển tiền nữa. Nếu bạn vừa gửi, Shop vẫn sẽ thấy giao dịch và báo cách xử lý.</p><Link className="button" to={`/don/${id}`}>Xem trạng thái đơn</Link></Note>
        ) : (
          <p className={left < 120 ? 'timer low' : 'timer'}>
            <strong>{String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}</strong>
            <span>{left < 120 ? 'Sắp hết hạn. Chỉ gửi nếu giao dịch kịp vào block.' : 'còn lại để giao dịch vào block'}</span>
          </p>
        )}
        <div className="pay">
          <div className="pay-main">
            <p className="label">Số ETH phải trả</p>
            <p className="amount">{ethFull(order.amount_eth_wei)} <small>ETH</small></p>
            <p className="hint">{usd(order.total_usd_cents)} theo tỷ giá đã khóa {usd(order.exchange_rate_usd_cents)} cho 1 ETH, {order.rate_source === 'API' ? 'lấy từ CoinGecko' : 'là tỷ giá dự phòng vì chưa kết nối được CoinGecko'}.</p>
            <Copy value={ethFull(order.amount_eth_wei)} label="Chép số ETH" />
            <p className="label">Địa chỉ nhận của riêng đơn này</p>
            <Copy value={order.address} label="Chép địa chỉ" />
            <p className="hint">Sinh từ ví HD tại <code>{order.path}</code></p>
            <button type="button" className="wide" disabled={!open || busy} onClick={metamask}>{busy === 'mm' ? 'Đang chờ MetaMask…' : 'Trả bằng MetaMask'}</button>
            <ErrorLine>{payError}</ErrorLine>
            {needsFunds && <button type="button" className="second" disabled={busy} onClick={topUp}>{busy === 'fund' ? 'Đang nạp…' : 'Nạp 5 ETH thử vào ví này'}</button>}
          </div>
          <figure className={open ? 'qr' : 'qr off'}>
            <QRCodeSVG value={uri} size={208} marginSize={2} title="Mã QR thanh toán" />
            <figcaption>Quét bằng ví ngoài. Quét mã chưa phải là đã trả tiền.</figcaption>
          </figure>
        </div>
        <OrderLines order={order} />
        <Updated at={at} error={error} seconds={10} />
      </div>
      <DemoTools order={order} onChange={() => { setError(''); refresh() }} onSent={sent} />
    </main>
  )
}

function StatusMessage({ order, required }) {
  const tx = order.transactions.find((t) => t.chain_status !== 'DROPPED')
  const n = tx ? Math.min(tx.confirmations, required) : 0
  const sent = sessionStorage.getItem(sentKey(order))
  const waiting = sent && !order.transactions.some((t) => t.tx_hash === sent)
  const text = {
    PENDING_PAYMENT: waiting ? 'Giao dịch đã gửi, Shop chưa đọc tới block chứa nó. Đừng gửi lần hai.' : 'Shop chưa thấy giao dịch nào cho đơn này.',
    RECEIVED: 'Shop vừa thấy giao dịch của bạn.',
    CONFIRMING: `Đã nhận đủ tiền. Đơn hoàn tất khi có ${required} block xác nhận, hiện có ${n}.`,
    OVERPAID: `Bạn trả dư. Phần đúng giá trị đơn đang được xác nhận (${n}/${required}), phần dư sẽ được hoàn.`,
    UNDERPAID: 'Số tiền nhận được còn thiếu. Shop hoàn lại toàn bộ, bạn đừng gửi bù.',
    EXPIRED: waiting ? 'Đơn đã hết hạn. Shop đang tìm giao dịch bạn vừa gửi.' : 'Quá 15 phút mà chưa có giao dịch nào vào block. Địa chỉ này vẫn được theo dõi nếu tiền của bạn đến muộn.',
    LATE_REVIEW: 'Tiền đến sau hạn. Hãy cho Shop biết bạn muốn mua tiếp, hủy hay đổi sản phẩm.',
    LATE_CONFIRMING: `Shop đã chấp nhận khoản trả muộn theo tỷ giá cũ. Đang chờ đủ xác nhận (${n}/${required}).`,
    LATE_REFUND: 'Đơn đã hủy. Shop hoàn lại toàn bộ số ETH đã nhận.',
    NEEDS_REVIEW: 'Shop cần kiểm tra đơn này bằng tay. Tiền chưa được tính vào doanh thu.',
    COMPLETED: 'Giao dịch đã đủ xác nhận. Shop bắt đầu gói hàng cho bạn.',
    REFUNDED: 'Shop đã hoàn tiền. Phí gas đã được trừ vào số hoàn.',
  }[order.status]
  const moved = order.transactions.find((t) => t.reorgs > 0 && t.chain_status === 'CONFIRMING')
  const dropped = order.transactions.find((t) => t.chain_status === 'DROPPED')
  return <>
    <p className="lead">{text}</p>
    {moved && <Note tone="warn">Mạng vừa đổi nhánh (reorg) nên giao dịch của bạn chuyển sang block {moved.block_number}. Shop đếm lại xác nhận từ đầu. Bạn không phải làm gì, hạn 15 phút không áp lại.</Note>}
    {dropped && <Note tone="bad">Một reorg đã loại giao dịch <Hash value={dropped.tx_hash} /> khỏi chuỗi. Số ETH đó không còn ở địa chỉ của Shop.</Note>}
  </>
}

function RefundCase({ order, kase, setOrder }) {
  const { config } = useStore()
  const [address, setAddress] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const { busy, error, run } = useAction()
  const proposed = kase.status === 'AWAITING_BUYER_CONFIRMATION'
  const manual = kase.status === 'AWAITING_REFUND_ADDRESS' || (kase.status === 'NEEDS_REVIEW' && kase.case_type === 'BALANCE_MISMATCH')
  const submit = (e) => {
    e.preventDefault()
    run('send', async () => setOrder(await api(`/orders/${order.order_id}/cases/${kase.case_id}/address`, { address: proposed ? undefined : address.trim(), confirmed })))
  }
  return (
    <section className="case">
      <header><h2>{CASE_TYPE[kase.case_type]}: {ethShort(kase.amount_wei)}</h2><Badge map={CASE_STATUS} code={kase.status} /></header>
      {kase.status === 'AWAITING_CONTACT' && (
        <div>
          <p>Liên hệ Telegram chính thức của Shop, nêu mã đơn #{order.order_id} và chọn một trong ba hướng: mua tiếp, không mua nữa, hoặc đổi sản phẩm.</p>
          {config.telegramUrl
            ? <a className="button" href={config.telegramUrl} target="_blank" rel="noreferrer">Mở Telegram của Shop</a>
            : <p className="hint">Bản demo chưa gắn kênh Telegram. Người bán ghi lựa chọn của bạn ở trang Khoản cần xử lý.</p>}
        </div>
      )}
      {kase.late_choice && <p>Lựa chọn của bạn: {LATE_CHOICE[kase.late_choice]}. {kase.decision_reason && `Ghi chú của Shop: ${kase.decision_reason}`}</p>}
      {(proposed || manual) && (
        <form onSubmit={submit}>
          {proposed
            ? <><p>Shop sẽ hoàn về đúng địa chỉ đã gửi tiền:</p><p><Copy value={kase.refund_address} /></p></>
            : <>
                {kase.refund_address_status === 'REJECTED' && <Note tone="warn">Shop chưa chấp nhận địa chỉ trước. Hãy kiểm tra và điền lại.</Note>}
                <label>Địa chỉ ví cá nhân nhận hoàn
                  <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="0x…" spellCheck="false" autoComplete="off" required />
                </label>
                <p className="hint">Không điền địa chỉ nạp của sàn. Shop không bao giờ hỏi seed phrase hay private key.</p>
              </>}
          <label className="check"><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />Đây là ví của tôi trên mạng Ethereum. Tôi hiểu phí gas được trừ vào số tiền hoàn.</label>
          <ErrorLine>{error}</ErrorLine>
          <button disabled={busy || !confirmed}>{busy ? 'Đang gửi…' : 'Xác nhận địa chỉ hoàn'}</button>
        </form>
      )}
      {kase.status === 'NEEDS_REVIEW' && kase.case_type !== 'BALANCE_MISMATCH' && <p>Khoản này chưa hoàn tự động được, ví dụ vì nhỏ hơn phí gas. Shop sẽ liên hệ với bạn.</p>}
      {kase.refund_address && !proposed && <p>Địa chỉ nhận hoàn: <Copy value={kase.refund_address} /></p>}
      {kase.status === 'REFUNDED' && (
        <dl>
          <Row label="Bạn nhận">{eth(kase.refund_received_wei)}</Row>
          <Row label="Phí gas đã trừ">{eth(kase.refund_gas_fee_wei)}</Row>
          <Row label="Giao dịch hoàn"><Hash value={kase.refund_tx_hash} /></Row>
        </dl>
      )}
    </section>
  )
}

export function OrderStatus() {
  const { id } = useParams()
  const { setCart } = useStore()
  const navigate = useNavigate()
  const { data: order, error, at, refresh, setData } = usePoll(`/orders/${id}`)
  if (!order) return <main className="page"><Loading error={error} retry={refresh} /></main>
  const live = order.transactions.filter((t) => t.chain_status !== 'DROPPED')
  const confirmations = live.length ? Math.min(...live.map((t) => t.confirmations)) : 0
  const again = () => {
    setCart(Object.fromEntries(order.items.map((i) => [i.product_id, i.quantity])))
    navigate('/xac-nhan')
  }
  return (
    <main className="page with-demo">
      <div>
        <div className="title"><h1>Đơn #{order.order_id}</h1><Badge map={ORDER_STATUS} code={order.status} /></div>
        <StatusMessage order={order} required={order.required} />
        {order.transactions.length > 0 && (
          <div className="cloth">
            <Weave done={confirmations} total={order.required} label="Số block xác nhận" />
            <p><strong>{Math.min(confirmations, order.required)}/{order.required}</strong> block xác nhận. Mỗi block mới dệt thêm một hàng.</p>
          </div>
        )}
        {order.status === 'PENDING_PAYMENT' && <p><Link className="button" to={`/don/${id}/thanh-toan`}>Tới trang thanh toán</Link></p>}
        {['EXPIRED', 'REFUNDED', 'LATE_REFUND'].includes(order.status) && <p><button type="button" onClick={again}>Đặt lại giỏ hàng này</button></p>}
        {order.cases.map((c) => <RefundCase key={c.case_id} order={order} kase={c} setOrder={setData} />)}
        <h2>Thông tin đơn</h2>
        <OrderLines order={order} />
        <dl>
          <Row label="Phải trả">{ethFull(order.amount_eth_wei)} ETH</Row>
          <Row label="Tỷ giá đã khóa">{usd(order.exchange_rate_usd_cents)} cho 1 ETH{order.rate_source === 'FALLBACK' && ' (tỷ giá dự phòng)'}</Row>
          <Row label="Hạn thanh toán">{clock(order.expires_at)}</Row>
          <Row label="Địa chỉ của đơn"><Copy value={order.address} /></Row>
        </dl>
        {order.transactions.map((t) => (
          <dl key={t.tx_id} className="tx">
            <Row label="Giao dịch"><Hash value={t.tx_hash} /></Row>
            <Row label="Số tiền">{eth(t.amount_wei)}</Row>
            <Row label="Block">{t.block_number}, hash <Hash value={t.block_hash} /></Row>
            <Row label="Giờ của block">{clock(t.block_timestamp)}</Row>
          </dl>
        ))}
        <Updated at={at} error={error ?? order.scan.last_error} seconds={10} />
      </div>
      <DemoTools order={order} onChange={refresh} onSent={(hash) => { sessionStorage.setItem(sentKey(order), hash); refresh() }} />
    </main>
  )
}

export function Orders() {
  const { data, error, at, refresh } = usePoll('/orders')
  if (!data) return <main className="page"><Loading error={error} retry={refresh} /></main>
  return (
    <main className="page">
      <h1>Đơn của tôi</h1>
      {!data.length ? <><p>Bạn chưa có đơn nào.</p><Link className="button" to="/">Xem hàng</Link></> : (
        <div className="scroll"><table>
          <thead><tr><th>Đơn</th><th>Lúc đặt</th><th>Tổng</th><th>Trạng thái đơn</th><th>Khoản hoàn</th><th><span className="sr">Bước tiếp theo</span></th></tr></thead>
          <tbody>{data.map((o) => {
            const act = o.cases.some((c) => ['AWAITING_CONTACT', 'AWAITING_REFUND_ADDRESS', 'AWAITING_BUYER_CONFIRMATION'].includes(c.status))
            const pay = o.status === 'PENDING_PAYMENT'
            return (
              <tr key={o.order_id}>
                <td>#{o.order_id}</td><td>{clock(o.created_at)}</td><td>{usd(o.total_usd_cents)}<small>{ethShort(o.amount_eth_wei)}</small></td>
                <td><Badge map={ORDER_STATUS} code={o.status} /></td>
                <td>{o.cases.map((c) => <Badge key={c.case_id} map={CASE_STATUS} code={c.status} />)}</td>
                <td><Link to={`/don/${o.order_id}${pay ? '/thanh-toan' : ''}`}>{pay ? 'Thanh toán' : act ? 'Cần bạn xử lý' : 'Xem đơn'}</Link></td>
              </tr>
            )
          })}</tbody>
        </table></div>
      )}
      <Updated at={at} error={error} seconds={10} />
    </main>
  )
}

export function Inbox() {
  const { data, error, refresh } = usePoll('/emails')
  if (!data) return <main className="page narrow"><Loading error={error} retry={refresh} /></main>
  return (
    <main className="page narrow">
      <h1>Hộp thư</h1>
      <p className="hint">Bản demo không gửi email thật. Thư Shop gửi cho bạn hiện ở đây.</p>
      {!data.length && <p>Chưa có thư. Shop chỉ viết khi đơn bị trả thiếu, trả dư hoặc trả muộn.</p>}
      {data.map((m) => (
        <article key={m.notification_id} className="mail">
          <h2>{m.subject}</h2>
          <p className="hint">{clock(m.created_at)}</p>
          {m.body.map((line, i) => <p key={i}>{line}</p>)}
          <Link to={`/don/${m.order_id}`}>Mở đơn #{m.order_id}</Link>
        </article>
      ))}
    </main>
  )
}
