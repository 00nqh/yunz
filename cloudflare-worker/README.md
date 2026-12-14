# Tự Động Mở Khoá Code Bằng SePay + Cloudflare Worker (Miễn Phí)

Thư mục này chứa Cloudflare Worker siêu nhẹ (0 thư viện ngoài, chạy gói **Free 100.000 lượt/ngày**) để tự động nhận thông báo tiền vào từ **SePay**, đối chiếu đúng số tiền từ Firestore `/samples` (chống sửa giá), lấy code bí mật từ `/sampleVault`, và mở khoá ngay trên màn hình khách mua.

## 4 Bước Kích Hoạt Nhanh (~10 phút)

### Bước 1: Tạo tài khoản SePay (Miễn phí)
1. Vào [my.sepay.vn](https://my.sepay.vn) và liên kết tài khoản ngân hàng của bạn (MB Bank, Vietcombank, Techcombank, ACB, TPBank, BIDV, VPBank...).
2. Nhập đúng **Ngân hàng**, **Số tài khoản**, **Tên chủ tài khoản** vào **Động Phủ Chủ Các -> Tuỳ Chỉnh -> Thanh Toán Tự Động VietQR** trên web.

### Bước 2: Tạo khóa Firebase Service Account
1. Mở [Firebase Console — Service Accounts](https://console.firebase.google.com/project/gen-lang-client-0435351120/settings/serviceaccounts/adminsdk).
2. Bấm **Generate new private key** -> tải về tệp `.json`.
3. Mở tệp `.json` đó lên, lấy 2 giá trị:
   - `client_email`
   - `private_key`

### Bước 3: Đưa Worker lên Cloudflare (Miễn phí)
1. Đăng ký/đăng nhập [dash.cloudflare.com](https://dash.cloudflare.com) -> **Workers & Pages** -> **Create Worker** -> đặt tên `van-diep-cac-sepay-webhook` -> **Deploy**.
2. Bấm **Edit code**, dán toàn bộ nội dung file `sepay-webhook.js` vào rồi bấm **Deploy**.
3. Vào **Settings -> Variables and Secrets**, thêm 5 biến sau:
   - `FIREBASE_PROJECT_ID` (Plaintext): `gen-lang-client-0435351120`
   - `FIREBASE_DATABASE_ID` (Plaintext): `ai-studio-vnipcctngnhluqua-607c5916-cac1-4396-8d95-7906cfb7818d`
   - `SEPAY_WEBHOOK_API_KEY` (**Secret**): tự đặt 1 chuỗi bí mật bất kỳ (VD: `vdc_sepay_secret_987654`)
   - `FIREBASE_CLIENT_EMAIL` (**Secret**): dán `client_email` từ Bước 2
   - `FIREBASE_PRIVATE_KEY` (**Secret**): dán nguyên chuỗi `private_key` từ Bước 2

*(Hoặc nếu dùng máy tính có `npx wrangler`, chạy: `cd cloudflare-worker && npx wrangler deploy` rồi `npx wrangler secret put SEPAY_WEBHOOK_API_KEY`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`.)*

### Bước 4: Gắn Webhook vào SePay
1. Vào SePay -> **Webhooks** -> **Thêm Webhook mới**:
   - **URL gọi tới**: `https://van-diep-cac-sepay-webhook.<subdomain-cua-ban>.workers.dev`
   - **Sự kiện**: `Có tiền vào` (`transferType = in`)
   - **Kiểu chứng thực**: **API Key** -> dán đúng giá trị `SEPAY_WEBHOOK_API_KEY` ở Bước 3 (SePay sẽ tự gửi header `Authorization: Apikey <KEY>`).
2. Mở thử URL Worker trên trình duyệt (`GET /health`) — thấy `{"ok":true,"configured":true}` là xong!

## Lưu ý bảo mật
- **Tuyệt đối không** chia sẻ tệp Service Account `.json` hay `SEPAY_WEBHOOK_API_KEY` lên GitHub hoặc dán vào phần Tuỳ Chỉnh công khai trên web.
- Nếu khách lỡ ghi sai nội dung chuyển khoản `VDC...`, Chủ Các chỉ cần vào **Động Phủ -> Đơn Hàng** và bấm **✓ Xác nhận đã nhận tiền — Mở code ngay** để mở khoá thủ công tức thì cho khách.
