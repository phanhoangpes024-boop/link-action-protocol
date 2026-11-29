# Mê Lộ

Mê cung 3D góc nhìn thứ nhất sinh ra từ một đường link. Không có cơ sở dữ liệu: link chính là màn chơi, gửi link là gửi màn.

Đây là ứng dụng mẫu cho kiểu hành động `render` (R0) của LAP: trợ lý AI viết một link ngắn, người dùng mở là chơi, không cần xác nhận gì.

## Hành động LAP

| Action | Rủi ro | Link |
| --- | --- | --- |
| `maze.play` | R0 | `/play?seed=WORD&size=8&theme=castle&keys=1&title=TEXT` hoặc `/play?grid=xxxxx-xs.ex-xxxxx` |
| `maze.check` | R0 | link của màn cộng `&moves=R3D2L`: trang chạy lại lời giải và báo đúng sai |

- `seed`: từ bất kỳ. Cùng `seed`, `size`, `keys` là cùng mê cung. AI chỉ cần viết khoảng 15 token.
- `size`: 3 đến 20 phòng mỗi cạnh (lưới 7x7 đến 41x41). `theme`: `castle`, `forest`, `neon`, `ice`. `keys`: 0 đến 3 cặp chìa và cửa khóa.
- `rooms`: 0 đến 6 phòng rộng, giữa mỗi phòng có pha lê phát sáng làm điểm mốc.
- `extras`: `plates` (tấm nén hạ song sắt), `teleport` (cặp cổng dịch chuyển), `secret` (tường đi xuyên được, chỉ là lối tắt). Nối bằng dấu phẩy.
- `level`: chuỗi màn 1 đến 50 khó dần; level tự chọn size, rooms, keys, extras. Kết quả có link màn tiếp theo.
- Mỗi màn có tới 3 ngôi sao ở ngõ cụt và huy chương theo số bước (Vàng trong 110% đường ngắn nhất, Bạc trong 150%).
- `grid`: mê cung tự vẽ, tối đa 15x15 ô. Trang tự sửa bản vẽ hỏng (hàng lệch, thiếu lối ra, không có đường).
- Thuật toán sinh bị đóng băng theo `GEN` trong `src/core.js`; test giữ một mã băm để link đã gửi luôn mở đúng màn cũ.

Manifest ở `/.well-known/lap.json`, hướng dẫn cho AI ở `/llms.txt` và ở đầu trang chủ, màn mẫu ở `/levels.txt`.

## Chạy trên máy

```sh
npm install
npm run maze:dev
```

Mở http://localhost:8792. Test: `node --test maze/maze.test.js` (test trình duyệt cần Chrome hoặc `CHROME_PATH`).

## Cấu trúc

| File | Vai trò |
| --- | --- |
| `src/core.js` | Sinh mê cung, sửa bản vẽ, giải, chạy lại lời giải. Dùng chung cho server và trình duyệt. |
| `src/level.js` | Đọc link thành màn chơi và resolution (PROTOCOL 5.2). |
| `src/discovery.js` | Manifest, hướng dẫn cho AI, màn mẫu: một nguồn (INV-9). |
| `src/app.js` | Các route, trang HTML, header bảo mật. |
| `public/js/game.js` | Game 3D (three.js): tường, điểm mốc theo khu, chìa khóa, cửa, tấm nén, cổng dịch chuyển, tường bí mật, sao, cổng ra, bản đồ nhỏ, la bàn, giữ phím để đi, Shift để chạy, kéo chuột để nhìn. |
| `public/assets/kaykit/` | Mô hình đuốc, cờ, thùng, thùng gỗ cho theme lâu đài: KayKit Dungeon Remastered của Kay Lousberg, giấy phép CC0 (`LICENSE.txt`). |
| `public/vendor/three.js` | Phần three.js game dùng, gói bằng `scripts/build-three.mjs` (giấy phép MIT trong `THREE-LICENSE.txt`). |
