# REST API Specification — Video Admin Portal

Base URL (local): `http://localhost:3000/api`

Tất cả các endpoint yêu cầu đăng nhập đều gửi header:
```http
Authorization: Bearer <token>
```

## 1. Authentication

| Method | Endpoint | Mô tả | Auth |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Đăng nhập bằng `identifier` (username hoặc email) và `password`. Trả về `{ token, user }`. | Public |
| `POST` | `/api/auth/register` | Đăng ký tài khoản mới (`username`, `email`, `password`). Mặc định role `USER`. | Public |
| `POST` | `/api/auth/forgot-password` | Gửi `email` để tạo mã reset 6 số. | Public |
| `POST` | `/api/auth/reset-password` | Xác nhận `email`, `token`, `newPassword` để đổi mật khẩu. | Public |
| `GET` | `/api/auth/me` | Lấy thông tin người dùng hiện tại từ token. | Bearer |
| `POST` | `/api/auth/logout` | Hủy phiên đăng nhập hiện tại. | Bearer |

## 2. Dashboard Analytics

| Method | Endpoint | Mô tả | Auth |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/dashboard/summary` | Trả về `totalVideos`, `totalViews`, `totalStorageMb`, `top10Videos`, `viewsByDay`, `viewsByMonth`. | Bearer |

## 3. Videos & Categories

| Method | Endpoint | Mô tả | Auth |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/categories` | Lấy danh sách toàn bộ `video_categories`. | Bearer |
| `GET` | `/api/videos` | Lấy danh sách video (hỗ trợ query `?search=&categoryId=`). | Bearer |
| `POST` | `/api/videos` | Thêm mới một video (`title`, `thumbnail`, `views`, `storage_mb`, `category_id`). | Bearer |
| `PUT` | `/api/videos/:id` | Cập nhật thông tin video theo `id`. | Bearer |
| `DELETE` | `/api/videos/:id` | Xóa video theo `id`. | Bearer |

## 4. Phân Quyền (Role Management — ADMIN Only)

| Method | Endpoint | Mô tả | Auth |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/users` | Lấy danh sách tất cả tài khoản và role hiện tại. Trả `403` nếu không phải `ADMIN`. | ADMIN |
| `PATCH` | `/api/users/:id/role` | Cập nhật role của user thành `ADMIN` hoặc `USER`. Body: `{ "role": "ADMIN" | "USER" }`. | ADMIN |
