# Mộc Lam: Crypto Payment Gateway with a Dynamic HD Wallet

Nhóm 2, đề tài 1. Cửa hàng đồ thủ công mỹ nghệ Việt Nam niêm yết giá USD, nhận ETH, mỗi đơn một địa chỉ sinh theo BIP32/39/44 tại `m/44'/60'/0'/0/index`. Đơn chỉ hoàn tất khi giao dịch có đủ 40 block xác nhận.

Mạng Ethereum là Hardhat (chainId 31337) chạy ngay trong máy chủ, tạo 1 block mỗi giây. ETH ở đây không có giá trị thật.

## Chạy trên máy

Cần Node.js 22.13 trở lên.

```bash
npm install
npm run build
npm start        # http://localhost:3000
npm test         # chạy hệ thống thật với mọi tình huống thanh toán
```

Tài khoản demo: khách `buyer@demo.test`, người bán `merchant@demo.test`, mật khẩu đều là `demo1234`.

## Kịch bản trình diễn

Giao diện viết bằng tiếng Anh như hình W0 đến W9 trong báo cáo. Khung **Demo tools** dưới mỗi đơn đóng vai ví của khách và mạng lưới.

| Tình huống | Cách làm | Kết quả |
|---|---|---|
| Trả đủ | Pay exact amount | CONFIRMING, rồi COMPLETED sau khoảng 40 đến 60 giây |
| Trả thiếu | Pay 40% less | UNDERPAID: khách xác nhận địa chỉ, người bán xác minh, ký và ghi nhận hoàn |
| Trả dư | Pay 25% more | OVERPAID: đơn vẫn hoàn tất, phần dư thành khoản chờ hoàn |
| Trả muộn | Skip past the deadline, rồi Pay exact amount | LATE_REVIEW: người bán ghi lựa chọn của khách ở Exception cases |
| Reorg | Khi đang CONFIRMING, bấm một nút Reorg | Đếm lại từ đầu, hoặc NEEDS_REVIEW nếu mất giao dịch |
| Tiền qua hợp đồng | Chọn Exchange wallet, đánh dấu Exchange sends through a contract | NEEDS_REVIEW nhờ so số dư |

### Dùng MetaMask

Bấm **Pay with MetaMask**, trang tự thêm mạng demo và cho nạp 5 ETH thử. Mỗi lần máy chủ khởi động lại, chuỗi được tạo mới: nếu MetaMask báo sai nonce, vào Settings, Advanced, Clear activity tab data.

## Bot Telegram

Một bot làm hai việc:

- **Hỗ trợ khách:** menu và câu lệnh (`/orders`, `/pay`, `/confirming`, `/less`, `/more`, `/late`, `/refund`, `/safety`, `/human`, `/language`), tiếng Anh và tiếng Việt. Nút nhắn người thật (`TELEGRAM_URL`) chỉ hiện khi khách bấm "chưa giải quyết được", hoặc khi đơn trả muộn, cần đối soát hay đang chờ xác minh địa chỉ hoàn.
- **Báo tin cho chủ shop** (`TELEGRAM_CHAT_ID`): đơn đã thanh toán, khoản cần xử lý, lựa chọn của khách trả muộn.

Khách xem được đơn khi mở bot bằng nút **Get help on Telegram** trên web: liên kết có chữ ký của máy chủ và hết hạn sau một giờ. Gõ mã đơn mà chưa mở qua liên kết thì bot không trả thông tin. Bot chỉ đọc, không đổi được trạng thái đơn.

Cài đặt: tạo bot bằng `@BotFather`, điền `TELEGRAM_BOT_TOKEN` trên Render, bấm Start để bot trả lời chat id, rồi điền `TELEGRAM_CHAT_ID`. Token chỉ để trên Render, không đưa vào mã nguồn. Trên Render bot dùng webhook nên tin nhắn đánh thức được máy chủ đang ngủ; chạy trên máy thì bot tự hỏi Telegram.

## Cấu trúc

| Tệp | Việc |
|---|---|
| `server/chain.js` | Mạng Hardhat, đào block, giả lập reorg bằng `evm_snapshot` và `evm_revert` |
| `server/hd.js` | Backend sinh địa chỉ từ xpub; ví ký giữ mnemonic, tách riêng |
| `server/watcher.js` | Payment Watcher: reorg, quét block, xác nhận, hết hạn, so số dư |
| `server/orders.js` | Quy tắc đơn hàng, đối soát, hoàn tiền, năm ô tiền |
| `server/db.js` | 10 bảng SQLite theo chương 7 của báo cáo |
| `server/rate.js`, `server/telegram.js` | Tỷ giá ETH từ các nguồn công khai, bot báo tin |
| `server/support.js` | Nội dung và luồng của bot hỗ trợ khách |
| `server/app.js` | API, công cụ demo, cổng RPC cho MetaMask |
| `client/` | Giao diện React, màn hình W0 đến W9 |

## Biến môi trường

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `REQUIRED_CONFIRMATIONS` | 40 | Số block xác nhận |
| `WATCHER_INTERVAL_MS` | 10000 | Chu kỳ quét |
| `BLOCK_TIME_MS` | 1000 | Thời gian tạo block |
| `FALLBACK_RATE_USD_CENTS` | 350000 | Tỷ giá dự phòng khi cả Coinbase, Kraken và CoinGecko đều lỗi |
| `TELEGRAM_URL` | trống | Telegram của người thật, dạng `https://t.me/ten` |
| `TELEGRAM_BOT_TOKEN` | trống | Token của bot báo tin cho chủ shop |
| `TELEGRAM_CHAT_ID` | trống | Nơi bot gửi tin. Nhắn bot một câu khi chưa có biến này, bot trả lời số cần điền |
| `MASTER_MNEMONIC` | sinh ngẫu nhiên | Mnemonic của ví ký. Không dùng ví thật |
| `MERCHANT_EMAIL`, `MERCHANT_PASSWORD` | tài khoản demo | Đổi nếu không muốn ai cũng vào được trang người bán |

## Giới hạn của bản demo

- Dữ liệu và chuỗi nằm trong bộ nhớ, mất khi máy chủ khởi động lại. Gói miễn phí của Render ngủ sau 15 phút không có ai truy cập.
- Email không gửi ra ngoài mà hiện ở trang Emails (`/inbox`).
- Ví ký của người bán chạy cùng máy chủ để tiện trình diễn. Khi triển khai thật, nó phải nằm ở thiết bị riêng.
