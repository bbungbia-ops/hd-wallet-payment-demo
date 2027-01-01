import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { JsonRpcProvider, Wallet, parseEther } from 'ethers'
import { topUpEth } from '../client/src/wallet.js'
import { start } from '../server/start.js'

// Chạy hệ thống thật (chuỗi Hardhat, API, watcher) với block và chu kỳ quét nhanh hơn.
let app, base, wallet, provider
const buyer = client()
const merchant = client()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function client() {
  let cookie = ''
  return async (path, body) => {
    const res = await fetch(base + '/api' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const set = res.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]
    return { status: res.status, body: await res.json() }
  }
}
async function until(fn, label, ms = 15_000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    const value = await fn()
    if (value) return value
    await sleep(60)
  }
  assert.fail('Quá thời gian chờ: ' + label)
}
const shipping = { name: 'Nguyễn An', phone: '0912 345 678', address: '12 Hàng Gai, Hoàn Kiếm, Hà Nội' }
const newOrder = async (sourceType = 'METAMASK_SELF_CUSTODY', items = [{ productId: 1, quantity: 1 }, { productId: 9, quantity: 1 }]) => {
  const { status, body } = await buyer('/orders', { items, sourceType, shipping })
  assert.equal(status, 201, JSON.stringify(body))
  return (await buyer('/orders/' + body.orderId)).body
}
const reach = (order, status) =>
  until(async () => {
    const o = (await buyer('/orders/' + order.order_id)).body
    return o.status === status && o
  }, `đơn ${order.order_id} thành ${status}`)
const pay = async (order, wei) => (await wallet.sendTransaction({ to: order.address, value: wei ?? BigInt(order.amount_eth_wei) })).hash
const caseOf = async (order) => (await buyer('/orders/' + order.order_id)).body.cases.at(-1)
const assertBalanced = async () => {
  await app.watcher.run()
  await app.watcher.run()
  const { body } = await merchant('/merchant/dashboard')
  assert.equal(body.balanced, true, JSON.stringify(body.totals))
  return body
}

async function refund(order, address) {
  const kase = await caseOf(order)
  const r1 = await buyer(`/orders/${order.order_id}/cases/${kase.case_id}/address`, { address, confirmed: true })
  assert.equal(r1.status, 200, JSON.stringify(r1.body))
  await until(async () => (await merchant('/merchant/cases/' + kase.case_id)).body.fundsSafe, 'đủ xác nhận')
  const r2 = await merchant(`/merchant/cases/${kase.case_id}/verify`, { approve: true })
  assert.equal(r2.status, 200, JSON.stringify(r2.body))
  assert.equal(r2.body.case.status, 'REFUND_IN_PROGRESS')
  const sent = await merchant('/merchant/signer/refund', { caseId: kase.case_id })
  assert.equal(sent.status, 200, JSON.stringify(sent.body))
  const done = await until(async () => {
    const r = await merchant(`/merchant/cases/${kase.case_id}/refund`, { txHash: sent.body.txHash })
    return r.status === 200 && r.body.case
  }, 'ghi nhận hoàn')
  assert.equal(done.status, 'REFUNDED')
  assert.equal(BigInt(done.refund_received_wei) + BigInt(done.refund_gas_fee_wei), BigInt(done.amount_wei))
  assert.equal((await provider.getTransaction(done.refund_tx_hash)).to, done.refund_address)
  return done
}

before(async () => {
  app = await start({ port: 0, blockTimeMs: 60, watcherIntervalMs: 200, dbPath: ':memory:', mailUrl: '',
    buyerEmail: 'khach@example.com', buyerPassword: 'matkhau-khach', merchantEmail: 'shop@example.com', merchantPassword: 'matkhau-shop' })
  base = `http://127.0.0.1:${app.server.address().port}`
  provider = new JsonRpcProvider(base + '/rpc', 31337, { staticNetwork: true, cacheTimeout: -1, pollingInterval: 50 })
  wallet = Wallet.createRandom().connect(provider)
  assert.equal((await buyer('/login', { email: 'khach@example.com', password: 'matkhau-khach' })).status, 200)
  assert.equal((await merchant('/merchant/login', { email: 'shop@example.com', password: 'matkhau-shop' })).status, 200)
  await buyer('/network/faucet', { address: wallet.address, eth: 15 })
  await until(async () => (await provider.getBalance(wallet.address)) === parseEther('15'), 'nhận ETH thử')
})
after(async () => {
  provider.destroy()
  await app.stop()
})

test('trả đủ: CONFIRMING rồi COMPLETED khi đủ 40 xác nhận', async () => {
  const order = await newOrder()
  assert.equal(order.path, "m/44'/60'/0'/0/0")
  assert.equal(BigInt(order.amount_eth_wei), (12900n * 10n ** 18n + BigInt(order.exchange_rate_usd_cents) - 1n) / BigInt(order.exchange_rate_usd_cents))
  await pay(order)
  const confirming = await reach(order, 'CONFIRMING')
  assert.ok(confirming.transactions[0].confirmations < 40)
  const done = await reach(order, 'COMPLETED')
  assert.ok(done.transactions[0].confirmations >= 40)
  const { totals } = await assertBalanced()
  assert.equal(totals.R, order.amount_eth_wei)
})

test('mua số lượng lớn: nhận 999 cái, một lần nạp đủ trả cả đơn', async () => {
  const create = (quantity) => app.orders.createOrder(1, [{ productId: 1, quantity }], 'METAMASK_SELF_CUSTODY', shipping)
  for (const bad of [0, 1000, 1.5, '100']) await assert.rejects(create(bad), /between 1 and 999/, `số lượng ${bad}`)
  const order = (await buyer('/orders/' + (await create(999)))).body
  assert.equal(order.items[0].quantity, 999)
  const fresh = Wallet.createRandom()
  for (const eth of [0, -1, 2.5, '7', 10_001]) assert.equal((await buyer('/network/faucet', { address: fresh.address, eth })).status, 400, `nạp ${eth}`)
  const eth = topUpEth(order.amount_eth_wei)
  await buyer('/network/faucet', { address: fresh.address, eth })
  await until(async () => (await provider.getBalance(fresh.address)) === parseEther(String(eth)), 'nạp một lần')
  assert.ok(parseEther(String(eth)) > BigInt(order.amount_eth_wei))
  assert.equal(topUpEth(parseEther('0.055')), 5)
})

test('trả thiếu: không cho bù, tiền đến sau cộng vào khoản hoàn, hoàn toàn bộ', async () => {
  const order = await newOrder()
  await pay(order, parseEther('0.01'))
  await reach(order, 'UNDERPAID')
  await pay(order, parseEther('0.02'))
  await until(async () => (await caseOf(order)).amount_wei === parseEther('0.03').toString(), 'cộng dồn khoản hoàn')
  assert.equal((await caseOf(order)).refund_address, wallet.address)
  const early = (await caseOf(order)).case_id
  await buyer(`/orders/${order.order_id}/cases/${early}/address`, { confirmed: true })
  assert.equal((await merchant(`/merchant/cases/${early}/verify`, { approve: true })).status, 409, 'chưa đủ 40 xác nhận thì bị khóa')
  await until(async () => (await merchant('/merchant/cases/' + early)).body.fundsSafe, 'đủ xác nhận')
  assert.equal((await merchant(`/merchant/cases/${early}/verify`, { approve: false })).body.case.status, 'AWAITING_REFUND_ADDRESS')
  await refund(order, wallet.address)
  await reach(order, 'REFUNDED')
  await assertBalanced()
})

test('trả thừa: đơn vẫn hoàn tất, chỉ phần dư được hoàn', async () => {
  const order = await newOrder()
  await pay(order, BigInt(order.amount_eth_wei) + parseEther('0.05'))
  await reach(order, 'OVERPAID')
  assert.equal((await caseOf(order)).amount_wei, parseEther('0.05').toString())
  await reach(order, 'COMPLETED')
  await refund(order)
  assert.equal((await buyer('/orders/' + order.order_id)).body.status, 'COMPLETED')
  await assertBalanced()
})

test('phần dư nhỏ hơn phí gas: không gửi hoàn, chuyển đối soát', async () => {
  const order = await newOrder()
  await pay(order, BigInt(order.amount_eth_wei) + 1n)
  await reach(order, 'COMPLETED')
  const { case_id } = await caseOf(order)
  await buyer(`/orders/${order.order_id}/cases/${case_id}/address`, { confirmed: true })
  const r = await merchant(`/merchant/cases/${case_id}/verify`, { approve: true })
  assert.equal(r.body.case.status, 'NEEDS_REVIEW')
  await assertBalanced()
})

test('trả muộn, mua tiếp và được chấp nhận: tính vào doanh thu sau 40 xác nhận', async () => {
  const order = await newOrder()
  await merchant(`/merchant/simulator/orders/${order.order_id}/expire`, {})
  await reach(order, 'EXPIRED')
  await pay(order)
  await reach(order, 'LATE_REVIEW')
  const { case_id } = await caseOf(order)
  const r = await merchant(`/merchant/cases/${case_id}/late-choice`, { choice: 'KEEP_ORDER', accept: true, reason: 'Còn hàng' })
  assert.equal(r.body.case.status, 'LATE_ACCEPTED')
  await reach(order, 'COMPLETED')
  await assertBalanced()
})

test('trả muộn, đổi sản phẩm từ ví sàn: khách phải điền địa chỉ, hoàn toàn bộ', async () => {
  const order = await newOrder('EXCHANGE')
  await merchant(`/merchant/simulator/orders/${order.order_id}/expire`, {})
  await merchant('/merchant/simulator/exchange-withdraw', { to: order.address, amountWei: order.amount_eth_wei })
  await reach(order, 'LATE_REVIEW')
  const { case_id } = await caseOf(order)
  const r = await merchant(`/merchant/cases/${case_id}/late-choice`, { choice: 'CHANGE_PRODUCT', reason: 'Khách đổi sang khăn lụa' })
  assert.equal(r.body.case.status, 'AWAITING_REFUND_ADDRESS')
  assert.equal(r.body.case.refund_address, null)
  const bad = wallet.address.replace(/[a-f]/, (c) => c.toUpperCase())
  for (const address of ['0x123', bad, order.address]) {
    assert.equal((await buyer(`/orders/${order.order_id}/cases/${case_id}/address`, { address, confirmed: true })).status, 400, address)
  }
  await refund(order, wallet.address)
  await reach(order, 'REFUNDED')
  await assertBalanced()
})

test('tiền đến qua contract: phát hiện nhờ so số dư', async () => {
  const order = await newOrder('EXCHANGE')
  await merchant('/merchant/simulator/exchange-withdraw', { to: order.address, amountWei: order.amount_eth_wei, viaContract: true })
  await reach(order, 'NEEDS_REVIEW')
  const kase = await caseOf(order)
  assert.equal(kase.case_type, 'BALANCE_MISMATCH')
  assert.equal(kase.amount_wei, order.amount_eth_wei)
  await refund(order, wallet.address)
  await reach(order, 'REFUNDED')
  await assertBalanced()
})

test('reorg: giao dịch sang block khác thì đếm lại, không áp lại hạn 15 phút', async () => {
  const order = await newOrder()
  await pay(order)
  const first = (await reach(order, 'CONFIRMING')).transactions[0]
  // Đơn đã quá hạn vào lúc reorg xảy ra.
  app.db.run('UPDATE orders SET created_at = created_at - 890, expires_at = expires_at - 890 WHERE order_id = ?', order.order_id)
  const drift = async () => (await provider.getBlock('latest')).timestamp - Date.now() / 1000
  const before = await drift()
  const r = await merchant(`/merchant/simulator/orders/${order.order_id}/reorg`, { mode: 'reinclude' })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  // Test đào 16 block mỗi giây thật nên giờ chuỗi vốn đã chạy trước; reorg không được cộng thêm vào đó.
  assert.ok((await drift()) - before < 15, 'reorg không được đẩy đồng hồ chuỗi về tương lai')
  const moved = await until(async () => {
    const o = (await buyer('/orders/' + order.order_id)).body
    return o.transactions[0].reorgs > 0 && o
  }, 'watcher phát hiện reorg')
  assert.notEqual(moved.transactions[0].block_hash, first.block_hash)
  assert.ok(moved.transactions[0].block_number > first.block_number)
  await reach(order, 'COMPLETED')
  await assertBalanced()
})

test('reorg của đơn này không làm mất tiền của đơn khác, kể cả ví vừa được cấp ETH', async () => {
  const first = await newOrder()
  const other = await newOrder()
  const fresh = Wallet.createRandom().connect(provider)
  await pay(first)
  await reach(first, 'CONFIRMING')
  await buyer('/network/faucet', { address: fresh.address })
  await until(async () => (await provider.getBalance(fresh.address)) > 0n, 'cấp ETH')
  await fresh.sendTransaction({ to: other.address, value: BigInt(other.amount_eth_wei) })
  await reach(other, 'CONFIRMING')
  const r = await merchant(`/merchant/simulator/orders/${first.order_id}/reorg`, { mode: 'reinclude' })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  await reach(first, 'COMPLETED')
  await reach(other, 'COMPLETED')
  await assertBalanced()
})

test('reorg làm mất giao dịch: đơn chuyển đối soát, trả lại được', async () => {
  const order = await newOrder('EXCHANGE')
  await merchant('/merchant/simulator/exchange-withdraw', { to: order.address, amountWei: order.amount_eth_wei })
  await reach(order, 'CONFIRMING')
  assert.equal((await merchant(`/merchant/simulator/orders/${order.order_id}/reorg`, { mode: 'drop' })).status, 200)
  const lost = await reach(order, 'NEEDS_REVIEW')
  assert.equal(lost.transactions[0].chain_status, 'DROPPED')
  await assertBalanced()
  await merchant('/merchant/simulator/exchange-withdraw', { to: order.address, amountWei: order.amount_eth_wei })
  await reach(order, 'COMPLETED')
  await assertBalanced()
})

test('reorg làm mất rồi trả lại khoản trả dư: dùng tiếp khoản cũ, không mở khoản thứ hai', async () => {
  const order = await newOrder()
  const raw = await wallet.signTransaction(await wallet.populateTransaction({ to: order.address, value: BigInt(order.amount_eth_wei) + parseEther('0.05') }))
  await provider.broadcastTransaction(raw)
  await reach(order, 'OVERPAID')
  const { case_id } = await caseOf(order)
  assert.equal((await merchant(`/merchant/simulator/orders/${order.order_id}/reorg`, { mode: 'drop' })).status, 200)
  await reach(order, 'NEEDS_REVIEW')
  assert.equal((await caseOf(order)).amount_wei, '0')
  assert.equal((await merchant(`/merchant/cases/${case_id}/resume`, {})).status, 409, 'không còn tiền thì không hoàn')
  await provider.broadcastTransaction(raw)
  const back = await reach(order, 'COMPLETED')
  assert.deepEqual(back.cases.map((c) => [c.case_id, c.case_type, c.amount_wei]), [[case_id, 'OVERPAID_EXCESS', parseEther('0.05').toString()]])
  await refund(order)
  await assertBalanced()
})

test('reorg lấy mất một phần: chủ shop đưa phần còn lại về luồng hoàn tiền', async () => {
  const order = await newOrder()
  await pay(order, parseEther('0.01'))
  await reach(order, 'UNDERPAID')
  await pay(order, parseEther('0.002'))
  await until(async () => (await caseOf(order)).amount_wei === parseEther('0.012').toString(), 'cộng dồn')
  assert.equal((await merchant(`/merchant/simulator/orders/${order.order_id}/reorg`, { mode: 'drop' })).status, 200)
  await reach(order, 'NEEDS_REVIEW')
  const kase = await caseOf(order)
  assert.equal(kase.amount_wei, parseEther('0.01').toString())
  assert.equal((await merchant(`/merchant/cases/${kase.case_id}/resume`, {})).body.case.status, 'AWAITING_REFUND_ADDRESS')
  assert.equal((await merchant(`/merchant/cases/${kase.case_id}/remind`, {})).status, 429, 'không gửi thư nhắc dồn dập')
  await refund(order, wallet.address)
  await reach(order, 'REFUNDED')
  await assertBalanced()
})

test('địa chỉ hoàn là hợp đồng thì bị từ chối ngay khi khách nhập', async () => {
  const order = await newOrder('EXCHANGE')
  const { body } = await merchant('/merchant/simulator/exchange-withdraw', { to: order.address, amountWei: '1000000000000000', viaContract: true })
  await reach(order, 'NEEDS_REVIEW')
  const { case_id } = await caseOf(order)
  const contract = (await provider.getTransaction(body.txHash)).to
  const r = await buyer(`/orders/${order.order_id}/cases/${case_id}/address`, { address: contract, confirmed: true })
  assert.equal(r.status, 400)
  assert.match(r.body.error, /smart contract/)
  assert.equal((await buyer('/emails')).body[0].email_type, 'REMINDER', 'khách được báo qua email')
})

test('địa chỉ trong CSDL bị sửa: không đưa cho khách và báo cho chủ shop', async () => {
  const order = await newOrder()
  const set = (address) => app.db.run('UPDATE payment_addresses SET address = ? WHERE order_id = ?', address, order.order_id)
  set(wallet.address)
  const seen = await buyer('/orders/' + order.order_id)
  assert.equal(seen.status, 409)
  assert.equal(JSON.stringify(seen.body).includes(wallet.address), false)
  assert.equal((await merchant('/merchant/orders/' + order.order_id)).body.intact, false)
  set(order.address)
  const ok = (await merchant('/merchant/orders/' + order.order_id)).body
  assert.equal(ok.intact, true)
  assert.deepEqual(ok.items.map((i) => i.quantity), [1, 1])
})

test('địa chỉ giao hàng: bắt buộc, gọn lại, chỉ chủ đơn và chủ shop thấy, điền sẵn cho đơn sau', async () => {
  const items = [{ productId: 1, quantity: 1 }]
  for (const bad of [undefined, { ...shipping, name: ' ' }, { ...shipping, phone: '12ab' }, { ...shipping, address: 'Hà Nội' }]) {
    assert.equal((await buyer('/orders', { items, sourceType: 'OTHER', shipping: bad })).status, 400, JSON.stringify(bad))
  }
  const order = await newOrder()
  assert.deepEqual([order.ship_name, order.ship_phone, order.ship_address], ['Nguyễn An', '0912345678', shipping.address])
  assert.equal((await merchant('/merchant/orders/' + order.order_id)).body.ship_address, shipping.address)
  assert.equal((await buyer('/shipping')).body.phone, '0912345678')
  assert.equal((await client()('/shipping')).status, 401)
})

test('100 đơn cùng lúc nhận 100 địa chỉ khác nhau', async () => {
  const ids = await Promise.all(Array.from({ length: 100 }, () =>
    app.orders.createOrder(1, [{ productId: 2, quantity: 1 }], 'OTHER', shipping)))
  const rows = app.db.all('SELECT address, derivation_index FROM payment_addresses')
  assert.equal(new Set(ids).size, 100)
  assert.equal(new Set(rows.map((r) => r.address)).size, rows.length)
  assert.equal(app.signer.walletAt(rows.at(-1).derivation_index).address, rows.at(-1).address)
})

test('webhook Telegram: chỉ nhận khi có đúng khóa bí mật', async () => {
  const post = (key) => fetch(base + '/telegram/webhook', { method: 'POST', headers: { 'content-type': 'application/json', ...(key && { 'x-telegram-bot-api-secret-token': key }) }, body: '{}' })
  assert.equal((await post()).status, 403)
  assert.equal((await post('sai')).status, 403)
  assert.equal((await post(app.telegram.secret)).status, 200)
})

test('phân quyền và RPC công khai', async () => {
  const stranger = client()
  assert.equal((await stranger('/merchant/dashboard')).status, 401)
  assert.equal((await stranger('/orders/1001')).status, 401)
  await stranger('/register', { email: 'nguoila@example.com', password: 'matkhau123' })
  assert.equal((await stranger('/orders/1001')).status, 404)
  assert.equal((await stranger('/merchant/cases')).status, 401)
  assert.equal((await stranger('/merchant/orders/1001')).status, 401)
  assert.equal((await client()('/network/faucet', { address: wallet.address })).status, 401)
  for (let i = 0; i < 10; i++) assert.equal((await client()('/login', { email: 'nguoila@example.com', password: 'sai' + i })).status, 401)
  assert.equal((await client()('/login', { email: 'nguoila@example.com', password: 'matkhau123' })).status, 429, 'chặn dò mật khẩu')
  const page = await fetch(base + '/api/health')
  assert.match(page.headers.get('content-security-policy'), /default-src 'self'/)
  assert.equal((await stranger('/merchant/simulator')).status, 401)
  assert.equal((await stranger('/merchant/simulator/orders/1001/expire', {})).status, 401)
  assert.equal((await stranger('/merchant/simulator/exchange-withdraw', {})).status, 401)
  assert.equal(/password|matkhau/i.test(JSON.stringify((await stranger('/config')).body)), false)
  for (const method of ['evm_mine', 'hardhat_setBalance', 'eth_sendTransaction', 'eth_accounts']) {
    const res = await fetch(base + '/rpc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 1, method, params: [] }) })
    assert.equal((await res.json()).error.code, -32601, method)
  }
})

test('mnemonic và khóa riêng không lọt vào CSDL hay API', async () => {
  const phrase = 'legal winner thank year wave sausage worth useful legal winner thank yellow'
  const { createSignerWallet, createAddressService } = await import('../server/hd.js')
  const signer = createSignerWallet(phrase)
  assert.ok(signer.xpub.startsWith('xpub'))
  assert.equal(createAddressService(signer.xpub).addressAt(7), signer.walletAt(7).address)
  assert.equal(signer.walletAt(7).address, (await import('ethers')).HDNodeWallet.fromPhrase(phrase, '', "m/44'/60'/0'/0/7").address)
  assert.equal(JSON.stringify(signer).includes('legal'), false)
})
