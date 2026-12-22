import { useEffect } from 'react'
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { api } from './api.js'
import { RequireBuyer, RequireMerchant, useStore } from './store.jsx'
import { Weave } from './ui.jsx'
import { Cart, Checkout, Login, Shop } from './pages/Shop.jsx'
import { Inbox, Orders, OrderStatus, Pay } from './pages/Buyer.jsx'
import { CaseDetail, Cases, Dashboard, Transactions } from './pages/Merchant.jsx'

function Header() {
  const { me, count, reloadMe } = useStore()
  const navigate = useNavigate()
  const merchant = useLocation().pathname.startsWith('/merchant')
  const logout = async () => {
    await api(merchant ? '/merchant/logout' : '/logout', {}).catch(() => {})
    await reloadMe()
    navigate(merchant ? '/merchant/dang-nhap' : '/')
  }
  return (
    <header className={merchant ? 'top merchant' : 'top'}>
      <div className="bar">
        <Link to={merchant ? '/merchant' : '/'} className="brand">Mộc Lam{merchant && <span> quản lý</span>}</Link>
        <nav aria-label="Chính">
          {merchant ? me.merchant && <>
            <NavLink to="/merchant" end>Tổng quan</NavLink>
            <NavLink to="/merchant/giao-dich">Giao dịch</NavLink>
            <NavLink to="/merchant/khoan">Khoản cần xử lý</NavLink>
          </> : <>
            <NavLink to="/" end>Cửa hàng</NavLink>
            <NavLink to="/gio-hang">Giỏ hàng{count > 0 && ` (${count})`}</NavLink>
            {me.buyer && <NavLink to="/don">Đơn của tôi</NavLink>}
            {me.buyer && <NavLink to="/thu">Hộp thư</NavLink>}
          </>}
        </nav>
        <div className="who">
          {(merchant ? me.merchant : me.buyer)
            ? <><span title={merchant ? me.merchant : me.buyer}>{merchant ? me.merchant : me.buyer}</span><button type="button" className="plain" onClick={logout}>Đăng xuất</button></>
            : !merchant && <NavLink to="/dang-nhap">Đăng nhập</NavLink>}
          <Link to={merchant ? '/' : '/merchant'}>{merchant ? 'Về cửa hàng' : 'Trang người bán'}</Link>
        </div>
      </div>
      <Weave done={120} total={120} />
    </header>
  )
}

const NotFound = () => <main className="page narrow"><h1>Không có trang này</h1><p><Link to="/">Về cửa hàng</Link></p></main>

export default function App() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  const buyer = (page) => <RequireBuyer>{page}</RequireBuyer>
  const merchant = (page) => <RequireMerchant>{page}</RequireMerchant>
  return <>
    <Header />
    <Routes>
      <Route path="/" element={<Shop />} />
      <Route path="/gio-hang" element={<Cart />} />
      <Route path="/dang-nhap" element={<Login key="buyer" role="buyer" />} />
      <Route path="/xac-nhan" element={buyer(<Checkout />)} />
      <Route path="/don" element={buyer(<Orders />)} />
      <Route path="/don/:id" element={buyer(<OrderStatus />)} />
      <Route path="/don/:id/thanh-toan" element={buyer(<Pay />)} />
      <Route path="/thu" element={buyer(<Inbox />)} />
      <Route path="/merchant/dang-nhap" element={<Login key="merchant" role="merchant" />} />
      <Route path="/merchant" element={merchant(<Dashboard />)} />
      <Route path="/merchant/giao-dich" element={merchant(<Transactions />)} />
      <Route path="/merchant/khoan" element={merchant(<Cases />)} />
      <Route path="/merchant/khoan/:id" element={merchant(<CaseDetail />)} />
      <Route path="*" element={<NotFound />} />
    </Routes>
    <footer className="foot">
      <p>Crypto Payment Gateway with a Dynamic HD Wallet. Bản demo của Nhóm 2, đề tài 1: cổng thanh toán ETH và ví HD. Mạng thử Hardhat, ETH không có giá trị thật, dữ liệu xóa khi máy chủ khởi động lại.</p>
    </footer>
  </>
}
