# Hướng Dẫn Chuyển Đổi Sang Supabase (Prompt 3)

Hệ thống hiện đang chạy sẵn với **SQLite** ở môi trường local, đồng thời đã chuẩn bị sẵn cấu trúc để chuyển sang **Supabase** ngay khi bạn bổ sung file `supabase.txt`.

## 1. Tạo file `supabase.txt` ở thư mục gốc (`Buoi7/supabase.txt`)

Tham khảo mẫu trong `supabase.example.txt`:

```env
SUPABASE_URL=https://<your-project-ref>.supabase.co
SUPABASE_ANON_KEY=<your-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>
DATABASE_URL=postgresql://postgres:<password>@db.<your-project-ref>.supabase.co:5432/postgres
```

> **Lưu ý bảo mật**: Không commit file `supabase.txt` chứa key thật lên GitHub công khai (đã được thêm sẵn vào `.gitignore`).

## 2. Tạo bảng trên Supabase
1. Mở **Supabase Dashboard** → **SQL Editor**.
2. Copy toàn bộ nội dung file `database/supabase_schema.sql` và nhấn **Run**.
3. Schema sẽ tự động tạo các bảng `users`, `video_categories`, `videos`, `video_views_daily`, `password_reset_tokens` cùng dữ liệu khởi tạo (`admin1`, `user1`..`user10`).

## 3. Kích hoạt chế độ Supabase
- Server (`server/db.js`) tự động đọc file `supabase.txt` khi khởi động:
  - Nếu chưa có `supabase.txt` (hoặc chưa điền thông tin thật) → chạy bằng **SQLite** (`database/app.db`).
  - Khi đã có `supabase.txt` hợp lệ → thông báo nhận diện cấu hình Supabase để chuyển sang kết nối Supabase REST/PostgreSQL.
