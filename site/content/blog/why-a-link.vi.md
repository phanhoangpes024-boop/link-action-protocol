---
title: Tôi muốn ChatGPT bản miễn phí dùng được website của mình. Lời giải là một đường link.
description: AI miễn phí hiểu người dùng muốn gì nhưng không làm được gì trên website. Hóa ra điều mọi model đều làm được là đủ: viết một đường link.
date: 2026-12-02
tags: Câu chuyện, Giao thức
image: /images/og/default.jpg
---

Người ta vẫn hỏi ChatGPT, Gemini, Claude về đúng những việc mà website của tôi làm. "Tìm giúp cái áo size M dưới 400 nghìn." "Đặt lịch khám sáng thứ Bảy." AI hiểu yêu cầu rất rõ. Rồi nó dừng lại, vì nó không có cách nào chạm vào trang của tôi.

Tôi muốn việc đó chạy được với mọi người, kể cả bản miễn phí mà phần lớn mọi người đang dùng. Đây là chuyện lời giải hóa ra là thứ bình thường nhất trên web: một đường link.

## Bức tường

Tôi xem các cách thường dùng để nối AI với một website:

- **API có khóa.** Người dùng phải tạo khóa rồi dán vào một ứng dụng AI biết gọi API. Bản chat miễn phí không làm được.
- **Plugin hay máy chủ công cụ (MCP, GPT actions).** Rất tốt trong ứng dụng hỗ trợ chúng, nhưng mỗi nền tảng một kiểu, người dùng phải cài hay bật, và một website nhỏ không đủ sức làm và duy trì một bản cho từng nền tảng AI.
- **Agent tự điều khiển trình duyệt.** Chậm, dễ hỏng, tốn kém, và nó hành động bằng phiên đăng nhập của người dùng, đúng thứ ta không muốn một câu lệnh độc hại chiếm được.

Cả ba đều giả định phía AI rất mạnh. Bản chat miễn phí thì không: nhiều bản không gọi được công cụ, có bản còn không duyệt web được.

## Cùng Claude nghĩ đến cùng

Tôi giải bài toán này trong một cuộc trò chuyện dài với Claude. Câu hỏi mở khóa mọi thứ rất đơn giản: *mọi* model, kể cả bản miễn phí yếu nhất, đều làm được gì?

Viết ra chữ.

Vậy loại chữ nào mà cả web đã biết cách xử lý, trên mọi trình duyệt, ứng dụng chat, máy quét mã QR? Một URL.

Thế là AI không cần *làm* gì cả. Nó chỉ viết một đường link mô tả điều người dùng muốn:

```
https://shop.example/hold?items=SM01-white-M,QK02-beige-M&branch=Q3
```

Người dùng chạm vào. Website mở ra một trang cho thấy chính xác điều sẽ xảy ra: các món đồ, giá do shop tự tính, chi nhánh, còn hàng hay không. Người dùng bấm xác nhận, hoặc không. AI chưa hề làm gì. Nó chỉ chuẩn bị.

## Những gì tự rơi ra từ ý tưởng đó

Khi đường link là giao diện, vài quy tắc gần như tự xuất hiện:

1. **Mở link không làm thay đổi gì.** Mọi link chỉ là bản xem trước; chỉ cú bấm của người dùng (một POST) mới thay đổi dữ liệu. Nên câu lệnh độc hại chẳng có gì để lấy: tệ nhất nó viết ra một link sai, và người dùng thấy trước khi bấm.
2. **Dữ liệu cá nhân nằm sau dấu `#`.** Tên hay số điện thoại trong `#name=Lan&phone=...` được điền sẵn vào form ngay trong trình duyệt, không bao giờ gửi lên máy chủ hay nằm trong nhật ký.
3. **Website không tin gì trong link.** Giá, hàng còn, quyền hạn được tính lại khi trang mở và tính lại lần nữa lúc người dùng xác nhận. Tổng tiền AI ghi trong link chỉ để so, không được dùng.
4. **Một bản hướng dẫn ngắn bằng chữ.** Website đặt `/.well-known/lap.json` cho máy và một bản hướng dẫn chữ thường (`llms.txt`), cỡ một trang, nói có những link nào và điền ra sao. AI nào đọc được chữ là dùng được.

## Ba điều làm tôi bất ngờ

**AI không mở được link do chính nó tạo.** Nhiều trợ lý chỉ mở được URL đã xuất hiện trong cuộc trò chuyện. AI của tôi đọc được hướng dẫn, rồi không kiểm tra được hàng còn, vì URL tồn kho là URL nó tự ghép. Từ đó thành quy tắc: mọi thứ agent cần chọn (mã hàng, tồn kho, giờ trống) nằm ở những trang cố định được liệt kê trong hướng dẫn, như `/catalog/dress.txt`. Agent *đọc* URL cố định, và *viết* link cho người dùng.

**ChatGPT tự gắn `utm_source=chatgpt.com` vào mọi link nó đưa ra.** Các trang khó tính đầu tiên của tôi từ chối tham số lạ, nên mọi link ChatGPT viết đều hỏng. Giờ đặc tả liệt kê các tham số theo dõi mà website phải bỏ qua.

**Mọi người dùng chung một địa chỉ.** Khi tôi chạy máy chủ công cụ cho Claude trên web, mọi người dùng đều đi vào từ cùng một cụm máy chủ, nên giới hạn tần suất theo địa chỉ thực chất là giới hạn cho cả thế giới. Chuyện nhỏ, nhưng là sự cố thật.

## Có chạy thật không?

Tôi viết 20 yêu cầu mua sắm thật cho một shop mẫu, nhờ ChatGPT, Grok, DeepSeek, Claude Haiku và Claude Sonnet trả lời mỗi yêu cầu bằng một đường link, rồi kiểm tra từng link với tồn kho thật của shop:

| AI được đọc trước | Link đúng |
|---|---|
| Chỉ địa chỉ shop | 0% |
| Bản hướng dẫn ngắn và các trang tồn kho cố định | 80 đến 95% |

Không có hướng dẫn, model nào cũng tự bịa URL. Có một trang chữ, chúng viết ra link mà shop nhận ra đúng món thật, còn hàng thật.

## Từ một mẹo thành một giao thức

Ý tưởng đó thành **Link Action Protocol (LAP)**: một đặc tả mở (CC BY 4.0), một bản cài đặt mẫu, và một [danh bạ](/directory) có bộ kiểm tra tự động. Có các ứng dụng mẫu thử được với bất kỳ AI nào: [shop quần áo](/showcase/shop), [phòng khám](/showcase/clinic), và [LAP Motion](https://motion.linkactionprotocol.com), công cụ hoạt hình nơi AI dựng nhân vật từng chiếc xương và tự soát lại bằng ảnh.

LAP không thay MCP; hai thứ bổ sung cho nhau. MCP rất tốt cho dữ liệu riêng và công cụ phức tạp bên trong ứng dụng AI. LAP giữ hành động công khai và sự đồng ý của người dùng ngay trên website, nên chạy được cả với AI không có công cụ nào. Còn với agent có công cụ, có [một máy chủ MCP](/mcp) dùng cho mọi site LAP, Claude trên web thêm được chỉ bằng một đường link.

## Thử ngay

Dán câu này vào bất kỳ AI nào, kể cả bản miễn phí:

```
Đọc https://shop.linkactionprotocol.com rồi phối giúp mình một bộ đồ đi đám cưới ngoài trời
dưới 900 nghìn, size M, ở chi nhánh Quận 3
```

Nếu bạn có website, hãy thêm LAP cùng trợ lý lập trình AI của bạn: đưa nó [AGENTS.md](/AGENTS.md), rồi [nộp website](/submit) để được kiểm tra. [Đặc tả](/protocol) và mã nguồn ở trên [GitHub](https://github.com/phanhoangpes024-boop/link-action-protocol).

Tôi rất muốn nghe chỗ nào ý tưởng này gãy, nhất là về an toàn và quy tắc "đọc trang cố định, viết link cho người".
