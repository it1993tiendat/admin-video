# UI/UX Specification — Light Mode Admin Portal

## 1. Phong cách thiết kế (Light Mode)
- **Nền chính (Page Background)**: `#F8FAFC` (Trắng xám dịu mắt)
- **Nền thẻ & Sidebar (Surface)**: `#FFFFFF` (Trắng tinh khiết)
- **Viền (Border)**: `#E2E8F0`
- **Màu nhấn chính (Primary)**: `#2563EB` (Xanh dương hiện đại) — Hover: `#1D4ED8`
- **Màu chữ chính**: `#0F172A` | **Chữ phụ**: `#64748B`
- **Trạng thái**:
  - Success / USER badge: `#10B981` (nền `#ECFDF5`)
  - Primary / ADMIN badge: `#2563EB` (nền `#EFF6FF`)
  - Danger / Delete: `#EF4444` (nền `#FEF2F2`)
- **Typography**: Font `Inter` / `Segoe UI` / system-ui, rõ nét, khoảng cách thoáng.

## 2. Bố cục trang quản trị (Admin Layout)
- **Sidebar bên trái** (cố định rộng `250px` trên desktop, thu gọn trên mobile):
  - Logo + tên hệ thống: **VideoAdmin**
  - Menu điều hướng:
    - `Dashboard` (`index.html`)
    - `Danh sách Video` (`videos.html`)
    - `Phân Quyền` (`permissions.html`) — **Chỉ render khi `user.role === 'ADMIN'`**
  - Khu vực tải tài liệu `.MD` (ZIP) & nút Đăng xuất.
- **Topbar phía trên**:
  - Tiêu đề trang hiện tại.
  - Badge hiển thị `username` + `role` (`ADMIN` / `USER`).

## 3. Các màn hình chính
1. **Auth Pages (`login.html`, `register.html`, `forgot-password.html`)**:
   - Căn giữa màn hình trên nền sáng nhẹ, thẻ trắng bo góc `16px`, đổ bóng mềm.
   - Có nút điền nhanh tài khoản demo (`admin1` hoặc `user1`) trên trang Login để tiện kiểm thử.
2. **Dashboard (`index.html`)**:
   - Hàng trên: 3 thẻ KPI (Tổng số video, Tổng lượt xem, Dung lượng Storage).
   - Hàng dưới:
     - Biểu đồ cột ngang/dọc: **Top 10 video nhiều lượt xem nhất** (Chart.js).
     - Biểu đồ đường: **Lượt xem theo Ngày / Tháng** với bộ chuyển đổi `Theo ngày` / `Theo tháng`.
3. **List Video (`videos.html`)**:
   - Thanh công cụ: Ô tìm kiếm, lọc theo danh mục, nút `+ Thêm Video`.
   - Bảng hiển thị: `ID`, `Thumbnail` (ảnh preview bo góc), `Title` + danh mục, `Views`, `Storage`, `Action` (nút `Edit` & `Delete`).
   - Modal thêm/sửa video mượt mà, không cần chuyển trang.
4. **Phân Quyền (`permissions.html`)**:
   - Thống kê nhanh: Tổng tài khoản, số lượng `ADMIN`, số lượng `USER`.
   - Bảng người dùng với dropdown hoặc nút chuyển đổi nhanh `USER` ↔ `ADMIN`, có toast thông báo thành công.
