import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { api, useAction } from '../api.js'
import { SOURCE, usd } from '../format.js'
import { useStore } from '../store.jsx'
import { ErrorLine, Weave } from '../ui.jsx'

export function Shop() {
  const { products, cart, setQuantity, config } = useStore()
  return (
    <main>
      <section className="hero">
        <div className="hero-text">
          <h1>Đồ thủ công từ tám làng nghề Việt, trả bằng ETH</h1>
          <p>Giá niêm yết bằng USD và được quy ra ETH lúc bạn đặt. Tiền đi thẳng từ ví của bạn tới Shop.</p>
          <ul className="facts">
            <li><strong>{config.windowSec / 60} phút</strong> giữ nguyên tỷ giá cho mỗi đơn</li>
            <li><strong>Một địa chỉ</strong> nhận tiền riêng cho từng đơn</li>
            <li><strong>{config.required} block</strong> xác nhận trước khi đơn hoàn tất</li>
          </ul>
        </div>
        <div className="hero-cloth"><Weave done={30} total={30} /><Weave done={30} total={30} /><Weave done={30} total={30} /></div>
      </section>
      <section className="page" aria-labelledby="hang">
        <h2 id="hang">Hàng đang bán</h2>
        <ul className="products">
          {products.map((p) => (
            <li key={p.product_id}>
              <img src={p.image_url} alt="" width="320" height="260" loading="lazy" />
              <h3>{p.name}</h3>
              <p>{p.description}</p>
              <div className="buy">
                <strong>{usd(p.price_usd_cents)}</strong>
                <button type="button" onClick={() => setQuantity(p.product_id, (cart[p.product_id] ?? 0) + 1)}>
                  {cart[p.product_id] ? `Thêm nữa (đã có ${cart[p.product_id]})` : 'Thêm vào giỏ'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}

const Lines = ({ lines, edit }) => (
  <ul className="lines">
    {lines.map((l) => (
      <li key={l.product_id}>
        <img src={l.image_url} alt="" width="72" height="58" />
        <div><strong>{l.name}</strong><span>{usd(l.price_usd_cents)} mỗi chiếc</span></div>
        {edit
          ? <div className="stepper">
              <button type="button" aria-label={`Bớt ${l.name}`} onClick={() => edit(l.product_id, l.quantity - 1)}>−</button>
              <output>{l.quantity}</output>
              <button type="button" aria-label={`Thêm ${l.name}`} disabled={l.quantity >= 99} onClick={() => edit(l.product_id, l.quantity + 1)}>+</button>
            </div>
          : <span>{l.quantity} chiếc</span>}
        <strong className="money">{usd(l.price_usd_cents * l.quantity)}</strong>
      </li>
    ))}
  </ul>
)
const EmptyCart = () => <main className="page narrow"><h1>Giỏ hàng đang trống</h1><p>Chọn vài món ở cửa hàng rồi quay lại đây.</p><Link className="button" to="/">Xem hàng</Link></main>

export function Cart() {
  const { lines, total, setQuantity } = useStore()
  if (!lines.length) return <EmptyCart />
  return (
    <main className="page narrow">
      <h1>Giỏ hàng</h1>
      <Lines lines={lines} edit={setQuantity} />
      <p className="total"><span>Tổng cộng</span><strong>{usd(total)}</strong></p>
      <p className="hint">Số ETH được tính ở bước sau, theo tỷ giá tại lúc bạn tạo đơn.</p>
      <Link className="button wide" to="/xac-nhan">Đặt hàng</Link>
    </main>
  )
}

export function Checkout() {
  const { lines, total, config, setCart, me } = useStore()
  const [source, setSource] = useState('METAMASK_SELF_CUSTODY')
  const { busy, error, run } = useAction()
  const navigate = useNavigate()
  if (!lines.length) return <EmptyCart />
  const submit = (e) => {
    e.preventDefault()
    run('create', async () => {
      const { orderId } = await api('/orders', { sourceType: source, items: lines.map((l) => ({ productId: l.product_id, quantity: l.quantity })) })
      navigate(`/don/${orderId}/thanh-toan`)
      setCart({})
    })
  }
  return (
    <main className="page narrow">
      <h1>Xác nhận đơn</h1>
      <Lines lines={lines} />
      <p className="total"><span>Tổng cộng</span><strong>{usd(total)}</strong></p>
      <form onSubmit={submit}>
        <fieldset className="choices">
          <legend>Bạn sẽ trả từ đâu?</legend>
          {Object.entries(SOURCE).map(([code, [label, help]]) => (
            <label key={code}>
              <input type="radio" name="source" value={code} checked={source === code} onChange={() => setSource(code)} />
              <span><strong>{label}</strong><small>{help}</small></span>
            </label>
          ))}
        </fieldset>
        <h2>Quy tắc thanh toán</h2>
        <ul className="rules">
          <li>Bạn có {config.windowSec / 60} phút kể từ lúc tạo đơn. Hạn được xét theo giờ của block chứa giao dịch.</li>
          <li>Quét mã QR chưa phải là đã trả tiền.</li>
          <li>Trả thiếu thì Shop hoàn lại toàn bộ, không nhận gửi bù. Trả dư thì hoàn phần dư.</li>
          <li>Phí gas của giao dịch hoàn được trừ vào số tiền hoàn.</li>
        </ul>
        <p className="hint">Shop sẽ báo qua {me.buyer} nếu đơn cần xử lý thêm.</p>
        <ErrorLine>{error}</ErrorLine>
        <button className="wide" disabled={busy}>{busy ? 'Đang tạo đơn…' : 'Tạo đơn và thanh toán'}</button>
      </form>
    </main>
  )
}

export function Login({ role }) {
  const merchant = role === 'merchant'
  const { config, reloadMe } = useStore()
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ email: '', password: '' })
  const { busy, error, setError, run } = useAction()
  const navigate = useNavigate()
  const { state } = useLocation()
  const demo = merchant ? config.demoMerchant : config.demoBuyer
  const signup = mode === 'register'
  const send = (path, body) => run('login', async () => {
    await api(path, body)
    await reloadMe()
    navigate(state?.from ?? (merchant ? '/merchant' : '/don'), { replace: true })
  })
  const submit = (e) => { e.preventDefault(); send(merchant ? '/merchant/login' : signup ? '/register' : '/login', form) }
  const field = (name) => ({ value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }) })
  return (
    <main className="page form-page">
      <h1>{merchant ? 'Đăng nhập người bán' : signup ? 'Tạo tài khoản Shop' : 'Đăng nhập'}</h1>
      {!merchant && state?.from && <p className="hint">Đăng nhập để đơn gắn với email của bạn. Giỏ hàng vẫn được giữ.</p>}
      <form onSubmit={submit}>
        <label>Email<input type="email" autoComplete="email" required {...field('email')} /></label>
        <label>Mật khẩu<input type="password" autoComplete={signup ? 'new-password' : 'current-password'} required minLength={8} {...field('password')} /></label>
        {signup && <p className="hint">Từ 8 ký tự. Đây là trang demo, đừng dùng mật khẩu thật của bạn.</p>}
        <ErrorLine>{error}</ErrorLine>
        <button className="wide" disabled={busy}>{busy ? 'Đang xử lý…' : signup ? 'Tạo tài khoản' : 'Đăng nhập'}</button>
      </form>
      {demo && !signup && (
        <button type="button" className="wide second" disabled={busy} onClick={() => send(merchant ? '/merchant/login' : '/login', demo)}>
          Vào bằng tài khoản demo ({demo.email})
        </button>
      )}
      {!merchant && (
        <button type="button" className="plain" onClick={() => { setMode(signup ? 'login' : 'register'); setError('') }}>
          {signup ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Tạo mới'}
        </button>
      )}
    </main>
  )
}
