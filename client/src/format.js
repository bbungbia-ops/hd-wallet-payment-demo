import { formatEther } from 'ethers'

export const usd = (cents) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
// Đủ 18 chữ số thập phân, không làm tròn.
export const ethFull = (wei) => {
  const [whole, frac = ''] = formatEther(wei).split('.')
  return `${whole}.${frac.padEnd(18, '0')}`
}
export const eth = (wei) => `${formatEther(wei).replace(/\.0$/, '')} ETH`
export const ethShort = (wei) => {
  const value = Number(formatEther(wei))
  return `${value !== 0 && Math.abs(value) < 0.000001 ? '<0.000001' : value.toLocaleString('en-US', { maximumFractionDigits: 6 })} ETH`
}
export const short = (hash) => `${hash.slice(0, 8)}…${hash.slice(-6)}`
export const clock = (sec) => new Date(sec * 1000).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit' })

// 12 trạng thái đơn, Bảng 7.12
export const ORDER_STATUS = {
  PENDING_PAYMENT: ['Chờ thanh toán', 'wait'],
  RECEIVED: ['Đã nhận', 'move'],
  CONFIRMING: ['Đang xác nhận', 'move'],
  OVERPAID: ['Thừa tiền, chờ hoàn phần dư', 'warn'],
  UNDERPAID: ['Thiếu tiền, chờ hoàn tiền', 'warn'],
  EXPIRED: ['Hết hạn', 'off'],
  LATE_REVIEW: ['Thanh toán muộn, chờ đối soát', 'warn'],
  LATE_CONFIRMING: ['Thanh toán muộn, đang xác nhận', 'move'],
  LATE_REFUND: ['Thanh toán muộn, chờ hoàn tiền', 'warn'],
  NEEDS_REVIEW: ['Cần đối soát', 'bad'],
  COMPLETED: ['Hoàn tất', 'good'],
  REFUNDED: ['Đã hoàn tiền', 'good'],
}
// 8 trạng thái khoản, Bảng 7.14
export const CASE_STATUS = {
  AWAITING_CONTACT: ['Chờ khách liên hệ Telegram', 'wait'],
  AWAITING_REFUND_ADDRESS: ['Chờ khách điền địa chỉ hoàn', 'wait'],
  AWAITING_BUYER_CONFIRMATION: ['Chờ khách xác nhận địa chỉ hoàn', 'wait'],
  AWAITING_MERCHANT_VERIFICATION: ['Chờ Shop xác minh địa chỉ', 'warn'],
  REFUND_IN_PROGRESS: ['Đang xử lý hoàn tiền', 'move'],
  REFUNDED: ['Đã hoàn tiền', 'good'],
  NEEDS_REVIEW: ['Cần đối soát', 'bad'],
  LATE_ACCEPTED: ['Đã chấp nhận trả muộn', 'good'],
}
export const CASE_TYPE = {
  UNDERPAID: 'Trả thiếu', OVERPAID_EXCESS: 'Phần trả dư', LATE_PAYMENT: 'Trả muộn',
  BALANCE_MISMATCH: 'Lệch số dư', EXTRA_PAYMENT: 'Tiền đến thêm',
}
export const SOURCE = {
  METAMASK_SELF_CUSTODY: ['MetaMask hoặc ví tự quản lý', 'Bạn giữ khóa của ví. Nếu phải hoàn tiền, Shop đề xuất chính địa chỉ đã gửi.'],
  EXCHANGE: ['Ví trên sàn giao dịch', 'Binance, OKX… Nếu phải hoàn tiền, bạn sẽ điền địa chỉ ví cá nhân.'],
  OTHER: ['Nguồn khác', 'Không chắc thì chọn mục này. Khi hoàn tiền, bạn sẽ điền địa chỉ nhận.'],
}
export const LATE_CHOICE = { KEEP_ORDER: 'Vẫn mua sản phẩm cũ', CANCEL: 'Không mua nữa', CHANGE_PRODUCT: 'Đổi sang sản phẩm khác' }
export const TX_STATUS = { CONFIRMING: ['Đang xác nhận', 'move'], CONFIRMED: ['Đủ an toàn', 'good'], DROPPED: ['Mất do reorg', 'bad'] }
