# Video Admin Portal — Quản Lý Video (Vibe Coding)

Website quản trị video được xây dựng thuần bằng **HTML, CSS, JavaScript** (Node.js built-in `http` + `node:sqlite`) với giao diện **Light Mode** (tông màu sáng, nền trắng), hỗ trợ phân quyền **RBAC (ADMIN / USER)** và sẵn sàng chuyển đổi sang **Supabase**.

## 1. Tính năng chính

- **Xác thực người dùng (Auth)**:
  - Đăng nhập (`login.html`)
  - Đăng ký tài khoản mới (`register.html`)
  - Quên mật khẩu (`forgot-password.html`)
- **Dashboard**:
  - Thẻ thống kê: **Tổng số video**, **Tổng lượt xem**, **Dung lượng Storage**.
  - **Biểu đồ cột (Bar Chart)**: Top 10 video có nhiều lượt xem nhất.
  - **Biểu đồ đường (Line Chart)**: Lượt xem theo ngày / theo tháng (có nút chuyển đổi).
- **Quản lý Video (List Video)**:
  - Danh sách video: `ID`, `Title`, `Thumbnail`, `Category`, `Views`, `Storage`, `Action (Edit, Delete)`.
  - Thêm mới, chỉnh sửa, xóa video, tìm kiếm và lọc theo danh mục.
- **Phân quyền (Role Management)** — *Chỉ hiển thị với tài khoản `ADMIN`*:
  - Tài khoản `USER` không thấy menu và bị chặn truy cập trang Phân Quyền.
  - `ADMIN` có thể thay đổi vai trò của tài khoản giữa `USER` và `ADMIN`.

## 2. Tài khoản mặc định

| Username | Email | Password | Role |
| :--- | :--- | :--- | :--- |
| `admin1` | `admin1@gmail.com` | `123456` | `ADMIN` |
| `user1` .. `user10` | `user1@gmail.com` .. `user10@gmail.com` | `123456` | `USER` |

## 3. Cấu trúc thư mục

```text
Buoi7/
├── docs/                        # Tài liệu thiết kế (.MD)
│   ├── README.md
│   ├── PRD.md
│   ├── DATABASE.md
│   ├── API_SPEC.md
│   ├── UI_UX_SPEC.md
│   └── SUPABASE_MIGRATION.md
├── database/
│   ├── init-db.js               # Tạo bảng & seed dữ liệu mẫu SQLite
│   ├── supabase_schema.sql      # Schema PostgreSQL sẵn sàng cho Supabase
│   └── app.db                   # File SQLite tự động tạo khi chạy
├── server/
│   ├── db.js                    # Abstraction layer (SQLite & Supabase-ready)
│   └── index.js                 # Node.js HTTP & REST API server
├── public/                      # Frontend HTML / CSS / JS (Light Mode)
│   ├── login.html
│   ├── register.html
│   ├── forgot-password.html
│   ├── index.html               # Dashboard
│   ├── videos.html              # List Video
│   ├── permissions.html         # Phân Quyền (ADMIN only)
│   ├── css/style.css
│   └── js/
│       ├── api.js
│       ├── auth.js
│       ├── layout.js
│       ├── dashboard.js
│       ├── videos.js
│       └── permissions.js
├── supabase.example.txt         # Mẫu cấu hình kết nối Supabase
└── video-admin-docs.zip         # File nén toàn bộ tài liệu .MD
```

## 4. Hướng dẫn chạy Local (SQLite)

Yêu cầu: **Node.js >= 22.5** (khuyến nghị Node.js 24, có sẵn `node:sqlite`).

```bash
# Chạy server (tự động khởi tạo database SQLite và dữ liệu mẫu lần đầu)
node server/index.js
```

Mở trình duyệt tại: `http://localhost:3000`

## 5. Kết nối Supabase (Prompt 3)

Khi có thông tin dự án Supabase, tạo file `supabase.txt` ở thư mục gốc theo mẫu trong `supabase.example.txt` và xem hướng dẫn chi tiết trong `docs/SUPABASE_MIGRATION.md`.
