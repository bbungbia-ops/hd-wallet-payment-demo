import assert from 'node:assert/strict'
import { test } from 'node:test'
import { start } from '../server/start.js'

// Supabase giả: hai bảng trong bộ nhớ, đúng các lời gọi REST mà máy chủ dùng.
const KEYS = { shop_customers: ['email'], shop_orders: ['run_id', 'order_id'] }
const tables = { shop_customers: new Map(), shop_orders: new Map() }
let down = false
const fetchImpl = async (url, options) => {
  if (!url.startsWith('https://db.test/')) return new Response('{}', { status: 503 })
  assert.equal(options.headers.apikey, 'sb_secret_test')
  assert.equal(options.headers.authorization, undefined)
  if (down) return new Response('{}', { status: 540 })
  const { pathname, searchParams } = new URL(url)
  const name = pathname.split('/').at(-1)
  if (options.method === 'GET') {
    const from = Number(searchParams.get('offset'))
    return Response.json([...tables[name].values()].slice(from, from + Number(searchParams.get('limit'))))
  }
  assert.equal(searchParams.get('on_conflict'), KEYS[name].join(','))
  for (const row of JSON.parse(options.body)) tables[name].set(KEYS[name].map((k) => row[k]).join(), row)
  return new Response(null, { status: 201 })
}
const boot = async () => {
  const app = await start({
    port: 0, blockTimeMs: 60, watcherIntervalMs: 200, dbPath: ':memory:', mailUrl: '', telegramBotToken: '', fetchImpl,
    supabaseUrl: 'https://db.test', supabaseKey: 'sb_secret_test', archiveIntervalMs: 50, archiveRetryMs: 10,
    merchantEmail: 'shop@example.com', merchantPassword: 'matkhau-shop',
  })
  const call = async (path, body, cookie = '') => {
    const res = await fetch(`http://127.0.0.1:${app.server.address().port}/api${path}`, {
      method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', cookie }, body: body && JSON.stringify(body),
    })
    return { status: res.status, body: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] }
  }
  return { app, call }
}
const an = { email: 'an@example.com', password: 'matkhau-an-1' }
const binh = { email: 'binh@example.com', password: 'matkhau-binh' }
const order = {
  items: [{ productId: 1, quantity: 2 }], sourceType: 'EXCHANGE',
  shipping: { name: 'Nguyễn An', phone: '0912 345 678', address: '12 Hàng Gai, Hoàn Kiếm, Hà Nội' },
}

test('khởi động lại: tài khoản còn, đơn cũ xem lại được, số đơn đếm tiếp', async () => {
  const first = await boot()
  const { cookie } = await first.call('/register', an)
  assert.equal((await first.call('/orders', order, cookie)).body.orderId, 1001)
  await first.app.stop()
  assert.equal(tables.shop_customers.size, 1)
  assert.ok(!JSON.stringify([...tables.shop_customers.values()]).includes(an.password), 'không lưu mật khẩu gốc')

  const second = await boot()
  try {
    const login = await second.call('/login', an)
    assert.equal(login.status, 200)
    assert.deepEqual((await second.call('/orders', undefined, login.cookie)).body, [])
    const [past, ...rest] = (await second.call('/orders/past', undefined, login.cookie)).body
    assert.equal(rest.length, 0)
    assert.equal(past.order_id, 1001)
    assert.equal(past.status, 'EXPIRED', 'đơn cũ chưa trả không còn hiện là đang chờ tiền')
    assert.equal(past.closed, true)
    assert.equal(past.items[0].quantity, 2)
    assert.equal((await second.call('/orders', order, login.cookie)).body.orderId, 1002)

    const old = await second.call('/orders/1001', undefined, login.cookie)
    assert.equal(old.status, 410, 'liên kết tới đơn cũ được giải thích')
    assert.match(old.body.error, /Earlier orders/)
    assert.equal((await second.call('/orders', { ...order, items: [null] }, login.cookie)).status, 400)
    assert.equal((await second.call('/orders/0x3ea', undefined, login.cookie)).status, 404)

    const other = await second.call('/register', binh)
    assert.equal((await second.call('/orders/1001', undefined, other.cookie)).status, 404, 'người khác không biết đơn này có thật')
    assert.deepEqual((await second.call('/orders/past', undefined, other.cookie)).body, [], 'không thấy đơn của người khác')
    assert.equal((await second.call('/orders/past')).status, 401)
    assert.equal((await second.call('/merchant/orders/past', undefined, other.cookie)).status, 401)
    const shop = await second.call('/merchant/login', { email: 'shop@example.com', password: 'matkhau-shop' })
    assert.equal((await second.call('/merchant/orders/past', undefined, shop.cookie)).body.length, 1)
    const board = (await second.call('/merchant/dashboard', undefined, shop.cookie)).body
    assert.equal(board.balanced, true)
    assert.deepEqual(board.past, { orders: 1, counts: { EXPIRED: 1 }, cutOff: 0, completed: 0, revenueWei: '0', revenueCents: 0 })
    const record = await second.call('/merchant/orders/1001', undefined, shop.cookie)
    assert.equal(record.body.saved, true, 'chủ shop mở lại được bản ghi của đơn cũ')
    assert.equal(record.body.email, an.email)
    assert.equal((await second.call('/merchant/orders/999', undefined, shop.cookie)).status, 404)
  } finally { await second.app.stop() }
  assert.equal(tables.shop_orders.size, 2)
})

test('doanh thu cũ hiện riêng, không cộng vào R và phép kiểm số dư', async () => {
  const data = (status, wei, cents) => ({ status, amount_eth_wei: wei, total_usd_cents: cents, exchange_rate_usd_cents: 350000, items: [], tx_hashes: [] })
  const rows = [['COMPLETED', '50000000000000001', 8900], ['COMPLETED', '20000000000000002', 7400], ['REFUNDED', '7', 100], ['CONFIRMING', '9', 100], ['PENDING_PAYMENT', '5', 100]]
  tables.shop_orders.clear()
  rows.forEach((r, i) => tables.shop_orders.set(`cu,${i}`, { run_id: 'cu', order_id: 1001 + i, email: an.email, created_at: 1, data: data(...r) }))
  const { app, call } = await boot()
  try {
    const shop = await call('/merchant/login', { email: 'shop@example.com', password: 'matkhau-shop' })
    const { past, totals, balanced, counts } = (await call('/merchant/dashboard', undefined, shop.cookie)).body
    assert.deepEqual(past, { orders: 5, counts: { COMPLETED: 2, REFUNDED: 1, EXPIRED: 1 }, cutOff: 1, completed: 2, revenueWei: '70000000000000003', revenueCents: 16300 })
    assert.equal(totals.R, '0')
    assert.equal(totals.B, '0')
    assert.equal(balanced, true)
    assert.deepEqual(counts, {})
  } finally { await app.stop() }
})

test('Supabase tạm dừng: shop vẫn chạy và không ghi đè dữ liệu cũ', async () => {
  down = true
  const { app, call } = await boot()
  try {
    assert.equal(app.archive.isOn(), false)
    down = false
    assert.equal((await call('/register', { ...an, password: 'matkhau-khac' })).status, 201)
  } finally { await app.stop() }
  const again = await boot()
  try { assert.equal((await again.call('/login', an)).status, 200) } finally { await again.app.stop() }
})
