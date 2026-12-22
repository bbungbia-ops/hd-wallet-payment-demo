import { formatEther } from 'ethers'

export const usd = (cents) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
// Đủ 18 chữ số thập phân, không làm tròn.
export const ethFull = (wei) => {
  const [whole, frac = ''] = formatEther(wei).split('.')
  return `${whole}.${frac.padEnd(18, '0')}`
}
// Ô tổng quan: cắt xuống 6 chữ số, không làm tròn lên.
export const eth6 = (wei) => ethFull(wei).slice(0, -12)
export const short = (hash) => `${hash.slice(0, 6)}…${hash.slice(-4)}`
export const caseId = (id) => `C-${String(id).padStart(4, '0')}`
export const block = (n) => `#${Number(n).toLocaleString('en-US')}`
export const hms = (sec) => new Date(sec * 1000).toLocaleTimeString('en-GB')
export const dayTime = (sec) => new Date(sec * 1000).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).replace(',', '')
export const mmss = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`
export const zone = () => {
  const h = -new Date().getTimezoneOffset() / 60
  return `UTC${h < 0 ? '−' : '+'}${Math.abs(h)}`
}

// 12 trạng thái đơn, Bảng 7.12. Khách thấy tên dễ hiểu, người bán thấy mã gốc.
export const ORDER_STATUS = {
  PENDING_PAYMENT: 'Waiting for payment',
  RECEIVED: 'Payment detected',
  CONFIRMING: 'Confirming',
  OVERPAID: 'Overpaid – excess refund',
  UNDERPAID: 'Underpaid – full refund',
  EXPIRED: 'Expired',
  LATE_REVIEW: 'Late payment – review',
  LATE_CONFIRMING: 'Late – accepted, confirming',
  LATE_REFUND: 'Late – full refund',
  NEEDS_REVIEW: 'Needs review',
  COMPLETED: 'Completed',
  REFUNDED: 'Refunded',
}
// 8 trạng thái khoản, Bảng 7.14
export const CASE_STATUS = {
  AWAITING_CONTACT: 'Awaiting contact',
  AWAITING_REFUND_ADDRESS: 'Awaiting your address',
  AWAITING_BUYER_CONFIRMATION: 'Awaiting your address',
  AWAITING_MERCHANT_VERIFICATION: 'Awaiting Merchant verification',
  REFUND_IN_PROGRESS: 'Refund in progress',
  REFUNDED: 'Refunded',
  NEEDS_REVIEW: 'Case: needs review',
  LATE_ACCEPTED: 'Late payment accepted',
}
export const CASE_NAME = {
  UNDERPAID: 'underpayment', OVERPAID_EXCESS: 'overpayment', LATE_PAYMENT: 'late payment',
  BALANCE_MISMATCH: 'balance mismatch', EXTRA_PAYMENT: 'extra payment',
}
export const SOURCE = {
  METAMASK_SELF_CUSTODY: ['MetaMask or my own wallet', 'A wallet where you control the keys. If a refund is needed we will propose the sending address for you to confirm.', 'MetaMask / own wallet'],
  EXCHANGE: ['Exchange wallet', 'Withdrawal from an exchange. The sending address belongs to the exchange, so for any refund you must enter your personal wallet address.', 'an exchange'],
  OTHER: ['Other / not sure', 'You will enter a refund address if one is needed; the Merchant verifies it manually.', 'another source'],
}
export const LATE_CHOICE = {
  KEEP_ORDER: 'KEEP_ORDER – buy at the locked rate',
  CANCEL: 'CANCEL – full refund',
  CHANGE_PRODUCT: 'CHANGE_PRODUCT – full refund, then a new order',
}
export const BUYER_TURN = ['AWAITING_CONTACT', 'AWAITING_REFUND_ADDRESS', 'AWAITING_BUYER_CONFIRMATION']

export const telegramName = (url) => '@' + url.split('/').at(-1)
