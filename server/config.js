const int = (name, fallback) => {
  const n = Number(process.env[name])
  return Number.isInteger(n) && n > 0 ? n : fallback
}

// NFR10: mọi thông số nghiệp vụ đổi được bằng biến môi trường.
export const config = {
  port: int('PORT', 3000),
  dbPath: process.env.DB_PATH || ':memory:',
  chainId: 31337,
  requiredConfirmations: int('REQUIRED_CONFIRMATIONS', 40),
  blockTimeMs: int('BLOCK_TIME_MS', 1000),
  watcherIntervalMs: int('WATCHER_INTERVAL_MS', 10_000),
  paymentWindowSec: 900, // khớp ràng buộc CHECK expires_at = created_at + 900
  fallbackRateCents: int('FALLBACK_RATE_USD_CENTS', 350_000),
  rateCacheMs: int('RATE_CACHE_MS', 60_000),
  siteUrl: (process.env.RENDER_EXTERNAL_URL || '').replace(/\/$/, ''), // Render tự đặt
  telegramUrl: process.env.TELEGRAM_URL || '',
  telegramBotToken: (process.env.TELEGRAM_BOT_TOKEN || '').trim(),
  telegramChatId: (process.env.TELEGRAM_CHAT_ID || '').trim(),
  mailUrl: (process.env.MAIL_URL || '').trim(),
  supabaseUrl: (process.env.SUPABASE_URL || '').trim().replace(/\/$/, ''),
  supabaseKey: (process.env.SUPABASE_SECRET_KEY || '').trim(),
  merchantEmail: (process.env.MERCHANT_EMAIL || 'owner@moclam.local').trim().toLowerCase(),
  merchantPassword: process.env.MERCHANT_PASSWORD || '', // trống thì sinh ngẫu nhiên và in ra log
  // Tài khoản khách tạo sẵn mỗi lần khởi động, không bắt buộc.
  buyerEmail: (process.env.BUYER_EMAIL || '').trim().toLowerCase(),
  buyerPassword: process.env.BUYER_PASSWORD || '',
}
