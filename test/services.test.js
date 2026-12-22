import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRateService } from '../server/rate.js'
import { caseText, createTelegram, paidText } from '../server/telegram.js'

const json = (body, status = 200) => new Response(JSON.stringify(body), { status })
const rate = (answers) => {
  const asked = []
  const service = createRateService({
    fallbackRateCents: 350_000, rateCacheMs: 60_000,
    fetchImpl: async (url) => {
      const name = ['coinbase', 'kraken', 'coingecko'].find((n) => url.includes(n))
      asked.push(name)
      return answers[name]?.() ?? json({}, 429)
    },
  })
  return { asked, service }
}

test('tỷ giá: nguồn đầu trả lời thì không hỏi nguồn khác, và được giữ lại để dùng tiếp', async () => {
  const { asked, service } = rate({ coinbase: () => json({ data: { amount: '2971.455', currency: 'USD' } }) })
  const r = await service.get()
  assert.deepEqual([r.cents, r.source, r.provider], [297146, 'API', 'Coinbase'])
  await service.get()
  assert.deepEqual(asked, ['coinbase'])
})
test('tỷ giá: nguồn lỗi hoặc trả dữ liệu lạ thì chuyển nguồn kế tiếp', async () => {
  const kraken = () => json({ error: [], result: { XETHZUSD: { c: ['2970.10000', '0.5'] } } })
  assert.equal((await rate({ coinbase: () => json({ data: {} }), kraken }).service.get()).cents, 297010)
  const third = await rate({ kraken: () => json({ error: ['EService'] }), coingecko: () => json({ ethereum: { usd: 2969 } }) }).service.get()
  assert.deepEqual([third.cents, third.provider], [296900, 'CoinGecko'])
})
test('tỷ giá: mọi nguồn lỗi thì dùng mức dự phòng', async () => {
  const { asked, service } = rate({ kraken: () => { throw new Error('mất mạng') } })
  const r = await service.get()
  assert.deepEqual([r.cents, r.source, r.provider], [350_000, 'FALLBACK', null])
  assert.equal(asked.length, 3)
})

test('Telegram: chưa có token thì không gọi ra ngoài', async () => {
  let calls = 0
  const bot = createTelegram({ telegramBotToken: '', telegramChatId: '', fetchImpl: async () => calls++ })
  bot.start(); bot.send('x'); await bot.stop()
  assert.equal(calls, 0)
})
test('Telegram: gửi lần lượt, một tin lỗi không chặn tin sau', async () => {
  const sent = []
  const bot = createTelegram({
    telegramBotToken: 'T', telegramChatId: '42', telegramGapMs: 1,
    fetchImpl: async (url, { body }) => {
      sent.push([url.split('/').at(-1), JSON.parse(body)])
      return sent.length === 1 ? json({ ok: false, error_code: 403, description: 'blocked' }, 403) : json({ ok: true, result: {} })
    },
  })
  const order = { order_id: 1001, amount_eth_wei: '25428571428571429', total_usd_cents: 8900 }
  bot.send(caseText(order, 'UNDERPAID', '1000000000000000'))
  bot.send(paidText(order))
  while (sent.length < 2) await new Promise((r) => setTimeout(r, 5))
  await bot.stop()
  assert.equal(sent[1][0], 'sendMessage')
  assert.equal(sent[1][1].chat_id, '42')
  assert.match(sent[1][1].text, /#1001 đã thanh toán xong\n0\.025428571428571429 ETH \(\$89\.00\)/)
})
test('Telegram: chưa có chat id thì trả lời người nhắn bot số của họ', async () => {
  const replies = []
  let first = true
  const bot = createTelegram({
    telegramBotToken: 'T', telegramChatId: '',
    fetchImpl: async (url, { body, signal }) => {
      if (url.endsWith('sendMessage')) { replies.push(JSON.parse(body)); return json({ ok: true, result: {} }) }
      if (first) { first = false; return json({ ok: true, result: [{ update_id: 7, message: { chat: { id: 99 }, text: '/start' } }] }) }
      assert.equal(JSON.parse(body).offset, 8)
      return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
    },
  })
  bot.start()
  while (!replies.length) await new Promise((r) => setTimeout(r, 5))
  await bot.stop()
  assert.equal(replies[0].chat_id, 99)
  assert.match(replies[0].text, /99/)
})
