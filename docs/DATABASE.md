# Database Design — Video Admin Portal

Hệ thống sử dụng **SQLite** (`database/app.db`) cho môi trường local và có file `database/supabase_schema.sql` tương thích **PostgreSQL / Supabase**.

## 1. Sơ đồ quan hệ thực thể (ERD)

```mermaid
erDiagram
    users {
        INTEGER id PK
        TEXT username UK
        TEXT email UK
        TEXT password_hash
        TEXT role "ADMIN | USER"
        TEXT created_at
    }
    video_categories {
        INTEGER id PK
        TEXT name UK
        TEXT slug UK
        TEXT description
        TEXT created_at
    }
    videos {
        INTEGER id PK
        TEXT title
        TEXT thumbnail
        INTEGER views
        REAL storage_mb
        INTEGER duration_sec
        INTEGER category_id FK
        INTEGER uploaded_by FK
        TEXT created_at
        TEXT updated_at
    }
    video_views_daily {
        INTEGER id PK
        INTEGER video_id FK
        TEXT view_date
        INTEGER view_count
    }
    password_reset_tokens {
        INTEGER id PK
        INTEGER user_id FK
        TEXT token UK
        TEXT expires_at
        INTEGER used
    }

    users ||--o{ videos : "uploads"
    video_categories ||--o{ videos : "categorizes"
    videos ||--o{ video_views_daily : "tracks_views"
    users ||--o{ password_reset_tokens : "requests_reset"
```

## 2. Chi tiết các bảng

### 2.1. `users`
Lưu trữ thông tin tài khoản và vai trò phân quyền (`ADMIN` hoặc `USER`).
- `id`: Khóa chính tự tăng.
- `username`: Tên đăng nhập duy nhất (`admin1`, `user1`..`user10`).
- `email`: Email duy nhất.
- `password_hash`: Mật khẩu đã băm bằng SHA-256 (có salt) để đảm bảo an toàn cơ bản.
- `role`: Ràng buộc `CHECK (role IN ('ADMIN', 'USER'))`, mặc định `'USER'`.
- `created_at`: Thời gian tạo tài khoản.

### 2.2. `video_categories`
Lưu trữ danh mục phân loại video (ví dụ: *Vibe Coding*, *Web Development*, *Database & SQL*, *AI & Automation*, *UI/UX Design*).
- `id`, `name`, `slug`, `description`, `created_at`.

### 2.3. `videos`
Lưu trữ danh sách video quản trị.
- `id`: Khóa chính.
- `title`: Tiêu đề video.
- `thumbnail`: Đường dẫn ảnh thu nhỏ (URL hoặc ảnh SVG nội bộ).
- `views`: Tổng lượt xem.
- `storage_mb`: Dung lượng lưu trữ (tính bằng MB).
- `duration_sec`: Thời lượng video (giây).
- `category_id`: Khóa ngoại tham chiếu `video_categories(id)`.
- `uploaded_by`: Khóa ngoại tham chiếu `users(id)`.
- `created_at`, `updated_at`.

### 2.4. `video_views_daily`
Lưu dữ liệu lượt xem theo ngày để vẽ biểu đồ đường (Line Chart) theo ngày và tổng hợp theo tháng trên Dashboard.

### 2.5. `password_reset_tokens`
Lưu mã OTP/token tạm thời phục vụ chức năng **Quên mật khẩu**.

## 3. Dữ liệu khởi tạo (Seed Data)
- **Tài khoản**:
  - `admin1` (`admin1@gmail.com`, mật khẩu `123456`, role `ADMIN`)
  - `user1` đến `user10` (`user1@gmail.com` .. `user10@gmail.com`, mật khẩu `123456`, role `USER`)
- **Danh mục**: 5 danh mục mẫu.
- **Video**: 12 video mẫu có lượt xem và dung lượng thực tế để hiển thị đẹp ngay trên Top 10 Bar Chart và trang List Video.
- **Lượt xem lịch sử**: Dữ liệu lượt xem theo ngày trong 6 tháng gần nhất phục vụ Line Chart (chế độ Ngày / Tháng).
