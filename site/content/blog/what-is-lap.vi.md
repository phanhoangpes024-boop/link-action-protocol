---
title: LAP là gì? Cho AI làm việc trên web bằng một đường link
description: Link Action Protocol để bất kỳ AI nào chuẩn bị một việc trên website chỉ bằng cách viết URL. Website cho xem trước, người dùng quyết định. Không cần khóa API hay plugin.
date: 2026-11-29
tags: Giao thức, Bắt đầu
image: /images/og/default.jpg
---

**Link Action Protocol (LAP) là giao thức mở cho phép bất kỳ trợ lý AI nào làm việc trên website bằng cách viết một đường link.** AI không cần khóa API, plugin hay máy chủ công cụ. Website mở link, cho người dùng thấy chính xác điều sẽ xảy ra, và người dùng quyết định.

## Một ví dụ trong 10 giây

Bạn nhắn cho AI: "đặt giúp tôi lịch khám tổng quát sáng thứ Bảy". AI trả lời bằng một đường link:

```
https://clinic.example/book?service=checkup&date=2026-12-05&time=09:00
```

Bạn bấm vào. Trang của phòng khám mở ra, đã điền sẵn dịch vụ, ngày và giờ, kiểm tra lịch còn trống, rồi chờ bạn xác nhận. AI không tự đặt gì cả.

## Vì sao lại là đường link

Mô hình AI nào cũng viết được văn bản, kể cả bản miễn phí không duyệt web được. Đường link là thứ văn bản mà mọi trình duyệt, ứng dụng nhắn tin và mã QR đều hiểu. Nên LAP không cần cài gì thêm ở phía AI.

| Cách làm | AI cần gì | Ai giữ quyền |
|---|---|---|
| Khóa API, máy chủ công cụ | Gọi công cụ, cài đặt máy chủ | Ứng dụng AI |
| AI tự bấm trong trình duyệt | Trình duyệt điều khiển được | AI |
| LAP | Chỉ cần viết được chữ | Người dùng, trên chính website |

## Mở link có an toàn không

Có. Mở một link LAP chỉ là thao tác đọc: trang có thể hiện kết quả hoặc bản xem trước, nhưng không ghi dữ liệu, không gửi gì đi và không bật thiết bị nào. Việc gì làm thay đổi thật thì người dùng phải bấm xác nhận, còn việc liên quan tới tiền thì lần nào cũng phải xác minh.

## Xem tận mắt

Bốn ứng dụng mẫu chạy hoàn toàn bằng link do AI viết:

- [Cửa hàng nếp.](/showcase/shop): tìm đồ, phối bộ, giữ đồ để thử.
- [Phòng khám Lịch Mộc](/showcase/clinic): xem lịch trống và đặt khám.
- [Mê Lộ](/showcase/maze): AI tạo màn mê cung 3D, gửi cho bạn bè chơi.
- [Nhà Mơ](/showcase/house): gửi ảnh bản vẽ, nhận nhà 3D.

Muốn thêm LAP vào website của bạn, hãy đọc [tài liệu giao thức](/protocol) hoặc đưa [AGENTS.md](/AGENTS.md) cho trợ lý lập trình AI.
