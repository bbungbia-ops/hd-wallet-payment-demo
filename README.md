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

Tài khoản demo: khách `khach@demo.vn`, người bán `merchant@demo.vn`, mật khẩu đều là `demo1234`.

## Kịch bản trình diễn

Khung **Công cụ demo** cạnh mỗi đơn đóng vai ví của khách và mạng lưới.

| Tình huống | Cách làm | Kết quả |
|---|---|---|
| Trả đủ | Trả đúng số tiền | Đang xác nhận, rồi Hoàn tất sau khoảng 40 đến 60 giây |
| Trả thiếu | Trả thiếu 40% | Khách xác nhận địa chỉ, người bán xác minh, ký và ghi nhận hoàn |
| Trả dư | Trả dư 25% | Đơn vẫn hoàn tất, phần dư thành khoản chờ hoàn |
| Trả muộn | Tua quá hạn 15 phút, rồi trả | Người bán ghi lựa chọn của khách ở Khoản cần xử lý |
| Reorg | Khi đang xác nhận, bấm Reorg | Đếm lại từ đầu, hoặc chuyển Cần đối soát nếu mất giao dịch |
| Tiền qua hợp đồng | Chọn Ví trên sàn, đánh dấu Sàn gửi qua hợp đồng | Phát hiện nhờ so số dư, chuyển Cần đối soát |

### Dùng MetaMask

Bấm **Trả bằng MetaMask**, trang tự thêm mạng demo và cho nạp 5 ETH thử. Mỗi lần máy chủ khởi động lại, chuỗi được tạo mới: nếu MetaMask báo sai nonce, vào Settings, Advanced, Clear activity tab data.

## Cấu trúc

| Tệp | Việc |
|---|---|
| `server/chain.js` | Mạng Hardhat, đào block, giả lập reorg bằng `evm_snapshot` và `evm_revert` |
| `server/hd.js` | Backend sinh địa chỉ từ xpub; ví ký giữ mnemonic, tách riêng |
| `server/watcher.js` | Payment Watcher: reorg, quét block, xác nhận, hết hạn, so số dư |
| `server/orders.js` | Quy tắc đơn hàng, đối soát, hoàn tiền, năm ô tiền |
| `server/db.js` | 10 bảng SQLite theo chương 7 của báo cáo |
| `server/app.js` | API, công cụ demo, cổng RPC cho MetaMask |
| `client/` | Giao diện React, màn hình W0 đến W9 |

## Biến môi trường

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `REQUIRED_CONFIRMATIONS` | 40 | Số block xác nhận |
| `WATCHER_INTERVAL_MS` | 10000 | Chu kỳ quét |
| `BLOCK_TIME_MS` | 1000 | Thời gian tạo block |
| `FALLBACK_RATE_USD_CENTS` | 350000 | Tỷ giá dự phòng khi CoinGecko lỗi |
| `TELEGRAM_URL` | trống | Link kênh Telegram của Shop |
| `MASTER_MNEMONIC` | sinh ngẫu nhiên | Mnemonic của ví ký. Không dùng ví thật |
| `MERCHANT_EMAIL`, `MERCHANT_PASSWORD` | tài khoản demo | Đổi nếu không muốn ai cũng vào được trang người bán |

## Giới hạn của bản demo

- Dữ liệu và chuỗi nằm trong bộ nhớ, mất khi máy chủ khởi động lại. Gói miễn phí của Render ngủ sau 15 phút không có ai truy cập.
- Email không gửi ra ngoài mà hiện ở trang Hộp thư.
- Ví ký của người bán chạy cùng máy chủ để tiện trình diễn. Khi triển khai thật, nó phải nằm ở thiết bị riêng.
