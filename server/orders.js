import { getAddress } from 'ethers'
import { centsToWei } from './rate.js'

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

const MAX_QUANTITY = 999 // mỗi món trong một đơn, khớp client/src/store.jsx
const REFUND_GAS = 21_000n
const REMIND_GAP = 600 // Gmail chỉ cho gửi khoảng 100 thư mỗi ngày
const sum = (rows) => rows.reduce((total, row) => total + BigInt(row.amount_wei), 0n)
const now = () => Math.floor(Date.now() / 1000)

export const SOURCES = ['METAMASK_SELF_CUSTODY', 'EXCHANGE', 'OTHER']
const OPEN_REFUND = ['AWAITING_REFUND_ADDRESS', 'AWAITING_BUYER_CONFIRMATION', 'AWAITING_MERCHANT_VERIFICATION', 'REFUND_IN_PROGRESS']

export function createOrderService({ db, addresses, provider, rates, merchantAlerts, onEmail = () => {}, lastOrderId = 1000, config }) {
  const getOrder = (id) => db.get('SELECT * FROM orders WHERE order_id = ?', id)
  const getCase = (id) => db.get('SELECT * FROM refund_cases WHERE case_id = ?', id)
  const casesOf = (orderId) => db.all('SELECT * FROM refund_cases WHERE order_id = ? ORDER BY case_id', orderId)
  const liveTxs = (orderId) =>
    db.all("SELECT * FROM transactions WHERE order_id = ? AND chain_status <> 'DROPPED' ORDER BY tx_id", orderId)
  const scan = () => db.get('SELECT * FROM scan_state WHERE id = 1')

  const setStatus = (orderId, status) =>
    db.run('UPDATE orders SET status = ?, completed_at = ? WHERE order_id = ?', status, status === 'COMPLETED' ? now() : null, orderId)

  // Ghi thư vào hàng đợi trong cùng giao dịch CSDL; mailer.js gửi sau.
  function notify(orderId, caseId, type) {
    db.run(
      'INSERT INTO email_notifications (order_id, case_id, email_type, created_at) VALUES (?, ?, ?, ?)',
      orderId, caseId, type, now(),
    )
    onEmail()
  }

  // MetaMask/ví tự quản lý: đề xuất địa chỉ from để khách xác nhận.
  // Ví sàn, nguồn khác, nhiều địa chỉ gửi hoặc from là contract: khách phải tự điền.
  function addressStage(order, txs, contractSenders) {
    const senders = [...new Set(txs.map((tx) => tx.from_address))]
    const usable = order.payment_source_type === 'METAMASK_SELF_CUSTODY' && senders.length === 1 && !contractSenders.has(senders[0])
    return usable
      ? { status: 'AWAITING_BUYER_CONFIRMATION', address: senders[0], addressStatus: 'PROPOSED_FROM' }
      : { status: 'AWAITING_REFUND_ADDRESS', address: null, addressStatus: 'NOT_PROVIDED' }
  }

  // Khoản đã về 0 vì reorg lấy mất tiền. Tiền quay lại thì dùng tiếp khoản này, không mở khoản thứ hai.
  const isEmptied = (kase) => kase.status === 'NEEDS_REVIEW' && kase.amount_wei === '0'

  function openCase(order, type, amount, txs, contractSenders, forcedStatus) {
    const stage = forcedStatus
      ? { status: forcedStatus, address: null, addressStatus: 'NOT_PROVIDED' }
      : addressStage(order, txs, contractSenders)
    let caseId = casesOf(order.order_id).find(isEmptied)?.case_id
    if (caseId) {
      db.run('UPDATE refund_cases SET case_type = ?, status = ?, amount_wei = ?, refund_address = ?, refund_address_status = ?, late_choice = NULL, decision_reason = NULL WHERE case_id = ?',
        type, stage.status, amount.toString(), stage.address, stage.addressStatus, caseId)
    } else {
      caseId = Number(db.run(
        'INSERT INTO refund_cases (order_id, case_type, status, amount_wei, refund_address, refund_address_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        order.order_id, type, stage.status, amount.toString(), stage.address, stage.addressStatus, now(),
      ).lastInsertRowid)
    }
    merchantAlerts.caseOpened(order, type, amount)
    for (const tx of txs) db.run('UPDATE transactions SET case_id = ? WHERE tx_id = ? AND case_id IS NULL', caseId, tx.tx_id)
    return caseId
  }

  // Cộng tiền đến thêm vào khoản đang mở. Có người gửi mới thì phải hỏi lại địa chỉ hoàn.
  function addToCase(order, kase, txs, contractSenders) {
    const amount = BigInt(kase.amount_wei) + sum(txs)
    db.run('UPDATE refund_cases SET amount_wei = ? WHERE case_id = ?', amount.toString(), kase.case_id)
    for (const tx of txs) db.run('UPDATE transactions SET case_id = ? WHERE tx_id = ?', kase.case_id, tx.tx_id)
    if (['AWAITING_BUYER_CONFIRMATION', 'AWAITING_REFUND_ADDRESS'].includes(kase.status)) {
      const all = db.all("SELECT * FROM transactions WHERE case_id = ? AND chain_status <> 'DROPPED'", kase.case_id)
      const stage = addressStage(order, all, contractSenders)
      db.run('UPDATE refund_cases SET status = ?, refund_address = ?, refund_address_status = ? WHERE case_id = ?',
        stage.status, stage.address, stage.addressStatus, kase.case_id)
    }
  }

  const acceptsMore = (kase) => kase && !['REFUND_IN_PROGRESS', 'REFUNDED', 'LATE_ACCEPTED'].includes(kase.status)

  // Quyết định A0 (đúng hạn hay muộn) rồi A1 đến A3 (thiếu, đủ, thừa) cho các giao dịch mới của một đơn.
  function classify(orderId, fresh, contractSenders) {
    const order = getOrder(orderId)
    const required = BigInt(order.amount_eth_wei)
    const cases = casesOf(orderId)
    const onTime = fresh.filter((tx) => tx.timing === 'ON_TIME')
    const late = fresh.filter((tx) => !onTime.includes(tx))
    const freshIds = new Set(fresh.map((tx) => tx.tx_id))
    const lostPayment =
      order.status === 'NEEDS_REVIEW' && cases.every(isEmptied) && !liveTxs(orderId).some((tx) => !freshIds.has(tx.tx_id))
    const waiting = lostPayment || ['PENDING_PAYMENT', 'EXPIRED'].includes(order.status)

    if (waiting && onTime.length) {
      const total = sum(onTime)
      if (total < required) {
        setStatus(orderId, 'UNDERPAID')
        notify(orderId, openCase(order, 'UNDERPAID', total, onTime, contractSenders), 'UNDERPAID_NOTICE')
      } else if (total === required) {
        setStatus(orderId, 'RECEIVED')
        setStatus(orderId, 'CONFIRMING')
      } else {
        setStatus(orderId, 'OVERPAID')
        notify(orderId, openCase(order, 'OVERPAID_EXCESS', total - required, onTime, contractSenders), 'OVERPAID_NOTICE')
      }
      if (late.length) classify(orderId, late, contractSenders)
      return
    }
    if (waiting) {
      setStatus(orderId, 'LATE_REVIEW')
      notify(orderId, openCase(order, 'LATE_PAYMENT', sum(late), late, contractSenders, 'AWAITING_CONTACT'), 'LATE_PAYMENT_NOTICE')
      return
    }

    const main = cases.find((c) => c.case_type === (order.status === 'UNDERPAID' ? 'UNDERPAID' : 'LATE_PAYMENT'))
    if (['UNDERPAID', 'LATE_REVIEW', 'LATE_REFUND'].includes(order.status) && acceptsMore(main)) {
      addToCase(order, main, fresh, contractSenders)
      return
    }
    if (order.status === 'CONFIRMING' && onTime.length) {
      setStatus(orderId, 'OVERPAID')
      notify(orderId, openCase(order, 'OVERPAID_EXCESS', sum(fresh), fresh, contractSenders), 'OVERPAID_NOTICE')
      return
    }
    const extra = cases.find((c) => c.case_type === 'EXTRA_PAYMENT' && acceptsMore(c))
    if (extra) addToCase(order, extra, fresh, contractSenders)
    else notify(orderId, openCase(order, 'EXTRA_PAYMENT', sum(fresh), fresh, contractSenders), 'OVERPAID_NOTICE')
  }

  // Reorg làm mất hẳn giao dịch: đơn chờ đối soát, các khoản chưa hoàn tính lại theo số tiền còn trên chuỗi.
  function paymentLost(orderId, tx) {
    const order = getOrder(orderId)
    if (order.status === 'REFUNDED') return
    if (order.status === 'COMPLETED') {
      // Đơn đã xong, chỉ khoản tiền đến thêm bị mất: trừ nó khỏi khoản chờ hoàn.
      const kase = tx.case_id && getCase(tx.case_id)
      if (!kase || kase.status === 'REFUNDED') return
      const left = BigInt(kase.amount_wei) - BigInt(tx.amount_wei)
      db.run("UPDATE refund_cases SET status = 'NEEDS_REVIEW', amount_wei = ?, refund_address = NULL, refund_address_status = 'NOT_PROVIDED', verified_by = NULL WHERE case_id = ?",
        (left > 0n ? left : 0n).toString(), kase.case_id)
      return
    }
    let remaining = sum(liveTxs(orderId))
    setStatus(orderId, 'NEEDS_REVIEW')
    merchantAlerts.paymentLost(order)
    const open = casesOf(orderId).filter((c) => c.status !== 'REFUNDED' && c.case_type !== 'BALANCE_MISMATCH')
    for (const kase of open) {
      db.run("UPDATE refund_cases SET status = 'NEEDS_REVIEW', amount_wei = ?, refund_address = NULL, refund_address_status = 'NOT_PROVIDED', verified_by = NULL WHERE case_id = ?",
        remaining.toString(), kase.case_id)
      remaining = 0n
    }
    if (remaining > 0n) openCase(order, 'EXTRA_PAYMENT', remaining, liveTxs(orderId), new Set(), 'NEEDS_REVIEW')
  }

  // Đủ xác nhận cho mọi giao dịch của đơn thì hoàn tất. Đơn thiếu tiền giữ nguyên, chỉ mở khóa bước hoàn.
  function settleIfConfirmed(orderId) {
    const order = getOrder(orderId)
    if (!['CONFIRMING', 'OVERPAID', 'LATE_CONFIRMING'].includes(order.status)) return
    const confirmed = sum(liveTxs(orderId).filter((tx) => tx.chain_status === 'CONFIRMED'))
    if (confirmed < BigInt(order.amount_eth_wei)) return
    setStatus(orderId, 'COMPLETED')
    merchantAlerts.paid(order)
  }

  // Số dư on-chain phải bằng tiền đã ghi nhận trừ tiền đã hoàn. Phần dư ra là tiền đến qua contract.
  function reconcileBalance(orderId, balance) {
    const cases = casesOf(orderId)
    const mismatches = cases.filter((c) => c.case_type === 'BALANCE_MISMATCH')
    const paidOut = cases
      .filter((c) => c.status === 'REFUNDED')
      .reduce((total, c) => total + BigInt(c.refund_received_wei) + BigInt(c.refund_gas_fee_wei), 0n)
    const known = sum(liveTxs(orderId)) + sum(mismatches) - paidOut
    if (balance <= known) return
    const extra = balance - known
    const open = mismatches.find((c) => c.status === 'NEEDS_REVIEW')
    if (open) {
      db.run('UPDATE refund_cases SET amount_wei = ? WHERE case_id = ?', (BigInt(open.amount_wei) + extra).toString(), open.case_id)
      return
    }
    const order = getOrder(orderId)
    notify(orderId, openCase(order, 'BALANCE_MISMATCH', extra, [], new Set(), 'NEEDS_REVIEW'), 'REMINDER')
    if (['PENDING_PAYMENT', 'EXPIRED'].includes(order.status)) setStatus(orderId, 'NEEDS_REVIEW')
  }

  // Nơi giao hàng lưu theo từng đơn: khách đổi địa chỉ ở đơn sau thì đơn cũ không đổi theo.
  function parseShipping(input) {
    const text = (value) => String(value ?? '').replace(/\s+/g, ' ').trim()
    const name = text(input?.name)
    const phone = text(input?.phone).replace(/[ .()-]/g, '')
    const address = text(input?.address)
    if (name.length < 2 || name.length > 100) throw new ApiError(400, 'Enter the name of the person who receives the parcel.')
    if (!/^\+?\d{9,15}$/.test(phone)) throw new ApiError(400, 'Enter a valid phone number, for example 0912 345 678.')
    if (address.length < 10 || address.length > 300) throw new ApiError(400, 'Enter the full delivery address: house number, street, ward and city.')
    return { name, phone, address }
  }
  const lastShipping = (customerId) =>
    db.get('SELECT ship_name AS name, ship_phone AS phone, ship_address AS address FROM orders WHERE customer_id = ? ORDER BY order_id DESC LIMIT 1', customerId) ?? null

  async function createOrder(customerId, items, sourceType, shipping) {
    const ship = parseShipping(shipping)
    if (!SOURCES.includes(sourceType)) throw new ApiError(400, 'Choose the wallet you will pay from.')
    if (!Array.isArray(items) || !items.length || items.length > 20) throw new ApiError(400, 'Your cart is empty.')
    const lines = items.map((item) => {
      const { productId, quantity } = item ?? {}
      const product = Number.isInteger(productId) && db.get('SELECT * FROM products WHERE product_id = ?', productId)
      if (!product) throw new ApiError(400, 'A product is no longer available. Check your cart.')
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) throw new ApiError(400, `Quantity must be between 1 and ${MAX_QUANTITY}.`)
      return { product, quantity }
    })
    if (new Set(lines.map((l) => l.product.product_id)).size !== lines.length) throw new ApiError(400, 'A product appears twice in the cart.')

    const rate = await rates.get()
    return db.tx(() => {
      const total = lines.reduce((t, l) => t + l.product.price_usd_cents * l.quantity, 0)
      const createdAt = now()
      const orderId = Number(
        db.run(
          'INSERT INTO orders (order_id, customer_id, total_usd_cents, exchange_rate_usd_cents, rate_source, rate_provider, amount_eth_wei, payment_source_type, ship_name, ship_phone, ship_address, created_at, expires_at) VALUES ((SELECT COALESCE(MAX(order_id), ?) + 1 FROM orders), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          lastOrderId, customerId, total, rate.cents, rate.source, rate.provider, centsToWei(total, rate.cents).toString(), sourceType,
          ship.name, ship.phone, ship.address, createdAt, createdAt + config.paymentWindowSec,
        ).lastInsertRowid,
      )
      for (const { product, quantity } of lines) {
        db.run('INSERT INTO order_items (order_id, product_id, quantity, unit_price_usd_cents) VALUES (?, ?, ?, ?)',
          orderId, product.product_id, quantity, product.price_usd_cents)
      }
      const { next } = db.get('SELECT COALESCE(MAX(derivation_index), -1) + 1 AS next FROM payment_addresses')
      db.run('INSERT INTO payment_addresses (order_id, derivation_index, address, created_at) VALUES (?, ?, ?, ?)',
        orderId, next, addresses.addressAt(next), createdAt)
      return orderId
    })
  }

  const isContract = async (address) => (await provider.getCode(address)) !== '0x'
  const isIntact = (orderId) => {
    const row = db.get('SELECT derivation_index, address FROM payment_addresses WHERE order_id = ?', orderId)
    return addresses.addressAt(row.derivation_index) === row.address
  }

  function checkRefundAddress(order, caseId, input, confirmNetwork) {
    const kase = getCase(caseId)
    if (!kase || kase.order_id !== order.order_id) throw new ApiError(404, 'Case not found.')
    const manual = kase.case_type === 'BALANCE_MISMATCH' && kase.status === 'NEEDS_REVIEW'
    if (!manual && !['AWAITING_REFUND_ADDRESS', 'AWAITING_BUYER_CONFIRMATION'].includes(kase.status)) {
      throw new ApiError(409, 'This case is no longer waiting for a refund address.')
    }
    if (confirmNetwork !== true) throw new ApiError(400, 'Confirm that this is your own address on Ethereum.')
    const address = parseAddress(kase.status === 'AWAITING_BUYER_CONFIRMATION' && !input ? kase.refund_address : input)
    if (db.get('SELECT 1 FROM payment_addresses WHERE address = ?', address)) {
      throw new ApiError(400, 'This is a Shop payment address. Enter your own wallet.')
    }
    return address
  }
  async function submitRefundAddress(order, caseId, input, confirmNetwork) {
    // Ví ký chỉ gửi 21.000 gas nên không hoàn được về hợp đồng; chặn từ đây để khoản không kẹt ở bước hoàn.
    if (await isContract(checkRefundAddress(order, caseId, input, confirmNetwork))) {
      throw new ApiError(400, 'This address is a smart contract. Enter a normal wallet address that you control.')
    }
    const address = checkRefundAddress(order, caseId, input, confirmNetwork)
    db.run("UPDATE refund_cases SET refund_address = ?, refund_address_status = 'CONFIRMED_BY_BUYER', status = 'AWAITING_MERCHANT_VERIFICATION' WHERE case_id = ?",
      address, caseId)
  }

  function parseAddress(value) {
    if (!/^0x[0-9a-fA-F]{40}$/.test(value ?? '')) throw new ApiError(400, 'An Ethereum address is 0x followed by 40 characters (0-9, a-f).')
    try {
      const address = getAddress(value)
      if (BigInt(address) === 0n) throw new Error()
      return address
    } catch {
      throw new ApiError(400, 'The EIP-55 checksum is wrong. Copy the address from your wallet instead of typing it.')
    }
  }

  // Merchant ghi lại điều khách báo qua Telegram về khoản trả muộn.
  function recordLateChoice(caseId, { choice, accept, reason }) {
    return db.tx(() => {
      const kase = getCase(caseId)
      if (!kase || kase.case_type !== 'LATE_PAYMENT') throw new ApiError(404, 'Late payment case not found.')
      if (kase.status !== 'AWAITING_CONTACT') throw new ApiError(409, 'A choice is already recorded for this case.')
      if (!['KEEP_ORDER', 'CANCEL', 'CHANGE_PRODUCT'].includes(choice)) throw new ApiError(400, 'Select one of the three choices the buyer gave.')
      if (choice === 'KEEP_ORDER' && typeof accept !== 'boolean') throw new ApiError(400, 'State whether the Shop accepts or rejects.')
      const why = String(reason ?? '').trim().slice(0, 300)
      if (!why) throw new ApiError(400, 'Enter a reason for later review.')

      const order = getOrder(kase.order_id)
      const txs = db.all("SELECT * FROM transactions WHERE case_id = ? AND chain_status <> 'DROPPED'", caseId)
      const total = BigInt(kase.amount_wei)
      const required = BigInt(order.amount_eth_wei)
      db.run('UPDATE refund_cases SET late_choice = ?, decision_reason = ? WHERE case_id = ?', choice, why, caseId)

      if (choice === 'KEEP_ORDER' && accept && total >= required) {
        db.run("UPDATE refund_cases SET status = 'LATE_ACCEPTED' WHERE case_id = ?", caseId)
        setStatus(order.order_id, 'LATE_CONFIRMING')
        if (total > required) {
          const excess = openCase(order, 'OVERPAID_EXCESS', total - required, txs, new Set())
          notify(order.order_id, excess, 'OVERPAID_NOTICE')
        }
        settleIfConfirmed(order.order_id)
        return
      }
      // Trả muộn mà còn thiếu thì áp quy tắc trả thiếu: hoàn toàn bộ.
      setStatus(order.order_id, choice === 'KEEP_ORDER' && accept ? 'UNDERPAID' : 'LATE_REFUND')
      if (choice === 'KEEP_ORDER' && accept) {
        db.run("UPDATE refund_cases SET case_type = 'UNDERPAID' WHERE case_id = ?", caseId)
        notify(order.order_id, caseId, 'UNDERPAID_NOTICE')
      }
      const stage = addressStage(order, txs, new Set())
      db.run('UPDATE refund_cases SET status = ?, refund_address = ?, refund_address_status = ? WHERE case_id = ?',
        stage.status, stage.address, stage.addressStatus, caseId)
      if (choice !== 'KEEP_ORDER' || !accept) notify(order.order_id, caseId, 'REMINDER')
    })
  }

  // Tiền gốc đã đủ 40 xác nhận chưa. Tiền đến qua contract không có tx, nên xét số dư ở độ sâu 40 block.
  async function originalFundsSafe(kase) {
    const txs = liveTxs(kase.order_id)
    if (kase.case_type !== 'BALANCE_MISMATCH') {
      return txs.length > 0 && txs.every((tx) => tx.chain_status === 'CONFIRMED')
    }
    const { address } = db.get('SELECT address FROM payment_addresses WHERE order_id = ?', kase.order_id)
    const deep = (await provider.getBlockNumber()) - config.requiredConfirmations + 1
    return deep >= 0 && (await provider.getBalance(address, deep)) >= BigInt(kase.amount_wei)
  }

  async function refundGasPrice() {
    const block = await provider.getBlock('latest')
    return block.baseFeePerGas * 2n + 10n ** 9n
  }

  async function verifyAddress(caseId, merchantId, approve) {
    const kase = getCase(caseId)
    if (!kase) throw new ApiError(404, 'Case not found.')
    if (kase.status !== 'AWAITING_MERCHANT_VERIFICATION') throw new ApiError(409, 'This case is not at the address verification step.')
    if (approve !== true) {
      db.run("UPDATE refund_cases SET refund_address = NULL, refund_address_status = 'REJECTED', status = 'AWAITING_REFUND_ADDRESS' WHERE case_id = ?", caseId)
      notify(kase.order_id, caseId, 'REMINDER')
      return
    }
    if (!isIntact(kase.order_id)) throw new ApiError(409, 'The payment address of this order does not match the xpub. Refunds are blocked until it is reviewed.')
    if (!(await originalFundsSafe(kase))) {
      throw new ApiError(409, `The original payment does not have ${config.requiredConfirmations} confirmations yet, so it cannot be refunded.`)
    }
    const fee = REFUND_GAS * (await refundGasPrice())
    db.tx(() => {
      if (getCase(caseId).status !== 'AWAITING_MERCHANT_VERIFICATION') throw new ApiError(409, 'This case was just handled.')
      if (BigInt(kase.amount_wei) <= fee) {
        db.run("UPDATE refund_cases SET status = 'NEEDS_REVIEW' WHERE case_id = ?", caseId)
        notify(kase.order_id, caseId, 'REFUND_NOT_POSSIBLE')
        return
      }
      db.run("UPDATE refund_cases SET refund_address_status = 'VERIFIED', verified_by = ?, status = 'REFUND_IN_PROGRESS' WHERE case_id = ?",
        merchantId, caseId)
    })
  }

  // Ghi nhận hoàn tiền: chỉ tin dữ liệu đọc được trên chuỗi, không tin tx hash do người dùng nhập.
  async function recordRefund(caseId, txHash) {
    const kase = getCase(caseId)
    if (!kase) throw new ApiError(404, 'Case not found.')
    if (kase.status !== 'REFUND_IN_PROGRESS') throw new ApiError(409, 'This case is not at the refund recording step.')
    if (!/^0x[0-9a-fA-F]{64}$/.test(txHash ?? '')) throw new ApiError(400, 'A tx hash is 0x followed by 64 characters (0-9, a-f).')
    const hash = txHash.toLowerCase()
    if (db.get('SELECT 1 FROM refund_cases WHERE refund_tx_hash = ?', hash)) throw new ApiError(409, 'Already recorded for another case. One refund tx can belong to only one case.')
    const [tx, receipt] = await Promise.all([provider.getTransaction(hash), provider.getTransactionReceipt(hash)])
    if (!tx || !receipt) throw new ApiError(409, 'This transaction is not in a block yet. Wait a few seconds and try again.')
    const { address } = db.get('SELECT address FROM payment_addresses WHERE order_id = ?', kase.order_id)
    const fee = receipt.gasUsed * receipt.gasPrice
    if (receipt.status !== 1) throw new ApiError(400, 'The refund transaction failed on the chain.')
    if (tx.from !== address) throw new ApiError(400, 'Not recorded. The sender is not the order address.')
    if (tx.to !== kase.refund_address) throw new ApiError(400, 'Not recorded. This transaction does not send to the verified address.')
    const spent = tx.value + fee
    const owed = BigInt(kase.amount_wei)
    // Cho phép lệch nhỏ vì phí gas thực tế có thể thấp hơn ước tính; phần đó nằm lại địa chỉ đơn.
    if (spent > owed || owed - spent > fee) throw new ApiError(400, 'Not recorded. Value plus gas does not match the amount due.')

    const balance = await provider.getBalance(address)
    db.tx(() => {
      if (getCase(caseId).status !== 'REFUND_IN_PROGRESS') throw new ApiError(409, 'This refund was just recorded.')
      db.run("UPDATE refund_cases SET status = 'REFUNDED', refund_tx_hash = ?, refund_gas_fee_wei = ?, refund_received_wei = ?, refunded_at = ? WHERE case_id = ?",
        hash, fee.toString(), tx.value.toString(), now(), caseId)
      db.run('UPDATE payment_addresses SET last_balance_wei = ? WHERE order_id = ?', balance.toString(), kase.order_id)
      notify(kase.order_id, caseId, 'REFUND_COMPLETED')
      const order = getOrder(kase.order_id)
      const settled = casesOf(kase.order_id).every((c) => c.status === 'REFUNDED')
      if (settled && ['UNDERPAID', 'LATE_REFUND', 'NEEDS_REVIEW'].includes(order.status)) setStatus(kase.order_id, 'REFUNDED')
    })
  }

  function remind(caseId) {
    const kase = getCase(caseId)
    if (!kase) throw new ApiError(404, 'Case not found.')
    const manual = kase.case_type === 'BALANCE_MISMATCH' && kase.status === 'NEEDS_REVIEW'
    if (!manual && !['AWAITING_CONTACT', 'AWAITING_REFUND_ADDRESS', 'AWAITING_BUYER_CONFIRMATION'].includes(kase.status)) {
      throw new ApiError(409, 'This case is not waiting for the buyer.')
    }
    const last = db.get("SELECT MAX(created_at) AS at FROM email_notifications WHERE case_id = ? AND email_type = 'REMINDER'", caseId).at
    if (last && now() - last < REMIND_GAP) throw new ApiError(429, 'The buyer was reminded less than 10 minutes ago. Wait before sending another email.')
    notify(kase.order_id, caseId, 'REMINDER')
  }

  // Khoản NEEDS_REVIEW mà tiền vẫn đủ để hoàn (ví dụ reorg chỉ lấy mất một phần): đưa lại vào luồng hoàn tiền.
  async function resumeRefund(caseId) {
    const fee = REFUND_GAS * (await refundGasPrice())
    const kase = getCase(caseId)
    if (!kase) throw new ApiError(404, 'Case not found.')
    if (kase.status !== 'NEEDS_REVIEW' || kase.case_type === 'BALANCE_MISMATCH') throw new ApiError(409, 'This case is not in manual review.')
    if (BigInt(kase.amount_wei) <= fee) throw new ApiError(409, 'The amount due is not larger than the network fee, so it cannot be refunded on the chain.')
    db.tx(() => {
      db.run("UPDATE refund_cases SET refund_address = NULL, refund_address_status = 'NOT_PROVIDED', status = 'AWAITING_REFUND_ADDRESS' WHERE case_id = ?", caseId)
      notify(kase.order_id, caseId, 'REMINDER')
    })
  }

  function view(order, { merchant = false } = {}) {
    const address = db.get('SELECT * FROM payment_addresses WHERE order_id = ?', order.order_id)
    const result = {
      ...order,
      address: address.address,
      derivation_index: address.derivation_index,
      path: addresses.pathAt(address.derivation_index),
      items: db.all('SELECT i.product_id, i.quantity, i.unit_price_usd_cents, p.name, p.image_url FROM order_items i JOIN products p USING (product_id) WHERE order_id = ?', order.order_id),
      transactions: db.all('SELECT * FROM transactions WHERE order_id = ? ORDER BY tx_id', order.order_id),
      cases: casesOf(order.order_id),
      scan: scan(),
    }
    if (merchant) result.email = db.get('SELECT email FROM customers WHERE customer_id = ?', order.customer_id).email
    return result
  }

  // Năm ô tiền của W8 và phép kiểm B = R + C + P + U + phần dư sau hoàn.
  function dashboard() {
    for (const row of db.all('SELECT * FROM payment_addresses')) {
      const status = addresses.addressAt(row.derivation_index) === row.address ? 'OK' : 'MISMATCH'
      if (status !== row.integrity_status) db.run('UPDATE payment_addresses SET integrity_status = ? WHERE address_id = ?', status, row.address_id)
    }
    const totals = { R: 0n, C: 0n, P: 0n, U: 0n, B: 0n, residual: 0n }
    let revenueCents = 0
    const orders = db.all('SELECT o.*, a.integrity_status FROM orders o JOIN payment_addresses a USING (order_id)')
    for (const o of orders) {
      if (o.status === 'COMPLETED' && o.integrity_status === 'OK') {
        totals.R += BigInt(o.amount_eth_wei)
        revenueCents += o.total_usd_cents
      }
      if (['RECEIVED', 'CONFIRMING', 'OVERPAID', 'LATE_CONFIRMING'].includes(o.status)) totals.C += BigInt(o.amount_eth_wei)
    }
    for (const c of db.all('SELECT * FROM refund_cases')) {
      const amount = BigInt(c.amount_wei)
      if (OPEN_REFUND.includes(c.status)) totals.P += amount
      if (['AWAITING_CONTACT', 'NEEDS_REVIEW'].includes(c.status)) totals.U += amount
      if (c.status === 'REFUNDED') totals.residual += amount - BigInt(c.refund_received_wei) - BigInt(c.refund_gas_fee_wei)
    }
    const refunded = db.all("SELECT * FROM refund_cases WHERE status = 'REFUNDED'")
    for (const a of db.all('SELECT last_balance_wei FROM payment_addresses')) totals.B += BigInt(a.last_balance_wei ?? 0)
    const expected = totals.R + totals.C + totals.P + totals.U + totals.residual
    return {
      totals: Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, v.toString()])),
      balanced: expected === totals.B,
      differenceWei: (totals.B - expected).toString(),
      revenueCents,
      counts: Object.fromEntries(db.all('SELECT status, COUNT(*) AS n FROM orders GROUP BY status').map((r) => [r.status, r.n])),
      caseCounts: Object.fromEntries(db.all('SELECT status, COUNT(*) AS n FROM refund_cases GROUP BY status').map((r) => [r.status, r.n])),
      refunds: {
        count: refunded.length,
        paidWei: refunded.reduce((t, c) => t + BigInt(c.refund_received_wei) + BigInt(c.refund_gas_fee_wei), 0n).toString(),
      },
      orders: db.all(`SELECT o.order_id, o.total_usd_cents, o.amount_eth_wei, o.status, u.email,
          a.derivation_index, a.address, a.integrity_status, a.last_balance_wei,
          (SELECT MIN(confirmations) FROM transactions t WHERE t.order_id = o.order_id AND chain_status <> 'DROPPED') AS confirmations,
          (SELECT GROUP_CONCAT(tx_hash, ' ') FROM transactions t WHERE t.order_id = o.order_id) AS tx_hashes
        FROM orders o JOIN payment_addresses a USING (order_id) JOIN customers u USING (customer_id) ORDER BY o.order_id DESC`)
        .map((o) => ({ ...o, path: addresses.pathAt(o.derivation_index) })),
      scan: scan(),
    }
  }

  return {
    getOrder, getCase, casesOf, liveTxs, view, dashboard, createOrder, lastShipping, classify, paymentLost, settleIfConfirmed,
    reconcileBalance, submitRefundAddress, recordLateChoice, verifyAddress, recordRefund, remind, resumeRefund, isIntact, refundGasPrice, originalFundsSafe,
  }
}
