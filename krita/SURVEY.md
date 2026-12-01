# Khảo sát LAP Krita

Ngày: 2026-11-30. Chỉ khảo sát trước khi triển khai.

| Mục | Kết quả |
| --- | --- |
| Stack | Krita 5.2.16 trên Windows; Python 3.10 và PyQt5 đi kèm. Plugin Python; HTTP cục bộ bằng thư viện chuẩn; không có cơ sở dữ liệu ngoài. |
| Điểm gây hiệu ứng | Tạo tài liệu, sửa layer, vẽ, lưu và xuất file. Bản đầu chỉ mở tài liệu mới sau POST xác nhận; không lưu đè file. |
| Dữ liệu | Tài liệu và layer lấy từ API Krita trên luồng Qt chính. Chỉ tài liệu người dùng chủ động chia sẻ trong Krita được đưa vào read pages. Không công khai tên file, đường dẫn hoặc tên layer gốc. |
| Xác thực | Chưa có LAP Krita. Bổ sung bind loopback, Host allowlist, kiểm tra Origin trên POST, token xác nhận gắn với phương án, idempotency và giới hạn kích thước. Đây không phải ranh giới ngăn một agent có quyền điều khiển toàn bộ máy. |
| Discovery AI | Chưa có. Sinh manifest, llms.txt, HTML và bảng lệnh từ một cấu hình. |

## Tham khảo

- Chính: https://github.com/cyyprezz/krita-codex-mcp  -  xử lý trên Qt main thread, kiểm tra khả năng runtime, ID layer ổn định, đọc ảnh, xử lý lỗi và kiểm thử. Không cài MCP hay sao chép toàn bộ máy chủ.
- So sánh: https://github.com/SanSaSane/krita-mcp  -  vòng vẽ/nhìn/sửa và cách đóng gói plugin gọn.
- Chuẩn: ../spec/PROTOCOL.md, mục 0–8 và 12.

## Phạm vi đã duyệt

Người dùng duyệt tên `document.inspect` (R0), `document.create` (R1), `document.edit` (R1) trong chat. Không có execute, grant hoặc R3.

Mọi sửa đổi được mở thành bản mới có layer sau xác nhận; bản gốc được giữ lại. Lệnh hình học trong query, nội dung chữ trong fragment. GET không mở tab, lưu file hay tạo receipt. Kiểm tra lại tài liệu và nội dung trước commit. Thử nghiệm dùng tài liệu tổng hợp, không đọc tranh riêng của người dùng.
