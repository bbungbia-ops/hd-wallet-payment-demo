import { formatEther } from 'ethers'

const eth = (wei) => `${formatEther(wei)} ETH`
const time = (sec) => `${new Date(sec * 1000).toLocaleString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh' })} (UTC+7)`

const SAFETY = 'We never ask for your seed phrase, private key, password or OTP.'
const GAS = 'The network fee is deducted from the refund.'

// Nội dung dựng từ dữ liệu đơn nên bảng email_notifications không phải lưu lại phần chữ.
export function renderEmail(type, order, kase) {
  const id = `#${order.order_id}`
  const amount = kase ? eth(kase.amount_wei) : ''
  const next = `Open order ${id} on the Shop site to confirm your refund address.`
  switch (type) {
    case 'LATE_PAYMENT_NOTICE':
      return {
        subject: `Order ${id}: your payment arrived after the 15-minute deadline`,
        body: [`We received ${amount} for order ${id}, but the transaction reached a block after the deadline ${time(order.expires_at)}.`,
          'Contact us on the official Telegram channel and tell us whether to keep the order, cancel it or change the product. Until then the money is held for review.', SAFETY],
      }
    case 'UNDERPAID_NOTICE':
      return {
        subject: `Order ${id}: the amount received is too low`,
        body: [`The order needs ${eth(order.amount_eth_wei)} and we received ${amount}. The full amount will be refunded. Do not send a top-up.`, next, GAS, SAFETY],
      }
    case 'OVERPAID_NOTICE':
      return {
        subject: `Order ${id}: you paid ${amount} more than needed`,
        body: [`Your order goes ahead as usual. The excess of ${amount} will be refunded.`, next, GAS, SAFETY],
      }
    case 'REMINDER':
      return {
        subject: `Reminder: order ${id} is waiting for you`,
        body: [`We are holding ${amount} from order ${id} and need your answer to continue.`,
          kase?.status === 'AWAITING_CONTACT' ? 'Contact us on the official Telegram channel.' : next, SAFETY],
      }
    case 'REFUND_COMPLETED':
      return {
        subject: `Order ${id}: refund sent`,
        body: [`We sent ${eth(kase.refund_received_wei)} to ${kase.refund_address}. Network fee deducted: ${eth(kase.refund_gas_fee_wei)}.`,
          `Refund transaction: ${kase.refund_tx_hash}`],
      }
    case 'REFUND_NOT_POSSIBLE':
      return {
        subject: `Order ${id}: the refund is smaller than the network fee`,
        body: [`The amount of ${amount} is not larger than the network fee, so it cannot be sent on the chain. We will contact you to settle it another way.`, SAFETY],
      }
  }
}
