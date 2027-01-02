# Mộc Lam: Crypto Payment Gateway with a Dynamic HD Wallet

Nhóm 2, đề tài 1. Cửa hàng đồ thủ công mỹ nghệ Việt Nam niêm yết giá USD, nhận ETH, mỗi đơn một địa chỉ sinh theo BIP32/39/44 tại `m/44'/60'/0'/0/index`. Đơn chỉ hoàn tất khi giao dịch có đủ 40 block xác nhận.

Mạng Ethereum là Hardhat (chainId 31337) chạy ngay trong máy chủ, tạo 1 block mỗi giây. Đừng gửi ETH từ mạng Ethereum thật vào các địa chỉ này.

## Chạy trên máy

Các lệnh giống nhau trên Windows, macOS và Linux. Chỉ bước 3 cần Internet; cài xong thì web, thanh toán và Simulator chạy được cả khi mất mạng (tỷ giá khi đó là mức dự phòng 3.500 USD).

1. Cài Node.js bản LTS từ [nodejs.org](https://nodejs.org). Đã chạy thử với Node 22, 24 và 26; thấp nhất là 22.13. Kiểm tra bằng `node -v`.
2. Giải nén file code (trên Windows: chuột phải, Extract All), rồi mở cửa sổ lệnh tại thư mục có file `package.json`. Trên Windows: mở thư mục đó, gõ `cmd` vào thanh địa chỉ của File Explorer, nhấn Enter.
3. Cài thư viện và dựng giao diện, chỉ cần làm một lần:

   ```
   npm install
   npm run build
   ```

4. Chạy:

   ```
   npm start
   ```

   Khi hiện dòng `Shop chạy ở http://localhost:3000`, mở địa chỉ đó bằng trình duyệt. Giữ nguyên cửa sổ lệnh trong lúc dùng, nhấn Ctrl + C để dừng.

### Đăng nhập

- **Khách:** bấm đăng ký ngay trên web, email nào cũng được, mật khẩu từ 8 ký tự.
  Chưa đăng nhập vẫn xem được hàng và trang Help. Thêm vào giỏ, mở giỏ, đặt hàng, xem đơn hay xem thư thì web hiện thông báo để đăng nhập hoặc đăng ký ngay tại chỗ, xong là làm tiếp việc đang dở.
- **Chủ shop:** mở `http://localhost:3000/merchant`. Email và mật khẩu nằm trong dòng `Chưa đặt MERCHANT_PASSWORD…` ở cửa sổ lệnh; mật khẩu đổi sau mỗi lần chạy.

Muốn mật khẩu cố định thì đặt trước khi chạy, trong cùng cửa sổ lệnh:

```
:: Windows (Command Prompt)
set "MERCHANT_PASSWORD=mat-khau-tu-chon"
npm start
```

```bash
# macOS, Linux
MERCHANT_PASSWORD=mat-khau-tu-chon npm start
```

Email khi đó là `owner@moclam.local`, đổi được bằng `MERCHANT_EMAIL`. Các biến khác ở mục [Biến môi trường](#biến-môi-trường) đặt theo cùng cách, không biến nào bắt buộc.

### Chạy bộ kiểm thử

```
npm test
```

40 bài kiểm thử chạy hệ thống thật với các tình huống thanh toán, mất khoảng 1 phút. Kết quả đúng là `pass 40`, `fail 0`.

### Khi gặp lỗi

| Hiện tượng | Cách xử lý |
|---|---|
| PowerShell báo `running scripts is disabled on this system` | Dùng Command Prompt (`cmd`), hoặc gõ `npm.cmd` thay cho `npm` |
| `npm` hoặc `node` không được nhận ra | Đóng cửa sổ lệnh rồi mở lại sau khi cài Node.js |
| `ENOENT … package.json` | Cửa sổ lệnh chưa ở đúng thư mục có `package.json` |
| `EADDRINUSE` | Cổng 3000 đang bận: tắt lần chạy trước, hoặc trên Windows gõ `set "PORT=3001"` rồi `npm start` |
| Trang web báo `Cannot GET /` | Chưa chạy `npm run build` |
| `ExperimentalWarning: SQLite` | Chỉ là cảnh báo của Node 22, bỏ qua được |
| Windows Firewall hỏi quyền | Bấm Cancel cũng được, web vẫn mở trên chính máy đó |

## Kịch bản trình diễn

Giao diện viết bằng tiếng Anh như hình W0 đến W9 trong báo cáo. Trang **Simulator** (`/merchant/simulator`, chỉ chủ shop thấy) đóng vai ví của khách và mạng lưới. Mở trang của khách ở một thẻ và Simulator ở thẻ khác: hai phiên đăng nhập không ảnh hưởng nhau.

| Tình huống | Cách làm | Kết quả |
|---|---|---|
| Trả đủ | Pay exact amount | CONFIRMING, rồi COMPLETED sau khoảng 40 đến 60 giây |
| Trả thiếu | Pay 40% less | UNDERPAID: khách xác nhận địa chỉ, người bán xác minh, ký và ghi nhận hoàn |
| Trả dư | Pay 25% more | OVERPAID: đơn vẫn hoàn tất, phần dư thành khoản chờ hoàn |
| Trả muộn | Skip past the deadline, rồi Pay exact amount | LATE_REVIEW: người bán ghi lựa chọn của khách ở Exception cases |
| Reorg | Khi đang CONFIRMING, bấm một nút Reorg | Đếm lại từ đầu, hoặc NEEDS_REVIEW nếu mất giao dịch |
| Tiền qua hợp đồng | Chọn Exchange wallet, đánh dấu Exchange sends through a contract | NEEDS_REVIEW nhờ so số dư |

### Dùng MetaMask

Bấm **Pay with MetaMask**, trang tự thêm mạng Hardhat Local và nếu ví thiếu tiền thì hiện nút nạp ETH của mạng này: bấm một lần là đủ trả đơn cộng phí gas (đơn nhỏ là 5 ETH, đơn lớn thì nút tự ghi số lớn hơn). Mỗi lần máy chủ khởi động lại, chuỗi được tạo mới: nếu MetaMask báo sai nonce, vào Settings, Developer tools, Delete activity and nonce data (bản cũ: Settings, Advanced, Clear activity tab data).

## Email

Thư gửi từ Gmail của shop qua Google Apps Script, vì Render gói miễn phí chặn cổng SMTP. Gmail thường gửi được tới 100 người nhận mỗi ngày.

1. Đăng nhập Gmail của shop, mở `script.google.com`, tạo New project, dán toàn bộ `docs/gmail.gs`.
2. Deploy, New deployment, chọn Web app, Execute as: Me, Who has access: Anyone. Cấp quyền gửi thư.
3. Điền địa chỉ `https://script.google.com/macros/s/…/exec` vào biến `MAIL_URL` trên Render. Ai có địa chỉ này đều gửi thư được bằng Gmail đó, nên không đưa vào mã nguồn.

Có `MAIL_URL` thì đăng ký phải nhập mã 6 số gửi qua email, có "Forgot password?", và các thư về đơn được gửi thật, lỗi thì thử lại tối đa 5 lần. Chưa có thì đăng ký không cần mã và thư chỉ hiện ở trang Emails.

## Lưu lâu dài bằng Supabase

Chuỗi Hardhat và đơn đang chạy nằm trong bộ nhớ. Supabase giữ thêm tài khoản khách (mật khẩu đã băm) và bản tóm tắt của mọi đơn, nên sau khi máy chủ khởi động lại khách vẫn đăng nhập được, và đơn cũ vẫn xem được: khách xem ở mục **Earlier orders**, chủ shop xem ngay trong Dashboard. Doanh thu cũ hiện thành dòng riêng, không cộng vào R và Balance check, vì chuỗi chứa số ETH đó không còn. Đơn cũ chưa trả được ghi là hết hạn.

1. Tạo dự án Supabase miễn phí, chạy `supabase/schema.sql` trong SQL Editor.
2. Điền `SUPABASE_URL` và `SUPABASE_SECRET_KEY` (khóa `sb_secret_…` trong Settings, API Keys) trên Render. Khóa này đọc được mọi dữ liệu, nên không đưa vào mã nguồn hay trình duyệt.

Chưa có hai biến này thì web chạy như cũ. Dự án miễn phí bị tạm dừng sau khoảng một tuần không ai dùng: mở lại trên trang Supabase rồi khởi động lại máy chủ.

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
| `server/archive.js`, `supabase/schema.sql` | Lưu tài khoản và đơn cũ lên Supabase |
| `server/rate.js`, `server/telegram.js` | Tỷ giá ETH từ các nguồn công khai, bot báo tin |
| `server/mailer.js`, `server/emails.js`, `docs/gmail.gs` | Hàng đợi gửi email, nội dung thư, script chạy trên Gmail của shop |
| `server/support.js` | Nội dung và luồng của bot hỗ trợ khách |
| `server/app.js` | API, trang Simulator, cổng RPC cho MetaMask |
| `client/` | Giao diện React, màn hình W0 đến W9; nguồn ảnh ở `docs/photos.md` |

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
| `MERCHANT_EMAIL`, `MERCHANT_PASSWORD` | `owner@moclam.local`, sinh ngẫu nhiên | Đăng nhập trang chủ shop |
| `BUYER_EMAIL`, `BUYER_PASSWORD` | trống | Tạo sẵn một tài khoản khách mỗi lần khởi động |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | trống | Kho lưu lâu dài |
| `MAIL_URL` | trống | Địa chỉ Apps Script gửi email |

## Giới hạn

- Chuỗi và đơn đang chạy nằm trong bộ nhớ, mất khi máy chủ khởi động lại; chưa nối Supabase thì tài khoản cũng mất. Gói miễn phí của Render ngủ sau 15 phút không có ai truy cập.
- Ví ký của người bán chạy cùng máy chủ để tiện trình diễn. Khi nhận tiền thật, nó phải nằm ở thiết bị riêng.
