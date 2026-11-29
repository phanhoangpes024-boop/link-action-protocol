# Lịch Mộc

Lịch Mộc là bản minh họa đặt lịch khám bằng LAP với giao diện và thương hiệu riêng. Các cơ sở, chuyên khoa và khung giờ trong danh mục là dữ liệu minh họa. Đặt lịch chỉ giữ một khung giờ trong cơ sở dữ liệu của bản demo.

## Khảo sát Medpro

| Hạng mục | Quan sát từ các trang công khai |
| --- | --- |
| Giao diện | Trang chủ công khai danh mục cơ sở và dịch vụ, kèm các lối vào đặt khám. |
| Luồng thao tác | Người dùng có thể bắt đầu từ cơ sở hoặc chuyên khoa. Các trang hướng dẫn giới thiệu đặt lịch, xem phiếu và hủy phiếu. |
| Dữ liệu | Danh mục cơ sở và chuyên khoa có liên kết công khai. Cách lưu lịch và kiểm tra chỗ trống bên trong Medpro chưa được xác minh. |
| Xác thực | `robots.txt` liệt kê các vùng hồ sơ, giao dịch và API. Cơ chế session và CSRF nội bộ chưa được xác minh. |
| Khám phá LAP | Chưa xác minh được manifest LAP hay guide tại hai đường dẫn chuẩn trên Medpro. |

[Trang Medpro](https://medpro.vn/) · [Hướng dẫn đặt lịch](https://medpro.vn/huong-dan/dat-lich-kham) · [robots.txt](https://medpro.vn/robots.txt)

## Chạy trên máy

Từ thư mục gốc của repo, chạy các lệnh sau với Node.js 22.13 trở lên.

```sh
npm install
npm --prefix clinic install
npm --prefix clinic run dev
```

Mở [Lịch Mộc](http://127.0.0.1:4378/). SQLite nằm trong thư mục `clinic/data/`. Bản triển khai Sites dùng Cloudflare D1 với cùng ràng buộc cho khung giờ và khóa idempotency.

## Hành động LAP

| Action | Rủi ro | Luồng |
| --- | --- | --- |
| `availability.read` | R0 | Đọc lịch theo chuyên khoa và ngày. |
| `booking.create` | R2 | Xem trước lịch, xác nhận bằng POST và nhận phiếu mẫu. |

Manifest ở [/.well-known/lap.json](http://127.0.0.1:4378/.well-known/lap.json) chứa các liên kết mẫu cập nhật theo lịch. Guide ở [/llms.txt](http://127.0.0.1:4378/llms.txt) dẫn tới danh mục và các trang lịch cố định. Người dùng có thể dùng tên mẫu qua fragment; tên chỉ phục vụ xác nhận và không lưu trong phiếu.

```sh
node --test clinic/clinic.test.js
npm test
npm --prefix clinic run build
```

Kiểm tra trình duyệt cần Chrome hoặc `CHROME_PATH` trỏ đến trình duyệt Chromium.
