import { useEffect, useState } from 'react'
import { api, useAction } from './api.js'
import { ethShort, short } from './format.js'
import { useStore } from './store.jsx'
import { ErrorLine } from './ui.jsx'
import { demoWallet, payFromDemoWallet } from './wallet.js'

// Bảng dành cho người thuyết trình: đóng vai ví khách và mạng lưới. Không thuộc sản phẩm thật.
export function DemoTools({ order, onChange, onSent }) {
  const { config } = useStore()
  const [chain, setChain] = useState(null)
  const [contract, setContract] = useState(false)
  const [message, setMessage] = useState('')
  const { busy, error, run } = useAction()
  const exchange = order.payment_source_type !== 'METAMASK_SELF_CUSTODY'
  const due = BigInt(order.amount_eth_wei)
  const confirming = order.transactions.some((t) => t.chain_status === 'CONFIRMING')

  useEffect(() => {
    const read = () => api('/demo/chain').then(setChain, () => {})
    read()
    const timer = setInterval(read, 3000)
    return () => clearInterval(timer)
  }, [])

  const pay = (name, wei) => run(name, async () => {
    setMessage('')
    const hash = exchange
      ? (await api('/demo/exchange-withdraw', { to: order.address, amountWei: wei.toString(), viaContract: contract })).txHash
      : await payFromDemoWallet(order.address, wei, config.chainId)
    setMessage(`Đã gửi ${ethShort(wei)}, mã ${short(hash)}. Watcher quét mỗi ${config.watcherSec} giây.`)
    onSent?.(hash)
  })
  const reorg = (mode) => run(mode, async () => {
    const r = await api(`/demo/orders/${order.order_id}/reorg`, { mode })
    setMessage(`Đã thay ${r.orphanedBlocks} block cuối bằng nhánh mới, chuỗi giờ ở block ${r.newHead}. Watcher sẽ phát hiện ở lần quét tới.`)
  })
  const expire = () => run('expire', async () => {
    await api(`/demo/orders/${order.order_id}/expire`, {})
    setMessage('Đã tua quá hạn 15 phút. Giờ trả tiền sẽ thành thanh toán muộn.')
    onChange()
  })
  const Do = ({ name, onClick, children, disabled }) => (
    <button type="button" className="second" disabled={!!busy || disabled} onClick={onClick}>{busy === name ? 'Đang chạy…' : children}</button>
  )
  return (
    <aside className="demo" aria-labelledby="demo-title">
      <h2 id="demo-title">Công cụ demo</h2>
      <p>Đóng vai ví của khách và mạng Ethereum để trình diễn từng tình huống. {chain && <>Chuỗi đang ở block <b>{chain.height}</b>.</>}</p>
      <h3>{exchange ? 'Rút từ ví sàn giả lập' : `Trả từ ví thử ${short(demoWallet(config.chainId).address)}`}</h3>
      <div className="demo-buttons">
        <Do name="exact" onClick={() => pay('exact', due)}>Trả đúng số tiền</Do>
        <Do name="less" onClick={() => pay('less', (due * 6n) / 10n)}>Trả thiếu 40%</Do>
        <Do name="more" onClick={() => pay('more', (due * 5n) / 4n)}>Trả dư 25%</Do>
      </div>
      {exchange && <label className="check"><input type="checkbox" checked={contract} onChange={(e) => setContract(e.target.checked)} />Sàn gửi qua hợp đồng (giao dịch nội bộ)</label>}
      <h3>Thời gian và mạng</h3>
      <div className="demo-buttons">
        <Do name="expire" disabled={order.status !== 'PENDING_PAYMENT'} onClick={expire}>Tua quá hạn 15 phút</Do>
        <Do name="reinclude" disabled={!confirming} onClick={() => reorg('reinclude')}>Reorg, giao dịch sang block khác</Do>
        <Do name="drop" disabled={!confirming} onClick={() => reorg('drop')}>Reorg, mất giao dịch</Do>
      </div>
      <p className="demo-message" role="status">{message}</p>
      <ErrorLine>{error}</ErrorLine>
    </aside>
  )
}
