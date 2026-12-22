import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { ApiError } from './orders.js'

const COST = 8
const MAX_AGE = 12 * 3600

export function createAuth({ db, config }) {
  // Khóa đổi mỗi lần khởi động: CSDL cũng được tạo lại nên phiên cũ không còn nghĩa.
  const secret = randomBytes(32)
  const sign = (text) => createHmac('sha256', secret).update(text).digest('base64url')
  const dummyHash = bcrypt.hashSync(randomBytes(12).toString('hex'), COST)
  const now = () => Math.floor(Date.now() / 1000)

  const addCustomer = (email, hash) =>
    Number(db.run('INSERT INTO customers (email, password_hash, created_at) VALUES (?, ?, ?)', email, hash, now()).lastInsertRowid)

  addCustomer(config.buyerEmail, bcrypt.hashSync(config.buyerPassword, COST))
  db.run('INSERT INTO merchant_accounts (email, password_hash) VALUES (?, ?)', config.merchantEmail, bcrypt.hashSync(config.merchantPassword, COST))

  const cookieName = (role) => `shop_${role}`
  function startSession(req, res, role, id) {
    const payload = `${role}.${id}.${now() + MAX_AGE}`
    res.cookie(cookieName(role), `${payload}.${sign(payload)}`, {
      httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: MAX_AGE * 1000,
    })
  }
  function readSession(req, role) {
    const entry = (req.headers.cookie ?? '').split('; ').find((c) => c.startsWith(cookieName(role) + '='))
    if (!entry) return null
    const parts = decodeURIComponent(entry.slice(cookieName(role).length + 1)).split('.')
    if (parts.length !== 4) return null
    const expected = Buffer.from(sign(parts.slice(0, 3).join('.')))
    const actual = Buffer.from(parts[3])
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null
    return parts[0] === role && Number(parts[2]) > now() ? Number(parts[1]) : null
  }

  const clean = (body) => {
    const email = String(body?.email ?? '').trim().toLowerCase()
    const password = String(body?.password ?? '')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw new ApiError(400, 'Enter a valid email address.')
    if (password.length < 8 || Buffer.byteLength(password) > 72) throw new ApiError(400, 'The password needs at least 8 characters.')
    return { email, password }
  }

  return {
    async register(req, res) {
      const { email, password } = clean(req.body)
      const hash = await bcrypt.hash(password, COST)
      if (db.get('SELECT 1 FROM customers WHERE email = ?', email)) throw new ApiError(409, 'This email is already registered. Log in instead.')
      startSession(req, res, 'buyer', addCustomer(email, hash))
      res.status(201).json({ email })
    },
    login: (role) => async (req, res) => {
      const { email, password } = clean(req.body)
      const row = role === 'buyer'
        ? db.get('SELECT customer_id AS id, password_hash FROM customers WHERE email = ?', email)
        : db.get('SELECT merchant_id AS id, password_hash FROM merchant_accounts WHERE email = ?', email)
      const ok = await bcrypt.compare(password, row?.password_hash ?? dummyHash)
      if (!row || !ok) throw new ApiError(401, 'Incorrect email or password.')
      startSession(req, res, role, row.id)
      res.json({ email })
    },
    logout: (role) => (req, res) => {
      res.clearCookie(cookieName(role))
      res.json({ ok: true })
    },
    me(req, res) {
      const buyer = readSession(req, 'buyer')
      const merchant = readSession(req, 'merchant')
      res.json({
        buyer: buyer && db.get('SELECT email FROM customers WHERE customer_id = ?', buyer)?.email,
        merchant: merchant && db.get('SELECT email FROM merchant_accounts WHERE merchant_id = ?', merchant)?.email,
      })
    },
    require: (role) => (req, res, next) => {
      const id = readSession(req, role)
      if (!id) throw new ApiError(401, 'Your session expired. Sign in again to continue.')
      req[role === 'buyer' ? 'customerId' : 'merchantId'] = id
      next()
    },
  }
}
