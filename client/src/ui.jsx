import { useEffect, useState } from 'react'
import { short } from './format.js'

const ROWS = 9
const PERIOD = 10

// Hoa văn quả trám của thổ cẩm: màu mỗi mũi dệt tính theo khoảng cách tới tâm hình.
function thread(col, row) {
  const d = Math.abs((col % PERIOD) - 4.5) + Math.abs(row - 4)
  if (row === 0 || row === ROWS - 1) return col % 2 ? 'var(--turmeric)' : 'var(--indigo)'
  if (d < 1) return 'var(--turmeric)'
  if (d < 2) return 'var(--indigo)'
  if (d < 4) return 'var(--magenta)'
  if (d < 5) return 'var(--turmeric)'
  if (d < 6) return 'var(--leaf)'
  return 'var(--indigo)'
}

// Mỗi block xác nhận dệt thêm một hàng sợi. Đủ ngưỡng thì tấm vải xong; reorg thì vải bị gỡ ra.
export function Weave({ done, total, label }) {
  const cells = []
  for (let c = 0; c < Math.min(done, total); c++) {
    for (let r = 0; r < ROWS; r++) cells.push(<rect key={`${c}.${r}`} x={c + 0.04} y={r + 0.04} width="0.92" height="0.92" fill={thread(c, r)} />)
  }
  const aria = label
    ? { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': Math.min(done, total), 'aria-label': label }
    : { 'aria-hidden': true }
  return (
    <svg className="weave" viewBox={`0 0 ${total} ${ROWS}`} preserveAspectRatio="none" {...aria}>
      {Array.from({ length: ROWS }, (_, r) => <line key={r} x1="0" x2={total} y1={r + 0.5} y2={r + 0.5} className="warp" />)}
      {cells}
    </svg>
  )
}

export const Badge = ({ map, code }) => {
  const [label, tone] = map[code] ?? [code, 'off']
  return <span className={`badge ${tone}`}>{label}</span>
}

export function Copy({ value, children, label = 'Sao chép' }) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(false), 1500)
    return () => clearTimeout(t)
  }, [done])
  return (
    <span className="copy">
      <code title={value}>{children ?? value}</code>
      <button type="button" className="mini" aria-label={`${label} ${value}`}
        onClick={() => navigator.clipboard.writeText(value).then(() => setDone(true), () => {})}>
        {done ? 'Đã chép' : 'Chép'}
      </button>
    </span>
  )
}
export const Hash = ({ value }) => <Copy value={value}>{short(value)}</Copy>
export const Note = ({ tone = 'info', children, ...rest }) => <div className={`note ${tone}`} {...rest}>{children}</div>
export const ErrorLine = ({ children }) => (children ? <p className="error" role="alert">{children}</p> : null)
export const Row = ({ label, children }) => <div className="row"><dt>{label}</dt><dd>{children}</dd></div>

export function Loading({ error, retry }) {
  if (!error) return <p className="loading" role="status">Đang tải…</p>
  return (
    <Note tone="bad">
      <p>{error.message}</p>
      {retry && <button type="button" onClick={retry}>Thử lại</button>}
    </Note>
  )
}
export const Updated = ({ at, error, seconds }) => (
  <p className="updated" role="status">
    {error ? `Mất kết nối, đang giữ số liệu cũ. ` : ''}
    {at ? `Cập nhật lúc ${new Date(at).toLocaleTimeString('vi-VN')}` : ''}{seconds ? `, tự hỏi lại mỗi ${seconds} giây.` : '.'}
  </p>
)
