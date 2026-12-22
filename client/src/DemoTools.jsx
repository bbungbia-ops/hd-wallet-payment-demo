import { useEffect, useState } from 'react'
import { api, useAction } from './api.js'
import { block, eth6, short } from './format.js'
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
    setMessage(`Sent ${eth6(wei)} ETH, tx ${short(hash)}. The watcher scans every ${config.watcherSec} s.`)
    onSent?.(hash)
  })
  const reorg = (mode) => run(mode, async () => {
    const r = await api(`/demo/orders/${order.order_id}/reorg`, { mode })
    setMessage(`Replaced the last ${r.orphanedBlocks} blocks with a new branch; the chain is now at block ${block(r.newHead)}. The watcher will notice on its next scan.`)
  })
  const expire = () => run('expire', async () => {
    await api(`/demo/orders/${order.order_id}/expire`, {})
    setMessage('Skipped past the 15-minute deadline. A payment sent now is a late payment.')
    onChange()
  })
  const Do = ({ name, onClick, children, disabled }) => (
    <button type="button" className="ghost small" disabled={!!busy || disabled} onClick={onClick}>{busy === name ? 'Working…' : children}</button>
  )
  return (
    <aside className="demo" aria-labelledby="demo-title">
      <div>
        <h2 id="demo-title">Demo tools</h2>
        <p>For the presenter: play the buyer’s wallet and the Ethereum network. {chain && <>Chain is at block <b key={chain.height} className="tick">{block(chain.height)}</b>.</>}</p>
      </div>
      <div>
        <h3>{exchange ? 'Withdraw from a mock exchange' : `Pay from test wallet ${short(demoWallet(config.chainId).address)}`}</h3>
        <div className="actions">
          <Do name="exact" onClick={() => pay('exact', due)}>Pay exact amount</Do>
          <Do name="less" onClick={() => pay('less', (due * 6n) / 10n)}>Pay 40% less</Do>
          <Do name="more" onClick={() => pay('more', (due * 5n) / 4n)}>Pay 25% more</Do>
        </div>
        {exchange && <label className="check"><input type="checkbox" checked={contract} onChange={(e) => setContract(e.target.checked)} />Exchange sends through a contract (internal transaction)</label>}
      </div>
      <div>
        <h3>Time and network</h3>
        <div className="actions">
          <Do name="expire" disabled={order.status !== 'PENDING_PAYMENT'} onClick={expire}>Skip past the deadline</Do>
          <Do name="reinclude" disabled={!confirming} onClick={() => reorg('reinclude')}>Reorg: tx moves to a new block</Do>
          <Do name="drop" disabled={!confirming} onClick={() => reorg('drop')}>Reorg: tx is lost</Do>
        </div>
      </div>
      <p className="demo-message" role="status">{message}</p>
      <ErrorLine>{error}</ErrorLine>
    </aside>
  )
}
