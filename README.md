# ZingHub Meme Party

Game cờ tỷ phú 3D bằng Three.js với bàn cờ 32 ô thành phố Việt Nam, nhân vật meme và phòng chơi 2–4 người.

## Chạy game

Cần Node.js 20 trở lên. Không có npm dependency cần cài đặt.

```sh
npm start
```

Mở **http://localhost:8787**. Trên Windows có thể chạy `CHAY-GAME.bat`.

Để chơi cùng Wi-Fi, các máy mở địa chỉ LAN được in trong cửa sổ máy chủ. Chủ phòng tạo phòng và gửi mã; khách nhập mã, chọn nhân vật/màu rồi bấm sẵn sàng.

## Tính năng

- Bàn cờ thành phố với nhà, kỳ quan và cảnh du lịch dựng từ geometry Three.js.
- Ô chưa sở hữu để trống; mua đất mới hiện công trình mang màu người sở hữu.
- 8 nhân vật meme: Hà Nhân, Jensen Huang, Elon Musk, Nguyễn Phương Hằng, Đàm Vĩnh Long, Mèo Meme, Capybara Chill, Doge. Đây là các mẫu biếm họa tự dựng.
- 12 màu sở hữu độc lập với nhân vật; chọn thủ công hoặc ngẫu nhiên trong phòng chờ.
- Tạo/tham gia phòng, người chơi chung máy, bot và đồng bộ lựa chọn qua mạng.
- Bảng quyết định dành vùng riêng bên cạnh/dưới bàn cờ, ghim số dư hiện có.
- Chơi nhanh với bot và trình xem model 3D có xoay/phóng to.

## Cấu trúc

| File | Chức năng |
| --- | --- |
| `index.html` | Bàn cờ, luật chơi, phòng chờ và giao diện nền |
| `models-detail.js` | Model thành phố, nhà, vật liệu và trình xem |
| `meme-characters.js` | Nhân vật meme, bảng màu và ảnh xem trước 3D |
| `game-ui.js`, `game-upgrades.css` | Chọn ngoại hình, bảng quyết định và số dư |
| `server.cjs` | Máy chủ HTTP/SSE phục vụ game và chuyển tiếp thông điệp phòng |
| `vendor/` | Three.js, Tailwind và PeerJS được đính kèm |

## Host

Máy chủ đọc biến môi trường `PORT` và lắng nghe tại `0.0.0.0`. Lệnh khởi động: `npm start`. Health check: `/api/health`.

Dùng dịch vụ chạy Node.js và hỗ trợ SSE lâu dài. Bản hiện tại cần **một instance** vì phòng/phiên được giữ trong bộ nhớ. Nếu dùng reverse proxy, tắt buffering cho `/api/events`. Tất cả người chơi nên mở cùng URL HTTPS công khai.

Netlify dạng site tĩnh chỉ phục vụ giao diện và dùng PeerJS dự phòng; luồng phòng qua SSE đã kiểm thử cần máy chủ đi kèm. Chạy trên Cloudflare Workers/Durable Objects cần chuyển phần backend và kết nối, chưa có bản triển khai đó trong repo.

## Giới hạn hiện tại

- Chủ phòng mô phỏng luật chơi; máy chủ chuyển tiếp trạng thái và lựa chọn. Đây chưa phải game server chống gian lận hoàn toàn.
- Khách rời ván được bot tiếp quản. Chủ phòng rời hoặc máy chủ khởi động lại thì ván/phòng kết thúc.
- Chưa có tài khoản, lưu ván, chuyển chủ phòng hay khôi phục ghế sau reload.
- Kiểm thử nhiều người thực hiện bằng hai phiên Edge độc lập; chưa xác nhận mọi kiểu mạng/NAT hoặc thiết bị vật lý.

Chi tiết: [hướng dẫn](HUONG-DAN.txt), [kiểm thử](KIEM-THU.txt), [model 3D](MODEL-3D.txt), [thư viện bên thứ ba](THIRD-PARTY-NOTICES.txt).

Đây là bản mô phỏng cộng đồng theo ảnh tham chiếu; không sử dụng tài sản model/texture hoặc máy chủ gốc của ZingPlay. Tiền trong game là điểm mô phỏng, không có nạp/rút tiền.
