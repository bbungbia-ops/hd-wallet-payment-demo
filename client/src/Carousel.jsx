import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { detailsOf } from './details.js'
import { useMorph, useMotion } from './motion.js'
import { useStore } from './store.jsx'

const STEP = 150 // kéo ngang bao nhiêu px thì sang làng kế
// Vòng làng nghề, để giới thiệu chứ không bán: giá và nút mua chỉ có ở lưới sản phẩm.
// Người xem đứng giữa vòng, làng ở giữa bước ra trước, hai bên cong về phía người xem.
export function Carousel() {
  const { products } = useStore()
  const [motion] = useMotion()
  const open = useMorph()
  const [at, setAt] = useState(0)
  const [held, setHeld] = useState(false)
  const drag = useRef(null)
  const stage = useRef(null)
  // Mỗi làng một món đại diện: món đầu tiên của làng trong danh sách.
  const villages = products.map((product) => ({ ...detailsOf(product), product })).filter((v, i, all) => v.village && all.findIndex((o) => o.village === v.village) === i)
  const n = villages.length
  const turn = (by) => setAt((i) => (i + by + n) % n)
  useEffect(() => {
    if (!motion || held || n < 2) return
    const timer = setInterval(() => { if (!document.hidden) turn(1) }, 4500)
    return () => clearInterval(timer)
  }, [motion, held, n, at])
  if (!n) return null
  const village = villages[at]
  const p = village.product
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
    <section className="ring" onPointerEnter={() => setHeld(true)} onPointerLeave={() => { setHeld(false); drag.current = null }} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)} aria-labelledby="villages">
      <h2 id="villages">Meet the villages</h2>
      <div className="ring-stage" ref={stage} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {villages.map((item, i) => {
          const off = ((i - at + n + Math.floor(n / 2)) % n) - Math.floor(n / 2)
          const pick = (e) => {
            if (drag.current?.moved) return
            if (off) setAt(i)
            else open(e, e.currentTarget.querySelector('img'), page)
          }
          return (
            <button type="button" key={item.village} className="ring-item" data-off={off} style={{ '--off': off, '--far': Math.abs(off) }} tabIndex={-1} aria-hidden="true" onClick={pick}>
              <img src={item.product.image_url} alt="" draggable="false" />
            </button>
          )
        })}
      </div>
      <div className="ring-story">
        <button type="button" className="ghost round" aria-label="Previous village" onClick={() => turn(-1)} onKeyDown={keys}>‹</button>
        <div key={village.village}>
          <h3>{village.village}</h3>
          <p className="ring-craft">{village.craft}, {village.place}</p>
          <p>{village.note}</p>
          <p>{p.name}. <Link to={page} aria-label={`View details of ${p.name}`} onClick={(e) => open(e, photo(), page)}>View details</Link></p>
        </div>
        <button type="button" className="ghost round" aria-label="Next village" onClick={() => turn(1)} onKeyDown={keys}>›</button>
      </div>
    </section>
  )
}
