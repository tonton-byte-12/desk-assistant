# 🤖 Desk Assistant (Zero-Setup Web App)

Ứng dụng web trợ lý bàn làm việc với giao diện đôi mắt biểu cảm trên nền tối (`#000000`), tối ưu hóa cho cả điện thoại và máy tính. Người dùng cuối chỉ cần mở link là sử dụng ngay mà không cần tự nhập API Key hay cấu hình kỹ thuật.

## 1. Cấu hình cứng trước khi đưa lên GitHub
Mở tệp `app.js` và chỉnh sửa đối tượng **`HARDCODED_CONFIG`** ngay ở đầu tệp:

- **`assistantName` / `personality` / `systemPrompt`**: Tùy chỉnh tên gọi và tính cách của trợ lý.
- **`provider`**: Chọn `"gemini"`, `"groq"` hoặc `"xiaozhi-ws"`.
- **`gemini.apiKey`**: Điền API Key lấy từ [Google AI Studio](https://aistudio.google.com/apikey).
- **`groq.apiKey`**: Điền API Key nếu dùng Groq.
- **`nhaccuatui.defaultPlaylist`**: Thêm sẵn danh sách bài hát yêu thích (hỗ trợ cả `nctUrl` từ `nhaccuatui.com` và `directUrl`).
- **`adminPin`**: Mã PIN (mặc định `1234`) để mở mục xem thông số hệ thống trong `☰ Menu -> Quản trị`.

## 2. Hướng dẫn triển khai lên GitHub Pages
1. Tạo một Repository mới trên GitHub (ví dụ: `desk-assistant`).
2. Tải toàn bộ 6 tệp (`index.html`, `style.css`, `app.js`, `nhaccuatui.js`, `manifest.json`, `README.md`) lên nhánh `main`.
3. Trên GitHub, vào **Settings** -> **Pages**.
4. Tại mục **Build and deployment** -> **Source**, chọn **Deploy from a branch**.
5. Chọn nhánh **`main`** và thư mục **`/ (root)`**, sau đó bấm **Save**.
6. Chờ khoảng 1–2 phút, GitHub sẽ cung cấp đường link dạng `https://<username>.github.io/desk-assistant/` để bạn gửi cho mọi người dùng ngay.

## 3. Lưu ý kỹ thuật & Bảo mật
- **Bảo mật API Key trên Frontend**: Vì GitHub Pages là trang web tĩnh chạy hoàn toàn trên trình duyệt, bất kỳ ai biết xem mã nguồn (Inspect/DevTools) đều có thể thấy API Key đặt trong `app.js`.
  - **Khuyến nghị**: Hãy tạo một API Key riêng cho dự án này, giới hạn hạn mức (Quota) chi tiêu ở mức miễn phí/thấp, hoặc cấu hình **HTTP Referrer restriction** (chỉ cho phép domain `https://<username>.github.io/*` gọi key) trong Google Cloud Console.
- **Cơ chế phát nhạc từ Nhaccuatui (`nhaccuatui.com`)**:
  - Do chính sách bảo mật **CORS** của trình duyệt, JavaScript phía client không thể tải trực tiếp mã HTML của `nhaccuatui.com` để bóc tách link MP3 thô nếu không qua máy chủ trung gian.
  - Module `nhaccuatui.js` đã xử lý tự động theo 3 tầng:
    1. Phát trực tiếp nếu có `directUrl` hoặc phân giải qua `corsProxyUrl` (nếu bạn tự cấu hình Cloudflare Worker).
    2. Tự động chuyển sang **Trình nhúng chính thức của Nhaccuatui (`nhaccuatui.com/mh/auto/<key>`)** khi người dùng dán link bài hát từ `nhaccuatui.com`, đảm bảo không bao giờ lỗi hay đứng ứng dụng.
