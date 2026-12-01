# LAP Krita

AI chuẩn bị một link. Trang cục bộ hiển thị ảnh trước/sau. Khi người dùng xác nhận, Krita mở kết quả thành **tài liệu mới có layer**. Bản gốc được giữ nguyên, không tự lưu đè file.

Đã chọn ba action: `document.inspect` (read, R0), `document.create` và `document.edit` (propose, R1). Mục tiêu conformance: L2 theo `spec/PROTOCOL.md`. Không có execute hoặc grants.

## Cài trên Windows

Đóng Krita trước khi cài:

```powershell
python krita/install.py
```

Script chỉ chép plugin `lap_krita` vào thư mục tài nguyên Krita của người dùng và bật khóa `enable_lap_krita` trong `%LOCALAPPDATA%/kritarc`. Cấu hình cũ và phiên bản plugin cũ được sao lưu trước khi thay đổi. Không cần quyền quản trị, MCP server, API key hoặc gói Python ngoài.

Mở Krita, chọn **Tools → Scripts → LAP · Mở trang xem trước**:

- Trang chính: http://127.0.0.1:8796/
- Hướng dẫn cho AI: http://127.0.0.1:8796/llms.txt
- Manifest: http://127.0.0.1:8796/.well-known/lap.json
- Tài liệu được chia sẻ: http://127.0.0.1:8796/documents.txt
- Bảng lệnh: http://127.0.0.1:8796/commands.txt

Hoặc tạo ZIP để dùng **Tools → Scripts → Import Python Plugin from File**:

```powershell
node krita/build.mjs
```

File: `krita/dist/lap_krita-0.1.0.zip`. Sau khi import, bật **LAP Krita** ở Python Plugin Manager và khởi động lại Krita. ZIP chỉ chứa plugin, không chứa trình kiểm thử hoặc MCP.

## Thử ngay

```text
http://127.0.0.1:8796/create?ops=layer:sky;gradient:navy/teal;layer:sun;ellipse:440/100/180/180,color=coral;layer:hills;polygon:0/768|0/530|260/350|500/580|768/400|768/768,color=navy
```

Chữ trong tranh chỉ nằm trong fragment:

```text
http://127.0.0.1:8796/create?ops=text:0,at=50/100,size=48,color=navy#text=Hello
```

Trang đọc fragment vào ô sửa được, đánh dấu nội dung đã điền và xóa fragment khỏi thanh địa chỉ. Chữ được ghép vào ảnh ngay trong trình duyệt; trước xác nhận chỉ gửi digest và số dòng, không gửi nội dung. Khi người dùng bấm áp dụng, trang mới gửi chữ qua POST tới `/commit` được khai báo trong manifest. Bản xem trước chỉ giữ trong bộ nhớ tối đa 10 phút, tối đa 16 phương án. Không ghi nội dung chữ vào query, access log hoặc biên nhận. Trình duyệt và Krita dùng cùng font và bố cục, nhưng nét chữ có thể khác nhẹ giữa hai bộ rasterizer.

Để sửa một tài liệu đang mở: chọn **LAP · Chia sẻ tài liệu đang mở** trong Krita và đồng ý ở hộp thoại. Read pages chỉ công khai mã tài liệu, mã layer, kích thước, trạng thái và ảnh đã được cho phép. Không công khai tên tài liệu, tên layer gốc hoặc đường dẫn. Chọn **LAP · Ngừng chia sẻ tài liệu** để thu hồi; thao tác này xóa các bản xem trước đang giữ. Tắt kết nối cũng thu hồi chia sẻ.

Tài liệu mới do người dùng xác nhận qua LAP được đưa vào danh sách chia sẻ để AI có thể tiếp tục đề xuất bước kế tiếp. Đóng tài liệu thì nó không còn đọc được qua LAP. Biên nhận chỉ giữ trạng thái và metadata kết quả.

## Phạm vi bản 0.1

- Layer mới, chọn layer theo mã, độ mờ, ẩn/hiện, di chuyển, chế độ hòa trộn và nhân bản.
- Hình chữ nhật bo góc, ellipse, đường thẳng, polygon, nét vẽ nhiều điểm, gradient và chữ Unicode.
- Các lệnh text đặt cuối phương án, trên một layer mới trên cùng với độ mờ/chế độ hòa trộn mặc định. Nhân bản hiện hỗ trợ paint layer.
- 32–2048 pixel mỗi chiều, tối đa 32 layer và 100 lệnh mỗi phương án.
- Tài liệu RGBA/U8, profile `sRGB-elle-V2-srgbtrc.icc`, paint layer và group layer tĩnh; mỗi layer tối đa 4.194.304 pixel. Mask, vector layer, animation và profile khác được từ chối trước khi chia sẻ. Không tự chuyển đổi tài liệu của người dùng.
- `document.edit` mở bản sao có layer; không thay trực tiếp bản gốc và không hứa gom thao tác thành một bước Ctrl+Z. Đóng tab kết quả để bỏ phương án, hoặc lưu `.kra` để giữ lại.
- Không hỗ trợ mở đường dẫn bất kỳ, xóa file, chạy Python/AutoLISP, plugin ngoài hoặc tải tài nguyên từ URL.
- Khóa idempotency và biên nhận được lưu dưới thư mục dữ liệu riêng `lap-krita` của Krita, tối đa 10.000 khóa. Khóa được ghi trước khi mở kết quả. Nếu tiến trình bị dừng giữa thao tác và lần ghi kết quả cuối, gửi lại cùng khóa trả biên nhận `executing`, không chạy lại thao tác; người dùng kiểm tra các tab trong Krita trước khi tạo phương án mới.

## Quyền xác nhận

GET/HEAD chỉ đọc hoặc dựng bản xem trước tạm, không mở tab hay lưu file. POST `/commit` cần Origin chính xác, cookie SameSite và CSRF của trang, một phương án chưa hết hạn, `seen_version`, cùng Idempotency-Key. Commit kiểm tra lại metadata và pixel của tài liệu nguồn, kể cả pixel ẩn và ngoài canvas. Nếu nguồn thay đổi, trả 409 `changed` để xem trước lại.

Các kiểm tra trình duyệt chặn yêu cầu từ website khác; chúng không phải một ranh giới ngăn phần mềm hoặc agent đã có toàn quyền điều khiển máy người dùng. Bản này không cấp quyền tự áp dụng cho agent.

## Kiểm thử

```powershell
node --test test/krita.test.js
npm test
```

Bộ kiểm thử Python dùng HTTP thật để kiểm tra GET an toàn, tracking params, soft failures, JSON không chứa nội dung riêng, replay, nguồn thay đổi, biên nhận bền qua restart, CSRF và Host. Node xác thực manifest và resolution theo schema của repo. Thay đổi cấu hình trong test chứng minh các bề mặt discovery cùng cập nhật.

Kiểm thử trong Krita thật dùng plugin tạm `tests/native_plugin/`, cài bằng `python krita/tests/install_smoke.py` khi Krita đã đóng. Đặt `LAP_KRITA_SMOKE_OUTPUT` trỏ vào file kết quả trước khi mở Krita; plugin chỉ tạo tài liệu tổng hợp và đóng đúng các tài liệu nó tạo. Plugin này không nằm trong ZIP phát hành. Sau kiểm thử, tắt `enable_lap_krita_smoke` và gỡ riêng hai mục `lap_krita_smoke` trong thư mục `pykrita`.

Với plugin LAP đang chạy, kiểm thử trình duyệt thật:

```powershell
node krita/tests/browser.mjs
```

Mặc định dùng Chrome trên Windows; đặt `CHROME_PATH` nếu khác. Kết quả và ảnh desktop/mobile nằm trong `krita/test-output/` (không đưa vào Git).

## Tài liệu tham khảo đã học

- [cyyprezz/krita-codex-mcp](https://github.com/cyyprezz/krita-codex-mcp), commit `f2ca27a6872bdc7fe2267c485d5fa62fbb68c2a7`: nguồn tham khảo chính về điều phối Qt, metadata/layer, kiểm tra runtime và xử lý ảnh.
- [SanSaSane/krita-mcp](https://github.com/SanSaSane/krita-mcp), commit `edc458d5c1e8990454a9da5c616dbc3c8b55821f`: so sánh vòng vẽ/nhìn/sửa và cấu trúc plugin gọn.

Phần LAP được viết riêng, không phân phối mã nguồn MCP hay các phụ thuộc MCP của hai dự án. Dùng giấy phép có sẵn của repository này; không bổ sung điều khoản pháp lý mới.
