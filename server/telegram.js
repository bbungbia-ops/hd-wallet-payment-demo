import { formatEther } from 'ethers'

const CASES = {
  UNDERPAID: 'trả thiếu, cần hoàn toàn bộ',
  OVERPAID_EXCESS: 'trả dư, cần hoàn phần dư',
  LATE_PAYMENT: 'trả muộn, cần hỏi khách muốn xử lý thế nào',
  EXTRA_PAYMENT: 'có thêm tiền gửi đến sau, cần hoàn',
  BALANCE_MISMATCH: 'có tiền đến qua hợp đồng, cần kiểm tra bằng tay',
}
export const paidText = (order) =>
  `✅ Đơn #${order.order_id} đã thanh toán xong\n${formatEther(order.amount_eth_wei)} ETH ($${(order.total_usd_cents / 100).toFixed(2)})`
export const caseText = (order, type, wei) =>
  `⚠️ Đơn #${order.order_id}: ${CASES[type]}\nSố tiền: ${formatEther(wei)} ETH\nXem ở trang người bán, mục Exception cases.`

// Bot báo tin cho chủ shop. Không có token thì không làm gì, và lỗi Telegram không ảnh hưởng tới đơn hàng.
export function createTelegram({ telegramBotToken: token, telegramChatId: chatId, telegramGapMs = 1100, fetchImpl = fetch }) {
  const stop = new AbortController()
  const queue = []
  let sending = null

  async function call(method, body, timeoutMs = 10_000) {
    const response = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.any([stop.signal, AbortSignal.timeout(timeoutMs)]),
    })
    const result = await response.json()
    if (!result.ok) throw new Error(`${result.error_code} ${result.description}`)
    return result.result
  }
  const pause = (ms) => new Promise((resolve) => {
    const timer = setTimeout(done, ms)
    function done() { clearTimeout(timer); stop.signal.removeEventListener('abort', done); resolve() }
    stop.signal.addEventListener('abort', done)
  })

  async function drain() {
    while (queue.length && !stop.signal.aborted) {
      await call('sendMessage', { chat_id: chatId, text: queue.shift() })
        .catch((error) => stop.signal.aborted || console.warn('Không gửi được tin Telegram:', error.message))
      await pause(telegramGapMs) // Telegram giới hạn khoảng 1 tin mỗi giây cho một cuộc trò chuyện
    }
  }

  // Có token mà chưa có chat id: ai nhắn bot thì bot trả lời số chat id của chính người đó.
  async function tellChatIds() {
    let offset = 0
    while (!stop.signal.aborted) {
      try {
        const updates = await call('getUpdates', { offset, timeout: 25, allowed_updates: ['message'] }, 35_000)
        for (const { update_id: id, message } of updates) {
          offset = id + 1
          if (message) await call('sendMessage', { chat_id: message.chat.id, text: `Chat id của bạn là ${message.chat.id}\nĐiền số này vào biến TELEGRAM_CHAT_ID trên Render.` })
        }
      } catch (error) {
        if (stop.signal.aborted) return
        console.warn('Bot Telegram lỗi:', error.message)
        await pause(10_000)
      }
    }
  }

  return {
    start() {
      if (token && !chatId) tellChatIds()
    },
    send(text) {
      // Trang demo mở cho mọi người, nên bỏ bớt khi có quá nhiều tin chờ gửi.
      if (!token || !chatId || queue.length >= 20) return
      queue.push(text)
      sending ??= drain().finally(() => (sending = null))
    },
    async stop() {
      stop.abort()
      await sending
    },
  }
}
