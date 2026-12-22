import { formatEther } from 'ethers'

const eth = (wei) => `${formatEther(wei)} ETH`
const time = (sec) => new Date(sec * 1000).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })

const SAFETY = 'Shop không bao giờ hỏi seed phrase, private key, mật khẩu hay OTP.'
const GAS = 'Phí gas của giao dịch hoàn được trừ vào số tiền hoàn.'

// Nội dung dựng từ dữ liệu đơn nên bảng email_notifications không phải lưu lại phần chữ.
export function renderEmail(type, order, kase) {
  const id = `#${order.order_id}`
  const amount = kase ? eth(kase.amount_wei) : ''
  const next = `Mở đơn ${id} trên trang Shop để xác nhận địa chỉ nhận hoàn.`
  switch (type) {
    case 'LATE_PAYMENT_NOTICE':
      return {
        subject: `Đơn ${id}: Shop nhận được tiền sau hạn 15 phút`,
        body: [`Shop đã nhận ${amount} cho đơn ${id}, nhưng giao dịch vào block sau hạn ${time(order.expires_at)}.`,
          'Hãy liên hệ Telegram của Shop và cho biết bạn muốn mua tiếp, hủy đơn, hay đổi sản phẩm. Trước khi có câu trả lời, khoản tiền được giữ chờ đối soát.', SAFETY],
      }
    case 'UNDERPAID_NOTICE':
      return {
        subject: `Đơn ${id}: số tiền nhận được còn thiếu`,
        body: [`Đơn cần ${eth(order.amount_eth_wei)}, Shop nhận được ${amount}. Shop hoàn lại toàn bộ số này, bạn đừng gửi bù.`, next, GAS, SAFETY],
      }
    case 'OVERPAID_NOTICE':
      return {
        subject: `Đơn ${id}: bạn đã trả dư ${amount}`,
        body: [`Phần đúng giá trị đơn vẫn được xử lý bình thường. Phần dư ${amount} sẽ được hoàn lại.`, next, GAS, SAFETY],
      }
    case 'REMINDER':
      return {
        subject: `Nhắc lại: đơn ${id} đang chờ bạn`,
        body: [`Shop đang giữ ${amount} của đơn ${id} và cần bạn phản hồi để xử lý tiếp.`,
          kase?.status === 'AWAITING_CONTACT' ? 'Hãy liên hệ Telegram của Shop.' : next, SAFETY],
      }
    case 'REFUND_COMPLETED':
      return {
        subject: `Đơn ${id}: đã hoàn tiền`,
        body: [`Shop đã gửi ${eth(kase.refund_received_wei)} về ${kase.refund_address}. Phí gas đã trừ: ${eth(kase.refund_gas_fee_wei)}.`,
          `Mã giao dịch hoàn: ${kase.refund_tx_hash}`],
      }
    case 'REFUND_NOT_POSSIBLE':
      return {
        subject: `Đơn ${id}: khoản hoàn nhỏ hơn phí gas`,
        body: [`Khoản ${amount} không lớn hơn phí gas nên chưa thể gửi hoàn trên chuỗi. Shop sẽ liên hệ để xử lý theo cách khác.`, SAFETY],
      }
  }
}
