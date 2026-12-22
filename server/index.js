import { start } from './start.js'

const app = await start()
console.log(`Shop chạy ở http://localhost:${app.server.address().port} (chainId ${app.config.chainId}, ${app.config.requiredConfirmations} xác nhận)`)

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => app.stop().finally(() => process.exit(0)))
}
