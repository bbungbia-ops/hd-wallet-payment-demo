import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { detailsOf } from './details.js'
import { usd } from './format.js'
import { flyToCart, useMorph, useMotion } from './motion.js'
import { useStore } from './store.jsx'

const STEP = 150 // kéo ngang bao nhiêu px thì sang món kế
// Vòng sản phẩm: người xem đứng giữa vòng, món ở giữa bước ra trước, hai bên cong về phía người xem.
export function Carousel() {
  const { products, cart, setQuantity } = useStore()
  const [motion] = useMotion()
  const open = useMorph()
  const [at, setAt] = useState(0)
  const [held, setHeld] = useState(false)
  const drag = useRef(null)
  const stage = useRef(null)
  const n = products.length
  const turn = (by) => setAt((i) => (i + by + n) % n)
  useEffect(() => {
    if (!motion || held || n < 2) return
    const timer = setInterval(() => { if (!document.hidden) turn(1) }, 4500)
    return () => clearInterval(timer)
  }, [motion, held, n, at])
  if (!n) return null
  const p = products[at]
  const info = detailsOf(p)
  const page = `/products/${p.product_id}`
  const photo = () => stage.current.querySelector('[data-off="0"] img')
  const down = (e) => { if (e.button === 0) drag.current = { x: e.clientX, moved: false } }
  const move = (e) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    if (Math.abs(dx) < STEP) return
    turn(dx < 0 ? 1 : -1)
    drag.current = { x: e.clientX, moved: true }
  }
  const up = () => setTimeout(() => { drag.current = null })
  const keys = (e) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (by) { e.preventDefault(); turn(by) }
  }
  return (
    <section className="ring" onPointerEnter={() => setHeld(true)} onPointerLeave={() => { setHeld(false); drag.current = null }} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)} aria-label="Browse pieces by village">
      <div className="ring-text" key={p.product_id}>
        <h2>{info?.village ?? p.name}</h2>
        {info && <p>{info.craft}, {info.place}</p>}
      </div>
      <div className="ring-stage" ref={stage} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {products.map((item, i) => {
          const off = ((i - at + n + Math.floor(n / 2)) % n) - Math.floor(n / 2)
          const pick = (e) => {
            if (drag.current?.moved) return
            if (off) setAt(i)
            else open(e, e.currentTarget.querySelector('img'), page)
          }
          return (
            <button type="button" key={item.product_id} className="ring-item" data-off={off} style={{ '--off': off, '--far': Math.abs(off) }} tabIndex={-1} aria-hidden="true" onClick={pick}>
              <img src={item.image_url} alt="" draggable="false" />
            </button>
          )
        })}
      </div>
      <div className="ring-buy">
        <button type="button" className="ghost round" aria-label="Previous piece" onClick={() => turn(-1)} onKeyDown={keys}>‹</button>
        <div>
          <strong>{p.name}</strong>
          <p><b>{usd(p.price_usd_cents)}</b> <Link to={page} onClick={(e) => open(e, photo(), page)}>View details</Link></p>
        </div>
        <button type="button" className="ghost round" aria-label="Next piece" onClick={() => turn(1)} onKeyDown={keys}>›</button>
      </div>
      <button type="button" onClick={() => { setQuantity(p.product_id, (cart[p.product_id] ?? 0) + 1); flyToCart(photo()) }}>{cart[p.product_id] ? `In cart: ${cart[p.product_id]}, add one more` : 'Add to cart'}</button>
    </section>
  )
}
