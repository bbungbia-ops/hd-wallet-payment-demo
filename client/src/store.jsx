import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { Navigate, useLocation } from 'react-router-dom'
import { api } from './api.js'
import { flyToCart, motionOn } from './motion.js'
import { Loading } from './ui.jsx'

const Store = createContext(null)
export const useStore = () => useContext(Store)

export const MAX_QUANTITY = 999 // mỗi món trong một đơn, khớp server/orders.js

const readCart = () => {
  try {
    const saved = JSON.parse(localStorage.getItem('cart') || '{}')
    return Object.fromEntries(Object.entries(saved).filter(([, q]) => Number.isInteger(q) && q > 0 && q <= MAX_QUANTITY))
  } catch { return {} }
}

export function StoreProvider({ children }) {
  const [saved, setCart] = useState(readCart) // giỏ chỉ lưu ở trình duyệt
  const [me, setMe] = useState(null)
  const [products, setProducts] = useState(null)
  const [config, setConfig] = useState(null)
  const [error, setError] = useState(null)
  const [expired, setExpired] = useState(false)
  const [wanted, setWanted] = useState(null) // món khách chưa đăng nhập vừa bấm thêm
  const [toast, say] = useState('')

  const load = async () => {
    setError(null)
    try {
      const [m, p, c] = await Promise.all([api('/me'), api('/products'), api('/config')])
      setMe(m); setProducts(p); setConfig(c)
    } catch (e) { setError(e) }
  }
  useEffect(() => { load() }, [])
  // Phiên hết hạn giữa chừng: đọc lại phiên để các trang cần đăng nhập tự chuyển về trang đăng nhập.
  useEffect(() => {
    const onExpired = () => { setExpired(true); api('/me').then(setMe, () => {}) }
    window.addEventListener('session-expired', onExpired)
    return () => window.removeEventListener('session-expired', onExpired)
  }, [])
  useEffect(() => { localStorage.setItem('cart', JSON.stringify(saved)) }, [saved])

  const value = useMemo(() => {
    const kept = (products ?? []).filter((p) => saved[p.product_id]).map((p) => ({ ...p, quantity: saved[p.product_id] }))
    // Khách chưa đăng nhập không có giỏ. Món chọn từ trước vẫn nằm trong trình duyệt (kept) và hiện lại khi đăng nhập.
    const cart = me?.buyer ? saved : {}
    const lines = me?.buyer ? kept : []
    const put = (id, n) => setCart((c) => ({ ...c, [id]: Math.min(MAX_QUANTITY, (c[id] ?? 0) + n) }))
    return {
      cart, setCart, me, expired, products, config, lines, kept, put, wanted, setWanted, toast, say,
      count: lines.reduce((n, l) => n + l.quantity, 0),
      total: lines.reduce((n, l) => n + l.quantity * l.price_usd_cents, 0),
      setQuantity: (id, q) => setCart((c) => {
        const next = { ...c, [id]: Math.min(MAX_QUANTITY, q) }
        if (!(next[id] > 0)) delete next[id]
        return next
      }),
      // Chưa đăng nhập thì hiện thông báo, với chính tấm ảnh vừa bấm bay vào đó.
      addToCart: (product, n, img) => {
        if (me.buyer) { put(product.product_id, n); flyToCart(img); return }
        const show = () => flushSync(() => setWanted({ product, quantity: n }))
        if (!img || !document.startViewTransition || !motionOn()) return show()
        img.style.viewTransitionName = 'product-photo'
        document.startViewTransition(() => { img.style.viewTransitionName = ''; show() }).ready.catch(() => {})
      },
      reloadMe: async () => { setMe(await api('/me')); setExpired(false) },
    }
  }, [saved, me, products, config, expired, wanted, toast])

  if (!me || !products || !config) return <main className="page"><Loading error={error} retry={load} /></main>
  return <Store.Provider value={value}>{children}</Store.Provider>
}

export function RequireMerchant({ children }) {
  const { me } = useStore()
  const { pathname } = useLocation()
  return me.merchant ? children : <Navigate to="/merchant/login" state={{ from: pathname }} replace />
}
