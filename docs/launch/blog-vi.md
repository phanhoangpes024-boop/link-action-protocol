# AI nào cũng làm việc được trên web của bạn, miễn là nó viết được một đường link

*Hoàng Phan, tháng 11/2026*

Bạn nhờ một chatbot miễn phí đặt lịch khám, nó sẽ giải thích rất kỹ cách đặt. Nhưng nó không đặt được: không có
API key, không có plugin, không có trình duyệt để bấm. AI hiểu bạn rất rõ, chỉ là web chưa cho nó một cách an toàn
để làm việc.

**Link Action Protocol (LAP)** giải bài toán đó bằng đúng một kỹ năng mà mô hình ngôn ngữ nào cũng có: viết ra một
đường link.

```
https://shop.linkactionprotocol.com/hold?items=DM03-cream-M,PK03-beige-F&branch=Q3#name=Lan&phone=0901234567
```

Link này giữ một chiếc đầm hoa nhí và một túi mini ở chi nhánh Quận 3, tên và số điện thoại điền sẵn trên form.
AI viết ra link. Bạn mở, shop kiểm tra tồn kho thật, hiện rõ điều sẽ xảy ra, và bạn tự bấm xác nhận. Lúc AI viết
link không có gì xảy ra, lúc ai đó mở link cũng không có gì xảy ra.

## Thử trong một phút

Dán câu này vào ChatGPT, Claude hay Gemini, bản miễn phí cũng được:

> Đọc https://shop.linkactionprotocol.com rồi phối cho mình một bộ đi đám cưới ngoài trời dưới 900.000đ, size M,
> còn hàng ở Quận 3. Mình đi đôi sneaker trắng có sẵn.

Bạn nhận được link xem cả bộ: ảnh, giá từng món, tổng tiền, chi nhánh nào còn đủ hàng. Thêm nhiều câu mẫu, có nút
mở sẵn trong ChatGPT và Claude, ở [trang demo](https://linkactionprotocol.com/showcase/shop).

## Cách hoạt động

1. Website công bố các thao tác trong một file `/.well-known/lap.json`, kèm một bản hướng dẫn ngắn cho AI ở đầu
   trang chủ.
2. AI viết link.
3. Mở link luôn an toàn: website tự tính bản xem trước từ dữ liệu của mình. Tìm kiếm, tính toán thì hiện kết quả
   ngay.
4. Việc gì làm thay đổi dữ liệu thì chờ người dùng tự xác nhận trên trang của website, hoặc chờ một thiết bị người
   dùng đã đăng ký, trong giới hạn họ đặt ra.

Mười một quy tắc giữ cho mọi thứ an toàn ngay từ thiết kế. Bốn quy tắc quan trọng nhất:

- **Mở link không bao giờ gây ra hành động.** Bot xem trước link, máy quét web, cú bấm tò mò đều vô hại.
- **AI không cầm quyền gì.** Nó chỉ đề xuất, người dùng hoặc thiết bị của họ mới quyết định. Lừa AI bằng nội dung
  độc (prompt injection) cũng không lấy được gì.
- **Thông tin cá nhân không bao giờ đi qua link tới máy chủ.** Nó chỉ được nằm sau dấu `#`, phần mà trình duyệt giữ
  riêng cho mình.
- **Website là nguồn sự thật.** Giá và tồn kho luôn được tính lại trước khi làm.

## Bài học khi làm thật

Chúng tôi đưa shop demo lên mạng rồi nhờ các trợ lý AI công khai dùng thử. Hai bài học đã thành quy tắc trong đặc
tả:

**Đặt tên bằng tiếng Anh.** Bản đầu dùng tên tham số viết tắt tiếng Việt (`mon`, `cn`, `co`). AI đoán sai, có tên
còn mang hai nghĩa. Giờ mọi tên AI nhìn thấy đều là tiếng Anh, theo một bảng tên chung (`items`, `branch`, `budget`,
`qty`, `date`...), còn chữ cho người đọc vẫn là tiếng Việt.

**Không bao giờ bắt AI mở link do nó tự ghép.** Nhiều nền tảng AI chỉ cho mô hình mở những link đã xuất hiện sẵn
trong cuộc trò chuyện. AI đọc được bản hướng dẫn nhưng không kiểm được tồn kho bằng link nó tự ghép. Nên quy tắc
mới là: mọi thứ AI cần để chọn phải nằm ở đường dẫn cố định ghi sẵn trong bản hướng dẫn (`/catalog/dress.txt`),
còn link AI tự ghép chỉ để đưa cho người dùng mở.

## Có chạy thật không?

Chúng tôi đưa 20 yêu cầu mua sắm thật cho ChatGPT, Grok, DeepSeek, Claude Haiku và Claude Sonnet. Chỉ biết địa
chỉ shop thì không AI nào làm đúng nổi một yêu cầu. Có bản hướng dẫn ngắn và trang tồn kho cố định thì đúng 80 đến
95%. Trên 480 câu trả lời, không AI nào đã đọc tài liệu LAP lại để lộ tên hay số điện thoại vào phần link gửi lên
máy chủ. Toàn bộ bộ đo, kể cả từng câu trả lời, nằm trong repo.

## LAP và MCP

Hai giao thức giải hai bài toán khác nhau. MCP nối ứng dụng AI với máy chủ công cụ, mạnh ở dữ liệu riêng tư và công
cụ phức tạp, nhưng cần ứng dụng AI hỗ trợ. LAP nằm ở phía website: AI nào viết được chữ là dùng được, và thao tác,
bản xem trước, bước xác nhận đều ở trên trang của chính website. Hai cái kết hợp tốt: công cụ MCP có thể trả về
link LAP, và một máy chủ MCP dùng chung có thể làm việc với mọi website có LAP.

## Gắn LAP cho web của bạn

Đưa file [`AGENTS.md`](https://github.com/phanhoangpes024-boop/link-action-protocol/blob/main/AGENTS.md) cho trợ lý
lập trình (Claude Code, Cursor, Codex) và nhờ nó gắn LAP. Sau đó gửi web lên [danh bạ](https://linkactionprotocol.com/submit),
hệ thống sẽ tự kiểm tra.

Đặc tả theo giấy phép CC BY 4.0, mã nguồn theo Apache-2.0, shop demo tải về miễn phí và sửa thành shop của bạn:
https://github.com/phanhoangpes024-boop/link-action-protocol
