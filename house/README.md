# Nhà Mơ

Bản thiết kế nhà nằm trong một đường link: mở ra là có mặt bằng từng tầng (có kích thước), mặt đứng chính và nhà 3D để xoay xem. Không có cơ sở dữ liệu; bản thiết kế dài thì dán vào trang và chỉ lưu trong `localStorage` của trình duyệt.

Ứng dụng mẫu cho kiểu hành động `render` (R0) của LAP: trợ lý AI đọc bản vẽ (ảnh) hoặc lời tả, viết link, trang dựng nhà.

**Bản vẽ và mô hình chỉ để tham khảo ý tưởng, không thay bản vẽ của kiến trúc sư, không dùng để thi công hay xin phép xây dựng.**

## Định dạng link (`plan.render`)

```
/plan?lot=5x20&f1=garage;living;stairs;kitchen;bath&f2=bedroom;bath;stairs;bedroom;balcony&roof=flat
/plan?lot=6x15&f1=living:0,0,6,5;kitchen:0,5,4,4;bath:4,5,2,2
```

- `lot`: rộng x sâu (mét). `f1` đến `f6`: các tầng, phòng nối bằng `;`.
- Mỗi phòng: `mã` (trang tự xếp), `mã:RxS` (kích thước), hoặc `mã:x,y,r,s` (tọa độ, gốc ở góc trước bên trái lô, `y` tăng dần vào trong). Đọc từ bản vẽ thì dùng tọa độ.
- `roof`: `flat`, `gable`, `hip`. `wall`: `white`, `cream`, `grey`, `sage`, `terracotta`. `height`: chiều cao tầng. `title`: tên.
- Mã phòng: `living`, `kitchen`, `dining`, `bedroom`, `bath`, `garage`, `stairs`, `hall`, `worship`, `office`, `storage`, `laundry`, `balcony`, `terrace`, `yard`.
- Trang kiểm tra phòng chồng nhau, phòng ra ngoài lô, cầu thang không thẳng hàng, tầng thiếu cầu thang; sửa được thì sửa và báo, kèm link bản đã sửa.
- `/paste`: dán bản thiết kế (các dòng `lot=...`, `f1=...`), lưu trong trình duyệt, mở ở `/plan#local=<id>`.

Manifest ở `/.well-known/lap.json`, hướng dẫn cho AI ở `/llms.txt` và đầu trang chủ, nhà mẫu ở `/examples.txt`.

## Chạy trên máy

```sh
npm install
npm run house:dev
```

Mở http://localhost:8793. Test: `node --test house/house.test.js` (test trình duyệt cần Chrome hoặc `CHROME_PATH`).

## Cấu trúc

| File | Vai trò |
| --- | --- |
| `src/core.js` | Đọc bản thiết kế, xếp phòng tự động, kiểm tra, tính tường, cửa đi, cửa sổ. Dùng chung server và trình duyệt. |
| `src/drawing.js` | Mặt bằng và mặt đứng dạng SVG. |
| `src/resolve.js`, `src/panels.js` | Resolution (PROTOCOL 5.2) và các tab của trang; trình duyệt dùng lại cho bản thiết kế đã dán. |
| `src/discovery.js` | Manifest, hướng dẫn cho AI, nhà mẫu: một nguồn (INV-9). |
| `src/app.js` | Các route, trang HTML, header bảo mật. |
| `public/js/view3d.js` | Nhà 3D (three.js): tường có lỗ cửa, cầu thang, sàn, mái, đồ đạc, ngày và đêm, cắt tầng, xuất `.glb` cho Blender. |
| `public/vendor/three.js` | Phần three.js cần dùng, gói từ `scripts/three-entry.js` (giấy phép MIT trong `THREE-LICENSE.txt`). |
