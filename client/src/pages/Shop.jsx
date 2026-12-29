import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, useAction } from '../api.js'
import { detailsOf } from '../details.js'
import { SOURCE, telegramName, usd } from '../format.js'
import { Carousel } from '../Carousel.jsx'
import { flyToCart, releasePointer, trackPointer, useMorph } from '../motion.js'
import { useStore } from '../store.jsx'
import { ErrorLine, MotionButton, Note } from '../ui.jsx'

// Gõ "bat trang" vẫn tìm ra "Bát Tràng".
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase()
// Khói bay lên từ nắp lư hương.
const Smoke = () => (
  <svg className="smoke" viewBox="0 0 100 160" aria-hidden="true">
    <path d="M50 158c-16-22 14-36 0-60s-14-34 2-58" /><path d="M48 158c16-24-12-38 4-62s8-36-6-54" /><path d="M52 158c-10-26 12-40-2-64s-6-32 6-50" />
  </svg>
)
const Icon = ({ d }) => <span className="icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg></span>

function ProductCard({ product: p }) {
  const { cart, setQuantity } = useStore()
  const page = `/products/${p.product_id}`
  const morph = useMorph()
  const open = (e) => morph(e, e.currentTarget.closest('li').querySelector('img'), page)
  const add = (e) => {
    setQuantity(p.product_id, (cart[p.product_id] ?? 0) + 1)
    flyToCart(e.currentTarget.closest('li').querySelector('img'))
  }
  return (
    <li onPointerMove={trackPointer} onPointerLeave={releasePointer}>
      <Link className="photo" to={page} onClick={open} tabIndex={-1} aria-hidden="true"><img src={p.image_url} alt="" width="480" height="480" loading="lazy" /></Link>
      <h3><Link to={page} onClick={open}>{p.name}</Link></h3>
      <p>{p.description}</p>
      <Link className="more" to={page} onClick={open} aria-label={`View details of ${p.name}`}>View details</Link>
      <div className="buy">
        <strong>{usd(p.price_usd_cents)}</strong>
        <button type="button" className="text" aria-label={`Add ${p.name} to cart`} onClick={add}>
          {cart[p.product_id] ? `In cart: ${cart[p.product_id]} · add one more` : 'Add to cart'}
        </button>
      </div>
    </li>
  )
}

export function Shop() {
  const { products, config } = useStore()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const list = useRef(null)
  const shown = products.filter((p) => plain(`${p.name} ${p.description}`).includes(plain(q.trim())))
  // Gõ ở ô tìm trên thanh đầu trang thì đưa danh sách vào tầm nhìn.
  useEffect(() => { if (q) list.current?.scrollIntoView({ block: 'start' }) }, [!!q])
  const minutes = config.windowSec / 60
  const arch = (name, size) => <div className={`arch ${size}`}><img src={`/products/${name}.webp`} alt="" />{name === 'incense-burner' && <Smoke />}</div>
  return (
    <main>
      <section className="hero" onPointerMove={trackPointer} onPointerLeave={releasePointer}>
        <img className="drum" src="/drum.webp" alt="" />
        <div className="arches left">{arch('crackle-vase', 'tall')}{arch('incense-burner', 'low')}</div>
        <div className="hero-text">
          <p className="eyebrow">Handmade in Hanoi craft villages</p>
          <h1><span>Heritage</span> <span>made by hand</span></h1>
          <p>Ceramics, bronze, lacquer, mother-of-pearl, silk, embroidery and rattan. Prices are in <b>USD</b>; at checkout you pay in <b>ETH</b> at a rate locked for <b>{minutes} minutes</b>.</p>
          <a className="button gold" href="#products">View products</a>
        </div>
        <div className="arches right">{arch('rattan-basket', 'low')}{arch('blue-vase', 'tall')}</div>
        <MotionButton />
      </section>
      <ul className="promises">
        <li><Icon d="M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z" /><div><strong>Rate locked {minutes} min</strong><p>The ETH amount is fixed when your order is created.</p></div></li>
        <li><Icon d="M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11ZM12 12.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z" /><div><strong>One address per order</strong><p>Each order gets its own payment address and QR code.</p></div></li>
        <li><Icon d="M4 4h7v7H4ZM13 4h7v7h-7ZM4 13h7v7H4ZM13 16l2.500 2.500L20 14" /><div><strong>{config.required} confirmations</strong><p>An order is complete after {config.required} blocks on Ethereum.</p></div></li>
        <li><Icon d="M4 5h16v11H9l-5 4ZM8 9h8M8 12h5" /><div><strong>Official support</strong><p>Email and the Telegram channel listed on this site only.</p></div></li>
      </ul>
      <section className="products-section" id="products" ref={list}>
        <div className="products-head">
          <div>
            <p className="eyebrow">Our products</p>
            <p>Each piece is made by hand in a craft village around Hanoi. The village is part of the product name or description.</p>
            <div className="filter">
              <input type="search" aria-label="Filter this list" placeholder="Filter this list…" value={q} onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true, preventScrollReset: true })} />
              <span role="status">{shown.length} {shown.length === 1 ? 'product' : 'products'}</span>
            </div>
          </div>
          <h2>Crafted in the villages of <em>Hà Nội</em></h2>
        </div>
        {!shown.length && <p>No product matches “{q}”. <button type="button" className="text" onClick={() => setParams({})}>Show all products</button></p>}
        <ul className="products">
          {shown.map((p) => <ProductCard key={p.product_id} product={p} />)}
        </ul>
      </section>
      <Carousel />
    </main>
  )
}

export function Product() {
  const { id } = useParams()
  const { products } = useStore()
  const product = products.find((p) => String(p.product_id) === id)
  if (!product) return <main className="page"><section className="card"><h1>Product not found</h1><p><Link to="/#products">Back to all products</Link></p></section></main>
  // key: chuyển sang sản phẩm khác thì số lượng đang chọn quay về 1.
  return <ProductDetail key={id} product={product} />
}

function ProductDetail({ product: p }) {
  const { products, cart, setQuantity, config } = useStore()
  const [quantity, setCount] = useState(1)
  const photo = useRef(null)
  const inCart = cart[p.product_id] ?? 0
  const room = 99 - inCart
  const info = detailsOf(p)
  const at = products.indexOf(p)
  const others = [1, 2, 3].map((n) => products[(at + n) % products.length]).filter((o, i, all) => o !== p && all.indexOf(o) === i)
  const add = () => {
    setQuantity(p.product_id, inCart + quantity)
    setCount(1)
    flyToCart(photo.current)
  }
  return (
    <main className="page" data-page={`/products/${p.product_id}`}>
      <p><Link to="/#products">Back to all products</Link></p>
      <div className="detail">
        <img ref={photo} src={p.image_url} alt={p.name} width="900" height="900" />
        <section>
          <h1>{p.name}</h1>
          <p className="lead">{p.description}</p>
          <p className="price">{usd(p.price_usd_cents)}</p>
          <p className="hint">You pay in ETH. The amount is calculated at checkout and locked for {config.windowSec / 60} minutes.</p>
          <div className="add">
            <div className="stepper">
              <button type="button" aria-label="One less" disabled={quantity <= 1} onClick={() => setCount(quantity - 1)}>−</button>
              <output aria-label="Quantity">{quantity}</output>
              <button type="button" aria-label="One more" disabled={quantity >= room} onClick={() => setCount(quantity + 1)}>+</button>
            </div>
            <button type="button" disabled={room < 1} onClick={add}>Add to cart</button>
            {inCart > 0 && <Link className="button ghost" to="/cart">View cart</Link>}
          </div>
          <p className="hint" role="status">{inCart > 0 && `${inCart} in your cart.`}</p>
          {info && <>
            <h2>How it is made</h2>
            <p>{info.story}</p>
            <dl className="specs">
              <div><dt>Village</dt><dd>{info.village}, {info.place}</dd></div>
              <div><dt>Craft</dt><dd>{info.craft}</dd></div>
              <div><dt>Material</dt><dd>{info.material}</dd></div>
              <div><dt>Care</dt><dd>{info.care}</dd></div>
            </dl>
          </>}
        </section>
      </div>
      <section className="others">
        <h2>More from the shop</h2>
        <ul className="products">{others.map((o) => <ProductCard key={o.product_id} product={o} />)}</ul>
      </section>
    </main>
  )
}

const EmptyCart = () => (
  <main className="page"><section className="card empty"><img src="/lotus.svg" alt="" width="96" /><h1>Your cart is empty</h1><p>Pick a few pieces from the shop first.</p><Link className="button" to="/">View products</Link></section></main>
)

export function Cart() {
  const { lines, total, count, setQuantity } = useStore()
  if (!lines.length) return <EmptyCart />
  return (
    <main className="page cols-cart">
      <section className="card">
        <h1>Your cart</h1>
        <table className="cart-table">
          <thead><tr><th>Product</th><th>Unit price</th><th>Quantity</th><th>Subtotal</th><th><span className="sr">Remove</span></th></tr></thead>
          <tbody>{lines.map((l) => (
            <tr key={l.product_id}>
              <td><div className="item"><img src={l.image_url} alt="" /><div><strong><Link to={`/products/${l.product_id}`}>{l.name}</Link></strong><small>{l.description}</small></div></div></td>
              <td data-label="Unit price">{usd(l.price_usd_cents)}</td>
              <td data-label="Quantity"><div className="stepper">
                <button type="button" aria-label={`One less ${l.name}`} onClick={() => setQuantity(l.product_id, l.quantity - 1)}>−</button>
                <output>{l.quantity}</output>
                <button type="button" aria-label={`One more ${l.name}`} disabled={l.quantity >= 99} onClick={() => setQuantity(l.product_id, l.quantity + 1)}>+</button>
              </div></td>
              <td data-label="Subtotal"><strong>{usd(l.price_usd_cents * l.quantity)}</strong></td>
              <td><button type="button" className="text red" aria-label={`Remove ${l.name}`} onClick={() => setQuantity(l.product_id, 0)}>Remove</button></td>
            </tr>
          ))}</tbody>
        </table>
        <p><Link className="button ghost" to="/">Continue shopping</Link></p>
      </section>
      <aside className="card">
        <h2 className="label">Order summary</h2>
        <p className="split"><span>Items ({count})</span><span>{usd(total)}</span></p>
        <p className="split total"><span>Total</span><strong>{usd(total)}</strong></p>
        <p className="hint">Paid in ETH. The ETH amount is calculated at the next step.</p>
        <Link className="button wide" to="/checkout">Checkout</Link>
      </aside>
    </main>
  )
}

export function Checkout() {
  const { lines, total, config, setCart, me } = useStore()
  const [source, setSource] = useState('METAMASK_SELF_CUSTODY')
  const [read, setRead] = useState(false)
  const [ship, setShip] = useState({ name: '', phone: '', address: '' })
  // Điền sẵn địa chỉ của đơn gần nhất, trừ khi khách đã bắt đầu gõ.
  useEffect(() => { api('/shipping').then((last) => last && setShip((s) => (s.name || s.phone || s.address ? s : last)), () => {}) }, [])
  const field = (name) => ({ value: ship[name], onChange: (e) => setShip({ ...ship, [name]: e.target.value }) })
  const { busy, error, run } = useAction()
  const navigate = useNavigate()
  if (!lines.length) return <EmptyCart />
  const minutes = config.windowSec / 60
  const submit = (e) => {
    e.preventDefault()
    run('create', async () => {
      const { orderId } = await api('/orders', { sourceType: source, shipping: ship, items: lines.map((l) => ({ productId: l.product_id, quantity: l.quantity })) })
      navigate(`/orders/${orderId}/pay`)
      setCart({})
    })
  }
  return (
    <main className="page cols-2">
      <section className="card">
        <h1>Confirm your order</h1>
        <p className="hint">Signed in as {me.buyer} – this email receives payment notices.</p>
        <table>
          <thead><tr><th>Product</th><th>Qty</th><th>Subtotal</th></tr></thead>
          <tbody>
            {lines.map((l) => <tr key={l.product_id}><td><div className="item small"><img src={l.image_url} alt="" /><span>{l.name}</span></div></td><td>{l.quantity}</td><td>{usd(l.price_usd_cents * l.quantity)}</td></tr>)}
            <tr className="sum"><td colSpan="2">Total</td><td><strong>{usd(total)}</strong></td></tr>
          </tbody>
        </table>
        <h2 className="label">Payment method</h2>
        <p><strong>ETH on Ethereum</strong> <span className="muted">(Hardhat Local, chain ID {config.chainId})</span></p>
        <h2 className="label">What happens next</h2>
        <ol className="numbers">
          <li>We lock the USD to ETH rate and create a <b>new payment address only for this order</b>.</li>
          <li>You send the exact ETH amount within <b>{minutes} minutes</b> (checked by the block time, not your clock).</li>
          <li>The order is complete after <b>{config.required} block confirmations</b>. You get an email if anything needs your action.</li>
        </ol>
      </section>
      <form className="card" onSubmit={submit}>
        <h2 className="label">Deliver to</h2>
        <div className="pair">
          <Field label="Full name" autoComplete="name" minLength={2} maxLength={100} {...field('name')} />
          <Field label="Phone number" type="tel" autoComplete="tel" maxLength={20} placeholder="0912 345 678" {...field('phone')} />
        </div>
        <label className="field">Delivery address<textarea required rows={2} autoComplete="street-address" minLength={10} maxLength={300} placeholder="House number, street, ward, city" {...field('address')} /></label>
        <p className="hint">Only the shop sees this, and only to deliver your order.</p>
        <fieldset className="choices">
          <legend className="label">Where will you pay from?</legend>
          {Object.entries(SOURCE).map(([code, [label, help]]) => (
            <label key={code}>
              <input type="radio" name="source" value={code} checked={source === code} onChange={() => setSource(code)} />
              <span><strong>{label}</strong><small>{help}</small></span>
            </label>
          ))}
        </fieldset>
        <Note tone="amber">After you continue, the ETH amount is fixed for <b>{minutes} minutes</b>. Underpayment cannot be topped up and will be refunded; payment that reaches a block after the deadline needs review. The network fee is deducted from any refund.</Note>
        <label className="check"><input type="checkbox" checked={read} onChange={(e) => setRead(e.target.checked)} />I have read the payment rules.</label>
        <ErrorLine>{error}</ErrorLine>
        <div className="actions">
          <Link className="button ghost" to="/cart">Back to cart</Link>
          <button className="grow" disabled={busy || !read}>{busy ? 'Creating order…' : 'Continue to payment'}</button>
        </div>
      </form>
    </main>
  )
}

// Ô mật khẩu có nút đèn: bật lên thì một vệt sáng quét qua và chữ hiện ra.
function Field({ label, type, ...rest }) {
  const [lit, setLit] = useState(false)
  if (type !== 'password') return <label className="field">{label}<input required type={type} {...rest} /></label>
  return (
    <div className={lit ? 'secret lit' : 'secret'}>
      <label className="field">{label}<input required type={lit ? 'text' : 'password'} {...rest} /></label>
      <button type="button" className="text" aria-label={lit ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`} aria-pressed={lit} onClick={() => setLit(!lit)}>{lit ? 'Hide' : 'Show'}</button>
    </div>
  )
}

const MODES = {
  login: ['Log in', '/login'],
  register: ['Create account', '/register'],
  confirm: ['Confirm email', '/register/confirm'],
  forgot: ['Email me a code', '/password/forgot'],
  reset: ['Save new password', '/password/reset'],
}

export function Login() {
  const { config, me, reloadMe, expired } = useStore()
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ email: '', password: '', again: '', code: '' })
  const { busy, error, setError, run } = useAction()
  const { state } = useLocation()
  const target = state?.from ?? '/orders'
  if (me.buyer) return <Navigate to={target} replace />
  const open = (next) => { setMode(next); setError(''); setForm((f) => ({ ...f, code: '', ...(next === 'reset' && { password: '', again: '' }) })) }
  const [label, path] = MODES[mode]
  const newPassword = ['register', 'reset'].includes(mode)
  const submit = (e) => {
    e.preventDefault()
    if (newPassword && form.password !== form.again) return setError('The two passwords do not match.')
    const { email, password, code } = form
    run('login', async () => {
      const r = await api(path, { email, password, code })
      if (r.codeSent) open(mode === 'forgot' ? 'reset' : 'confirm')
      else await reloadMe()
    })
  }
  const field = (name) => ({ value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }) })
  const tab = (key, text) => <button type="button" aria-pressed={mode === key} onClick={() => open(key)}>{text}</button>
  const link = (key, text) => <button type="button" className="text" onClick={() => open(key)}>{text}</button>
  return (
    <main className="login">
      <section className="login-side">
        <img className="drum" src="/drum.webp" alt="" />
        <p className="eyebrow">Mộc Lam Craft · Account</p>
        <h1>Vietnamese heritage, made by hand.</h1>
        <p>Log in to place an order. Your email is the only channel we use to contact you if a payment needs review or a refund.</p>
        <div className="note glass"><b>Our staff never ask for your seed phrase, private key, password or any code</b> – by email, Telegram or phone.</div>
        <img src="/lotus.svg" alt="" width="76" />
      </section>
      <section className="login-form">
        <div className="card">
          <div className="switch">{tab('login', 'Log in')}{tab('register', 'Sign up')}</div>
          {error ? <ErrorLine>{error}</ErrorLine> : mode === 'login' && state?.from && <Note tone="amber">{expired ? 'Your session expired. Log in again to continue.' : 'Please log in to continue.'} Your cart is kept in this browser.</Note>}
          {mode === 'confirm' && <p>We sent a 6-digit code to <b>{form.email}</b>. Enter it to finish. Check the spam folder too.</p>}
          {mode === 'forgot' && <p>Enter your account email. We will send you a code to set a new password.</p>}
          {mode === 'reset' && <p>If <b>{form.email}</b> has an account, a 6-digit code is on its way. Check the spam folder too.</p>}
          <form key={mode} onSubmit={submit}>
            {['login', 'register', 'forgot'].includes(mode) && <Field label="Email" type="email" autoComplete="email" {...field('email')} />}
            {['confirm', 'reset'].includes(mode) && <Field label="Verification code" inputMode="numeric" autoComplete="one-time-code" pattern="\s*\d{6}\s*" title="6 digits" autoFocus {...field('code')} />}
            {(mode === 'login' || newPassword) && <Field label={mode === 'reset' ? 'New password' : 'Password'} type="password" minLength={8} autoComplete={newPassword ? 'new-password' : 'current-password'} {...field('password')} />}
            {newPassword && <Field label="Confirm password" type="password" minLength={8} autoComplete="new-password" {...field('again')} />}
            {newPassword && <p className="hint">At least 8 characters. Do not reuse a password from another site.</p>}
            <button className="wide" disabled={busy}>{busy ? 'One moment…' : label}</button>
          </form>
          {mode === 'login' && config.emailCodes && <p className="center">{link('forgot', 'Forgot password?')}</p>}
          {mode === 'confirm' && <p className="center">{link('register', 'Change email or send a new code')}</p>}
          {mode === 'reset' && <p className="center">{link('forgot', 'Send a new code')}</p>}
          <p className="center"><Link to="/">Back to shop</Link></p>
        </div>
      </section>
    </main>
  )
}

export function Help() {
  const { config, me } = useStore()
  const [link, setLink] = useState(null)
  // Đã đăng nhập thì bot nhận ra khách và cho xem đơn của họ.
  useEffect(() => {
    if (me.buyer) api('/support-link').then((r) => setLink(r.url), () => {})
    else setLink(null)
  }, [me.buyer])
  const url = link ?? config.telegramUrl
  return (
    <main className="page cols-2">
      <section className="card">
        <h1>Help · Telegram</h1>
        <p>Our support bot answers questions about paying, late or wrong amounts and refunds, and shows the status of your orders. If it cannot solve your problem, it connects you to a person.</p>
        {url
          ? <div className="telegram">
              <div className="qr"><QRCodeSVG value={url} size={148} fgColor="#241812" title="Telegram QR code" /></div>
              <div><p>Scan the code, or open the chat on this device.</p><a className="button" href={url} target="_blank" rel="noreferrer">Message {telegramName(config.telegramUrl)}</a>
                <p className="hint">{me.buyer ? 'This link is yours only and works for one hour. Do not share it.' : <><Link to="/login" state={{ from: '/help' }}>Log in</Link> first if you want the bot to show your orders.</>}</p></div>
            </div>
          : <Note>Telegram support is not available right now. Please try again later.</Note>}
        <Note tone="green"><b>We never ask for your seed phrase, private key, password or OTP.</b> Refund addresses are only accepted on this site, after you log in.</Note>
      </section>
      <section className="card">
        <h2 className="label">What happens to your money</h2>
        <dl>
          <div className="row"><dt>Too low</dt><dd>No top-up. The full amount is refunded after {config.required} confirmations.</dd></div>
          <div className="row"><dt>Too high</dt><dd>The order goes ahead. Only the excess is refunded.</dd></div>
          <div className="row"><dt>Too late</dt><dd>Held for review. You choose to keep the order, cancel it or change the product.</dd></div>
          <div className="row"><dt>Network fee</dt><dd>Deducted from every refund.</dd></div>
        </dl>
      </section>
    </main>
  )
}
