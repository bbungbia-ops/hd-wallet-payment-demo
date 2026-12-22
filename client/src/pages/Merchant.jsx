import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, useAction, usePoll } from '../api.js'
import { CASE_STATUS, CASE_TYPE, LATE_CHOICE, ORDER_STATUS, SOURCE, TX_STATUS, clock, eth, ethShort, usd } from '../format.js'
import { useStore } from '../store.jsx'
import { Badge, Copy, ErrorLine, Hash, Loading, Note, Row, Updated } from '../ui.jsx'

const BOXES = [
  ['R', 'Doanh thu đã xác nhận', 'Đơn hoàn tất, chỉ tính giá trị đơn'],
  ['C', 'Đang xác nhận', 'Chưa đủ block, chưa phải doanh thu'],
  ['P', 'Chờ hoàn', 'Khoản đang ở các bước hoàn tiền'],
  ['U', 'Chưa đối soát', 'Trả muộn chưa có lựa chọn, khoản cần xem tay'],
  ['B', 'Số dư trên chuỗi', 'Tổng số dư mọi địa chỉ đơn'],
]

export function Dashboard() {
  const { data, error, at, refresh } = usePoll('/merchant/dashboard')
  if (!data) return <main className="page"><Loading error={error} retry={refresh} /></main>
  const { totals, counts, addresses, scan } = data
  const mismatch = addresses.filter((a) => a.integrity_status === 'MISMATCH')
  return (
    <main className="page">
      <h1>Tổng quan</h1>
      <dl className="boxes">
        {BOXES.map(([key, name, help]) => (
          <div key={key} className={`box ${key}`}>
            <dt>{name}</dt>
            <dd>{ethShort(totals[key])}{key === 'R' && <small>{usd(data.revenueCents)}</small>}</dd>
            <p>{help}</p>
          </div>
        ))}
      </dl>
      <Note tone={data.balanced ? 'good' : 'warn'}>
        {data.balanced
          ? <>Sổ sách khớp chuỗi: số dư = doanh thu + đang xác nhận + chờ hoàn + chưa đối soát{totals.residual !== '0' && <> + {eth(totals.residual)} dư sau hoàn</>}.</>
          : <>Số dư trên chuỗi lệch sổ sách {eth(data.differenceWei)}. Thường do một giao dịch hoàn đã gửi mà chưa ghi nhận.</>}
      </Note>
      {mismatch.length > 0 && <Note tone="bad">Có {mismatch.length} địa chỉ trong CSDL khác địa chỉ tính lại từ xpub. Các đơn này không được tính vào doanh thu.</Note>}
      {scan.last_error && <Note tone="bad">Lần quét gần nhất bị lỗi, số liệu có thể cũ: {scan.last_error}</Note>}

      <h2>Đơn theo trạng thái</h2>
      {Object.keys(counts).length
        ? <ul className="counts">{Object.keys(ORDER_STATUS).filter((s) => counts[s]).map((s) => <li key={s}><Badge map={ORDER_STATUS} code={s} /> <strong>{counts[s]}</strong></li>)}</ul>
        : <p>Chưa có đơn nào. Đặt thử một đơn ở <Link to="/">cửa hàng</Link>.</p>}

      {addresses.length > 0 && <>
        <h2>Nhánh địa chỉ đã cấp</h2>
        <p className="hint">Mỗi địa chỉ được tính lại từ xpub theo index rồi so với CSDL. Index đã cấp không bao giờ dùng lại.</p>
        <div className="scroll"><table>
          <thead><tr><th>Đường dẫn</th><th>Đơn</th><th>Địa chỉ</th><th>Số dư</th><th>Khớp xpub</th><th>Trạng thái đơn</th></tr></thead>
          <tbody>{addresses.map((a) => (
            <tr key={a.address_id}>
              <td><code>{a.path}</code></td><td>#{a.order_id}</td><td><Hash value={a.address} /></td>
              <td>{ethShort(a.last_balance_wei ?? '0')}</td><td>{a.integrity_status === 'OK' ? 'Khớp' : 'Lệch'}</td>
              <td><Badge map={ORDER_STATUS} code={a.status} /></td>
            </tr>
          ))}</tbody>
        </table></div>
      </>}
      <p className="updated">Watcher đã đọc tới block {scan.last_scanned_block}.</p>
      <Updated at={at} error={error} seconds={10} />
    </main>
  )
}

export function Transactions() {
  const { config } = useStore()
  const { data, error, at, refresh } = usePoll('/merchant/transactions')
  if (!data) return <main className="page"><Loading error={error} retry={refresh} /></main>
  return (
    <main className="page">
      <h1>Giao dịch nhận tiền</h1>
      {!data.length ? <p>Chưa có giao dịch nào vào các địa chỉ đơn.</p> : (
        <div className="scroll"><table>
          <thead><tr><th>Đơn</th><th>Giao dịch</th><th>Từ</th><th>Số tiền</th><th>Block</th><th>Giờ block</th><th>Hạn</th><th>Xác nhận</th></tr></thead>
          <tbody>{data.map((t) => (
            <tr key={t.tx_id}>
              <td>#{t.order_id}</td><td><Hash value={t.tx_hash} /></td><td><Hash value={t.from_address} /></td>
              <td>{ethShort(t.amount_wei)}</td><td>{t.block_number}</td><td>{clock(t.block_timestamp)}</td>
              <td>{t.block_timestamp <= t.expires_at ? 'Trong hạn' : 'Sau hạn'}</td>
              <td><Badge map={TX_STATUS} code={t.chain_status} />{t.chain_status !== 'DROPPED' && <small>{Math.min(t.confirmations, config.required)}/{config.required}</small>}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <Updated at={at} error={error} seconds={10} />
    </main>
  )
}

export function Cases() {
  const { data, error, at, refresh } = usePoll('/merchant/cases')
  if (!data) return <main className="page"><Loading error={error} retry={refresh} /></main>
  return (
    <main className="page">
      <h1>Khoản cần xử lý</h1>
      {!data.length ? <p>Không có khoản nào. Tiền trả thiếu, trả dư, trả muộn hoặc lệch số dư sẽ hiện ở đây.</p> : (
        <div className="scroll"><table>
          <thead><tr><th>Đơn</th><th>Loại</th><th>Số tiền</th><th>Khách</th><th>Trạng thái đơn</th><th>Trạng thái khoản</th><th>Tiền gốc</th><th><span className="sr">Mở</span></th></tr></thead>
          <tbody>{data.map((c) => (
            <tr key={c.case_id}>
              <td>#{c.order_id}</td><td>{CASE_TYPE[c.case_type]}</td><td>{ethShort(c.amount_wei)}</td><td>{c.email}</td>
              <td><Badge map={ORDER_STATUS} code={c.order_status} /></td><td><Badge map={CASE_STATUS} code={c.status} /></td>
              <td>{c.unlocked ? 'Đủ xác nhận' : 'Đang khóa'}</td><td><Link to={`/merchant/khoan/${c.case_id}`}>Mở khoản</Link></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <Updated at={at} error={error} seconds={10} />
    </main>
  )
}

function LateChoice({ act, busy }) {
  const [choice, setChoice] = useState('')
  const [accept, setAccept] = useState(true)
  const [reason, setReason] = useState('')
  const send = (e) => { e.preventDefault(); act('late-choice', { choice, accept: choice === 'KEEP_ORDER' ? accept : undefined, reason }) }
  return (
    <form onSubmit={send}>
      <p>Ghi lại điều khách đã báo qua Telegram. Nếu chấp nhận, đơn giữ nguyên số ETH và tỷ giá đã khóa.</p>
      <fieldset className="choices">
        <legend>Khách chọn</legend>
        {Object.entries(LATE_CHOICE).map(([code, label]) => (
          <label key={code}><input type="radio" name="choice" required checked={choice === code} onChange={() => setChoice(code)} /><span>{label}</span></label>
        ))}
      </fieldset>
      {choice === 'KEEP_ORDER' && (
        <fieldset className="choices">
          <legend>Shop quyết định</legend>
          <label><input type="radio" name="accept" checked={accept} onChange={() => setAccept(true)} /><span>Còn hàng, chấp nhận</span></label>
          <label><input type="radio" name="accept" checked={!accept} onChange={() => setAccept(false)} /><span>Hết hàng hoặc từ chối, hoàn toàn bộ</span></label>
        </fieldset>
      )}
      <label>Lý do<input value={reason} onChange={(e) => setReason(e.target.value)} required maxLength={300} placeholder="Ví dụ: còn 2 bình trong kho" /></label>
      <button disabled={busy}>Lưu lựa chọn</button>
    </form>
  )
}

export function CaseDetail() {
  const { id } = useParams()
  const { data, error, at, refresh, setData } = usePoll(`/merchant/cases/${id}`)
  const [hash, setHash] = useState('')
  const { busy, error: actError, run } = useAction()
  if (!data) return <main className="page"><Loading error={error} retry={refresh} /></main>
  const { case: kase, order, emails, fundsSafe, estimatedFeeWei } = data
  const act = (name, body = {}) => run(name, async () => setData(await api(`/merchant/cases/${id}/${name}`, body)))
  const sign = () => run('sign', async () => setHash((await api('/demo/signer/refund', { caseId: kase.case_id })).txHash))
  const nets = BigInt(kase.amount_wei) - BigInt(estimatedFeeWei)
  const waitingBuyer = ['AWAITING_CONTACT', 'AWAITING_REFUND_ADDRESS', 'AWAITING_BUYER_CONFIRMATION'].includes(kase.status)
  return (
    <main className="page narrow">
      <p><Link to="/merchant/khoan">Tất cả các khoản</Link></p>
      <div className="title"><h1>{CASE_TYPE[kase.case_type]}, đơn #{order.order_id}</h1><Badge map={CASE_STATUS} code={kase.status} /></div>
      <dl>
        <Row label="Số tiền của khoản">{eth(kase.amount_wei)}</Row>
        <Row label="Đơn cần">{eth(order.amount_eth_wei)} ({usd(order.total_usd_cents)})</Row>
        <Row label="Trạng thái đơn"><Badge map={ORDER_STATUS} code={order.status} /></Row>
        <Row label="Khách">{order.email}</Row>
        <Row label="Nguồn ví khai báo">{SOURCE[order.payment_source_type][0]}</Row>
        <Row label="Địa chỉ của đơn"><Hash value={order.address} /></Row>
        {order.transactions.map((t) => <Row key={t.tx_id} label="Giao dịch gốc"><Hash value={t.tx_hash} /> {ethShort(t.amount_wei)}, <Badge map={TX_STATUS} code={t.chain_status} /> {t.chain_status !== 'DROPPED' && `${Math.min(t.confirmations, order.required)}/${order.required}`}</Row>)}
        <Row label="Email đã gửi">{emails.length ? emails.map((e) => clock(e.sent_at)).join('; ') : 'Chưa có'}</Row>
        {kase.late_choice && <Row label="Khách chọn">{LATE_CHOICE[kase.late_choice]}. Lý do: {kase.decision_reason}</Row>}
        {kase.refund_address && <Row label="Địa chỉ hoàn"><Copy value={kase.refund_address} /></Row>}
      </dl>
      <section className="case">
        <h2>Bước tiếp theo</h2>
        {kase.status === 'AWAITING_CONTACT' && <LateChoice act={act} busy={busy} />}
        {['AWAITING_REFUND_ADDRESS', 'AWAITING_BUYER_CONFIRMATION'].includes(kase.status) && <p>Chờ khách {kase.status === 'AWAITING_REFUND_ADDRESS' ? 'điền' : 'xác nhận'} địa chỉ hoàn trên tài khoản Shop. Không nhận địa chỉ gửi qua email hay Telegram.</p>}
        {waitingBuyer && <button type="button" className="second" disabled={busy} onClick={() => act('remind')}>Gửi email nhắc khách</button>}
        {kase.status === 'AWAITING_MERCHANT_VERIFICATION' && <>
          <p>Kiểm tra mã đơn, giao dịch gốc và địa chỉ hoàn khách đã xác nhận.</p>
          {!fundsSafe && <Note tone="warn">Tiền gốc chưa đủ {order.required} xác nhận nên chưa được hoàn.</Note>}
          <div className="actions">
            <button type="button" disabled={busy || !fundsSafe} onClick={() => act('verify', { approve: true })}>Xác minh địa chỉ</button>
            <button type="button" className="second" disabled={busy} onClick={() => act('verify', { approve: false })}>Yêu cầu khách điền lại</button>
          </div>
        </>}
        {kase.status === 'REFUND_IN_PROGRESS' && <>
          <p>Ký giao dịch hoàn bằng ví riêng của bạn, từ địa chỉ của đơn. Khách nhận khoảng {ethShort(nets > 0n ? nets : 0n)} sau khi trừ phí gas.</p>
          <div className="signer">
            <p><strong>Ví ký giả lập.</strong> Đóng vai ví cứng của người bán. Phần Shop chỉ giữ xpub nên không ký được.</p>
            <button type="button" className="second" disabled={busy} onClick={sign}>{busy === 'sign' ? 'Đang ký…' : 'Ký và gửi giao dịch hoàn'}</button>
          </div>
          <form onSubmit={(e) => { e.preventDefault(); act('refund', { txHash: hash.trim() }) }}>
            <label>Mã giao dịch hoàn<input value={hash} onChange={(e) => setHash(e.target.value)} placeholder="0x…" spellCheck="false" autoComplete="off" required /></label>
            <p className="hint">Shop đọc giao dịch này trên chuỗi, so người gửi, người nhận và số tiền rồi mới ghi nhận.</p>
            <button disabled={busy}>{busy === 'refund' ? 'Đang kiểm tra…' : 'Ghi nhận đã hoàn'}</button>
          </form>
        </>}
        {kase.status === 'REFUNDED' && <dl>
          <Row label="Giao dịch hoàn"><Hash value={kase.refund_tx_hash} /></Row>
          <Row label="Khách nhận">{eth(kase.refund_received_wei)}</Row>
          <Row label="Phí gas">{eth(kase.refund_gas_fee_wei)}</Row>
          <Row label="Lúc ghi nhận">{clock(kase.refunded_at)}</Row>
        </dl>}
        {kase.status === 'LATE_ACCEPTED' && <p>Đơn được chấp nhận theo tỷ giá cũ và đi tiếp bước chờ xác nhận.</p>}
        {kase.status === 'NEEDS_REVIEW' && <p>{kase.case_type === 'BALANCE_MISMATCH'
          ? 'Số dư địa chỉ tăng mà không có giao dịch gửi thẳng tới nó, thường do sàn chuyển qua hợp đồng. Chờ khách điền địa chỉ hoàn trên trang đơn.'
          : BigInt(kase.amount_wei) === 0n ? 'Reorg đã làm mất số tiền này nên không còn gì để hoàn.' : 'Khoản này không lớn hơn phí gas hoặc vừa bị ảnh hưởng bởi reorg. Xử lý tay với khách.'}</p>}
        <ErrorLine>{actError}</ErrorLine>
      </section>
      <Updated at={at} error={error} seconds={10} />
    </main>
  )
}
