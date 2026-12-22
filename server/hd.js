import { HDKey } from '@scure/bip32'
import { generateMnemonic, mnemonicToSeedSync, validateMnemonic } from '@scure/bip39'
import { wordlist } from '@scure/bip39/wordlists/english.js'
import { Wallet, computeAddress, hexlify } from 'ethers'

const ACCOUNT_PATH = "m/44'/60'/0'"

// Phía Backend: chỉ có xpub của tài khoản, tính được địa chỉ nhưng không ký được giao dịch.
export function createAddressService(xpub) {
  const account = HDKey.fromExtendedKey(xpub)
  if (account.privateKey) throw new Error('Backend chỉ được nhận xpub, không nhận xprv.')
  const external = account.deriveChild(0)
  return {
    addressAt: (index) => computeAddress(hexlify(external.deriveChild(index).publicKey)),
    pathAt: (index) => `${ACCOUNT_PATH}/0/${index}`,
  }
}

// Phía ví ký riêng của Merchant (đóng vai ví cứng hoặc MetaMask của người bán).
// Mnemonic chỉ nằm trong bộ nhớ của đối tượng này: không ghi vào CSDL, log hay phản hồi API.
export function createSignerWallet(mnemonic = process.env.MASTER_MNEMONIC || generateMnemonic(wordlist)) {
  if (!validateMnemonic(mnemonic, wordlist)) throw new Error('MASTER_MNEMONIC không hợp lệ theo BIP39.')
  const account = HDKey.fromMasterSeed(mnemonicToSeedSync(mnemonic)).derive(ACCOUNT_PATH)
  const external = account.deriveChild(0)
  return {
    xpub: account.publicExtendedKey,
    walletAt: (index, provider) => new Wallet(hexlify(external.deriveChild(index).privateKey), provider),
  }
}
