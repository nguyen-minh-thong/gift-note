# GiftNote - GitHub-Backed Multimedia Notes PWA

Ứng dụng ghi chú cá nhân trực tuyến kèm **ảnh (tối ưu WebP)** và **video ngắn (MP4 / WebM <= 25MB)**, đăng nhập bằng **GitHub OAuth** và lưu trữ riêng tư 100% trong một **Private Repository** ngay trên tài khoản GitHub của người dùng.

---

## Tính năng nổi bật

- **Đăng nhập GitHub & Sở hữu 100% dữ liệu (Zero-Database):** Tự động khởi tạo hoặc kết nối lại với Private Repository (mặc định `gift-note-vault`) trên GitHub của bạn. Không dùng database trung gian.
- **Lưu nháp tức thì 0ms + Chủ động Atomic Git Push:** Mọi thao tác viết, gắn ảnh/video, gắn phân loại được lưu ngay vào IndexedDB (mất mạng hoặc đóng tab không mất chữ). Khi bấm **Push lên GitHub**, toàn bộ thay đổi được gom gọn vào **đúng 1 Git Commit sạch sẽ** thông qua GitHub Git Data API.
- **Soạn thảo trực quan WYSIWYG -> Markdown (`.md`):** Gõ trực quan như Notion / Apple Notes (tiêu đề, checklist công việc, trích dẫn, code block, chèn ảnh), lưu thành file `.md` có YAML Frontmatter kèm `index.json` và `categories.json`.
- **Ảnh WebP & Video ngắn trực tiếp:** Kéo thả, dán từ clipboard (`Ctrl+V`) hoặc mở **Camera** chụp ảnh / quay video ngắn trực tiếp. Ảnh tự động nén sang WebP sắc nét; video ngắn tối đa 25MB tải thẳng từ trình duyệt lên GitHub Blobs API.
- **Phân loại mặc định & tùy chỉnh linh hoạt:** Mỗi note có thể gắn **nhiều phân loại (Category)** cùng lúc. Khởi tạo sẵn 5 phân loại gợi ý (`Công việc`, `Cá nhân`, `Ý tưởng`, `Việc cần làm`, `Học tập`) và cho phép người dùng tự do thêm mới, đổi tên, đổi màu, đổi icon hoặc xóa bất kỳ phân loại nào.
- **Sắp xếp, Tìm kiếm tiếng Việt không dấu & Thùng rác:** Ghim lên đầu (Pin), sắp xếp theo ngày sửa/ngày tạo/A-Z, lọc nhanh note có ảnh/video, tìm kiếm không phân biệt dấu tiếng Việt (`cong viec` khớp `Công việc`), khôi phục note từ Thùng rác và xuất file `.md`.
- **Giao diện Lưới Thẻ (Masonry / Danh sách), Dark/Light Mode, Song ngữ VI/EN & PWA:** Cài đặt ra màn hình chính điện thoại/máy tính như ứng dụng độc lập.

---

## Hướng dẫn cài đặt & Chạy Local trong 2 phút

### Bước 1: Tạo GitHub OAuth App (1 phút)

1. Mở trang [GitHub Developer Settings - OAuth Apps](https://github.com/settings/developers) -> bấm **New OAuth App**.
2. Điền thông tin:
   - **Application name:** `GiftNote Local`
   - **Homepage URL:** `http://localhost:3000`
   - **Authorization callback URL:** `http://localhost:3000/api/auth/github/callback`
3. Bấm **Register application**, sao chép **Client ID** và bấm **Generate a new client secret** để lấy **Client Secret**.

*(Mẹo: Nếu muốn dùng thử ngay ở Local mà chưa tạo OAuth App, màn hình đăng nhập cũng có sẵn ô kết nối nhanh bằng GitHub Personal Access Token với quyền `repo`).*

### Bước 2: Tạo file `.env.local`

Sao chép file `.env.example` thành `.env.local` và điền thông tin:

```bash
GITHUB_CLIENT_ID=your_github_oauth_client_id
GITHUB_CLIENT_SECRET=your_github_oauth_client_secret
SESSION_SECRET=mot_chuoi_bi_mat_ngau_nhien_dai_hon_32_ky_tu
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### Bước 3: Cài đặt & Khởi chạy

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

---

## Triển khai miễn phí lên Vercel

1. Đẩy mã nguồn dự án này lên một GitHub Repo và import vào [Vercel](https://vercel.com).
2. Tạo một GitHub OAuth App cho bản Production với:
   - **Homepage URL:** `https://ten-app-cua-ban.vercel.app`
   - **Authorization callback URL:** `https://ten-app-cua-ban.vercel.app/api/auth/github/callback`
3. Thêm 4 biến môi trường `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `SESSION_SECRET`, `NEXT_PUBLIC_APP_URL` vào phần **Environment Variables** trên Vercel và bấm **Deploy**.
