const URL = 'https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd'

export function createRateService({ fallbackRateCents, rateCacheMs, fetchImpl = fetch }) {
  let last = null // { cents, source, at }
  let pending = null

  async function refresh() {
    try {
      const response = await fetchImpl(URL, { signal: AbortSignal.timeout(3000) })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const usd = (await response.json())?.ethereum?.usd
      const cents = Math.round(usd * 100)
      if (!Number.isSafeInteger(cents) || cents <= 0) throw new Error('Tỷ giá trả về không hợp lệ')
      last = { cents, source: 'API', at: Date.now() }
    } catch (error) {
      console.warn('Không lấy được tỷ giá CoinGecko, dùng tỷ giá dự phòng:', error.message)
      last = { cents: fallbackRateCents, source: 'FALLBACK', at: Date.now() }
    }
    return last
  }

  return {
    get() {
      if (last && Date.now() - last.at < rateCacheMs) return Promise.resolve(last)
      pending ??= refresh().finally(() => (pending = null))
      return pending
    },
  }
}

// Làm tròn lên để Shop không bao giờ nhận thiếu 1 wei.
export function centsToWei(totalCents, rateCents) {
  const n = BigInt(totalCents) * 10n ** 18n
  const d = BigInt(rateCents)
  return (n + d - 1n) / d
}
