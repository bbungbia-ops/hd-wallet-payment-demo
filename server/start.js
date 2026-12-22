import { config as defaults } from './config.js'
import { createApp } from './app.js'
import { startChain } from './chain.js'
import { openDb } from './db.js'
import { createAddressService, createSignerWallet } from './hd.js'
import { createOrderService } from './orders.js'
import { createRateService } from './rate.js'
import { caseText, createTelegram, paidText } from './telegram.js'
import { createWatcher } from './watcher.js'

export async function start(overrides = {}) {
  const config = { ...defaults, ...overrides }
  const chain = await startChain(config)
  const db = openDb(config.dbPath)

  // Ví ký giữ mnemonic, Backend chỉ nhận xpub.
  const signer = createSignerWallet(config.mnemonic)
  const addresses = createAddressService(signer.xpub)

  const rates = createRateService(config)
  const telegram = createTelegram(config)
  telegram.start()
  const merchantAlerts = {
    paid: (order) => telegram.send(paidText(order)),
    caseOpened: (order, type, wei) => telegram.send(caseText(order, type, wei)),
  }
  const orders = createOrderService({ db, addresses, provider: chain.provider, rates, merchantAlerts, config })
  const watcher = createWatcher({ db, provider: chain.provider, orders, config })
  watcher.start()

  const app = createApp({ db, chain, signer, addresses, orders, watcher, rates, config })
  const server = await new Promise((resolve, reject) => {
    const s = app.listen(config.port, '0.0.0.0', () => resolve(s))
    s.on('error', reject)
  })
  return {
    config, chain, db, orders, watcher, signer, server,
    async stop() {
      server.closeAllConnections()
      await new Promise((resolve) => server.close(resolve))
      await watcher.stop()
      await telegram.stop()
      await chain.stop()
      db.close()
    },
  }
}
