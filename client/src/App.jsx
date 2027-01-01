import { useEffect, useLayoutEffect } from 'react'
import { Link, NavLink, Route, Routes, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom'
import { api } from './api.js'
import { LoginNotice, RequireBuyer, Toast } from './Account.jsx'
import { RequireMerchant, useStore } from './store.jsx'
import { telegramName } from './format.js'
import { MotionButton } from './ui.jsx'
import { Cart, Checkout, Help, Login, Product, Shop } from './pages/Shop.jsx'
import { Inbox, Orders, OrderPage, Pay } from './pages/Buyer.jsx'
import { Simulator } from './pages/Simulator.jsx'
import { CaseDetail, Cases, Dashboard, MerchantLogin, MerchantOrder, Transactions } from './pages/Merchant.jsx'

const Brand = ({ merchant }) => (
  <Link to={merchant ? '/merchant' : '/'} className="brand">
    <img src="/favicon.svg" alt="" width="40" height="40" />
    <span><b>MỘC LAM</b><small>{merchant ? 'Merchant console' : 'VIETNAMESE CRAFT'}</small></span>
  </Link>
)

function Search() {
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  return (
    <input type="search" className="search" aria-label="Search handicrafts" placeholder="Search handicrafts…"
      value={pathname === '/' ? params.get('q') ?? '' : ''}
      onChange={(e) => navigate(e.target.value ? `/?q=${encodeURIComponent(e.target.value)}` : '/', { replace: pathname === '/' })} />
  )
}

function Header({ merchant }) {
  const { me, count, reloadMe, say } = useStore()
  const navigate = useNavigate()
  const logout = async () => {
    await api(merchant ? '/merchant/logout' : '/logout', {}).catch(() => {})
    await reloadMe()
    navigate(merchant ? '/merchant/login' : '/')
    if (!merchant) say('You are logged out. Your cart is kept in this browser.')
  }
  return (
    <header className="top">
      <div className="bar">
        <Brand merchant={merchant} />
        <nav aria-label="Main">
          {merchant ? me.merchant && <>
            <NavLink to="/merchant" end>Dashboard</NavLink>
            <NavLink to="/merchant/transactions">Transactions</NavLink>
            <NavLink to="/merchant/cases">Exception cases</NavLink>
            <NavLink to="/merchant/simulator">Simulator</NavLink>
          </> : <>
            <NavLink to="/" end>Shop</NavLink>
            <NavLink to="/orders">My orders</NavLink>
            <NavLink to="/help">Help · Telegram</NavLink>
          </>}
        </nav>
        {!merchant && <Search />}
        <div className="who">
          {merchant
            ? me.merchant
              ? <><span>{me.merchant}</span><button type="button" className="text gold" onClick={logout}>Log out</button></>
              : <span>Not signed in</span>
            : <>
                {me.buyer
                  ? <><Link to="/inbox" title="Emails sent to you">{me.buyer}</Link><button type="button" className="text gold" onClick={logout}>Log out</button></>
                  : <Link to="/login">Log in</Link>}
                <Link to="/cart" className="cart-link">Cart{me.buyer && <> (<span key={count} className="bump">{count}</span>)</>}</Link>
              </>}
        </div>
      </div>
    </header>
  )
}

function Footer({ merchant }) {
  const { config } = useStore()
  if (merchant) return (
    <footer className="foot">
      <div className="foot-in slim"><p>Hardhat Local, chain ID {config.chainId}. <strong>Staff never ask for seed phrase, private key or OTP.</strong></p><Link to="/">Open the shop</Link><MotionButton /></div>
    </footer>
  )
  return (
    <footer className="foot">
      <div className="foot-in">
        <div><Brand /><p>Vietnamese handicrafts with ETH checkout.</p></div>
        <div><h2>Pages</h2><Link to="/">Shop</Link><Link to="/orders">My orders</Link><Link to="/inbox">Emails</Link><Link to="/help">Help</Link></div>
        <div><h2>Official support</h2><p>{config.telegramUrl ? <>Telegram support: <a href={config.telegramUrl} target="_blank" rel="noreferrer">{telegramName(config.telegramUrl)}</a></> : 'Telegram contact listed on this site only.'}</p><p><strong>Staff never ask for seed phrase, private key or OTP.</strong></p></div>
        <div><h2>Network</h2><p>Hardhat Local, chain ID {config.chainId}</p><p>Payments run on this network only. Do not send ETH from Ethereum mainnet.</p><MotionButton /></div>
      </div>
      <p className="legal">© 2026 Mộc Lam Craft · Crypto Payment Gateway with a Dynamic HD Wallet · Group 2, Topic 1<br />Photos: Bình Giang (Wikimedia Commons); Sứ Bát Tràng, Nhi Huynh, Arezu Sajadi, Mahmoud Atashi, Tahir Xəlfəquliyev, Teguh Sugi, mohamed Zekry, Đậu Photograph (Pexels); Unsplash</p>
    </footer>
  )
}

const TITLES = [
  [/^\/$/, 'Vietnamese handicrafts'], [/^\/help/, 'Help'], [/^\/cart/, 'Your cart'], [/^\/login/, 'Log in'], [/^\/checkout/, 'Checkout'],
  [/^\/orders\/(\d+)\/pay/, 'Pay for order #$1'], [/^\/orders\/(\d+)/, 'Order #$1'], [/^\/orders/, 'My orders'], [/^\/inbox/, 'Emails'],
  [/^\/merchant\/login/, 'Merchant sign in'], [/^\/merchant\/orders\/(\d+)/, 'Order #$1 · Merchant'], [/^\/merchant\/transactions/, 'Transactions'],
  [/^\/merchant\/cases\/\d+/, 'Exception case'], [/^\/merchant\/cases/, 'Exception cases'], [/^\/merchant\/simulator/, 'Simulator'], [/^\/merchant/, 'Dashboard'],
]
const pageTitle = (pathname, products) => {
  const product = products.find((p) => pathname === `/products/${p.product_id}`)
  if (product) return product.name
  const [pattern, text] = TITLES.find(([re]) => re.test(pathname)) ?? []
  return text ? pathname.match(pattern)[0].replace(pattern, text) : 'Page not found'
}

const NotFound = () => <main className="page"><section className="card"><h1>Page not found</h1><p><Link to="/">Back to shop</Link></p></section></main>

export default function App() {
  const { pathname, hash } = useLocation()
  const how = useNavigationType()
  const { products } = useStore()
  useEffect(() => { document.title = `${pageTitle(pathname, products)} · Mộc Lam` }, [pathname, products])
  // Bấm nút quay lại của trình duyệt thì để trình duyệt trả về đúng chỗ đang xem.
  useEffect(() => {
    if (how === 'POP') return
    const target = hash && document.getElementById(hash.slice(1))
    if (target) target.scrollIntoView({ behavior: 'instant' })
    else window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname])
  const buyer = (page, title, why) => <RequireBuyer title={title} why={why}>{page}</RequireBuyer>
  const order = ['Log in to open this order', 'Only the account that placed an order can see it.']
  const merchant = (page) => <RequireMerchant>{page}</RequireMerchant>
  const staff = pathname.startsWith('/merchant')
  const login = pathname === '/login'
  useLayoutEffect(() => { document.documentElement.classList.toggle('merchant', staff) }, [staff])
  return <>
    {!login && <Header merchant={staff} />}
    <Routes>
      <Route path="/" element={<Shop />} />
      <Route path="/products/:id" element={<Product />} />
      <Route path="/help" element={<Help />} />
      <Route path="/cart" element={buyer(<Cart />, 'Log in to see your cart', 'Your cart, payments and refunds belong to your account.')} />
      <Route path="/login" element={<Login />} />
      <Route path="/checkout" element={buyer(<Checkout />, 'Log in to check out', 'Each order gets its own payment address, and any refund goes back to the account that placed it.')} />
      <Route path="/orders" element={buyer(<Orders />, 'Log in to see your orders', 'Payment status, confirmations and refunds are shown only to the account that placed the order.')} />
      <Route path="/orders/:id" element={buyer(<OrderPage />, ...order)} />
      <Route path="/orders/:id/status" element={buyer(<OrderPage />, ...order)} />
      <Route path="/orders/:id/pay" element={buyer(<Pay />, ...order)} />
      <Route path="/inbox" element={buyer(<Inbox />, 'Log in to read your emails', 'Payment and refund notices sent to your address also appear here.')} />
      <Route path="/merchant/login" element={<MerchantLogin />} />
      <Route path="/merchant" element={merchant(<Dashboard />)} />
      <Route path="/merchant/orders/:id" element={merchant(<MerchantOrder />)} />
      <Route path="/merchant/transactions" element={merchant(<Transactions />)} />
      <Route path="/merchant/cases" element={merchant(<Cases />)} />
      <Route path="/merchant/cases/:id" element={merchant(<CaseDetail />)} />
      <Route path="/merchant/simulator" element={merchant(<Simulator />)} />
      <Route path="*" element={<NotFound />} />
    </Routes>
    {!login && <Footer merchant={staff} />}
    <LoginNotice />
    <Toast />
  </>
}
