# Product Requirements Document (PRD) — Video Admin Portal

## 1. Mục tiêu dự án
Xây dựng một hệ thống quản trị video (Admin Dashboard) đơn giản, trực quan, dễ học và dễ mở rộng cho lộ trình **Vibe Coding**:
- Sử dụng công nghệ web chuẩn: **HTML, CSS, JavaScript**.
- Lưu trữ dữ liệu bằng **SQLite** ở môi trường local và dễ dàng nâng cấp lên **Supabase**.
- Giao diện hiện đại theo phong cách **Light Mode** (nền trắng, tông sáng, dễ đọc).

## 2. Phân vai trò người dùng (RBAC)

| Vai trò | Quyền hạn |
| :--- | :--- |
| **ADMIN** | Toàn quyền xem Dashboard, quản lý danh sách Video (thêm/sửa/xóa), xem và sử dụng trang **Phân Quyền** để đổi role giữa `ADMIN` và `USER`. |
| **USER** | Xem Dashboard, xem và quản lý danh sách Video. **Không thấy** mục Phân Quyền trên thanh điều hướng và không được phép gọi API phân quyền (`403 Forbidden`). |

## 3. Yêu cầu chức năng chi tiết

### 3.1. Xác thực (Authentication)
- **Đăng nhập (`login.html`)**: Đăng nhập bằng `username` hoặc `email` cùng mật khẩu. Lưu phiên đăng nhập (session token) để xác thực các request sau.
- **Đăng ký (`register.html`)**: Cho phép tạo tài khoản mới (mặc định role `USER`), kiểm tra trùng `username` / `email`.
- **Quên mật khẩu (`forgot-password.html`)**: Cho phép nhập email để tạo mã đặt lại mật khẩu và cập nhật mật khẩu mới trực tiếp (mô phỏng luồng reset password đầy đủ).

### 3.2. Dashboard (`index.html`)
- **3 KPI Cards**:
  1. **Tổng số video** (tính tổng bản ghi trong bảng `videos`).
  2. **Tổng lượt xem** (tính tổng `views` của tất cả video).
  3. **Dung lượng Storage** (tính tổng `storage_mb`, tự động quy đổi MB / GB).
- **Biểu đồ cột (Bar Chart)**: Hiển thị **Top 10 video nhiều lượt xem nhất**.
- **Biểu đồ đường (Line Chart)**: Hiển thị **Lượt xem theo ngày** (14 ngày gần nhất) và **Lượt xem theo tháng** (6–12 tháng gần nhất) với nút chuyển đổi chế độ xem.

### 3.3. Danh sách Video (`videos.html`)
- Bảng dữ liệu hiển thị các cột: `ID`, `Thumbnail`, `Title`, `Danh mục`, `Views`, `Storage`, `Action (Edit, Delete)`.
- Hỗ trợ tìm kiếm theo tiêu đề, lọc theo danh mục (`video_categories`).
- Nút **Thêm Video**, modal **Chỉnh sửa Video (Edit)** và hộp thoại xác nhận **Xóa Video (Delete)**.

### 3.4. Trang Phân Quyền (`permissions.html`)
- Chỉ hiển thị trên Sidebar khi người dùng có `role === 'ADMIN'`.
- Hiển thị danh sách toàn bộ tài khoản (`admin1`, `user1` .. `user10`, và các tài khoản mới đăng ký).
- Cho phép Admin chuyển đổi trực tiếp role của tài khoản giữa `USER` và `ADMIN` (có bảo vệ tránh tự hạ quyền chính tài khoản Admin đang đăng nhập).
