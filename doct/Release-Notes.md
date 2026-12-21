# Release Notes — MiCar 1.0.0 local

> Luồng demo hiện hành: [Luong-demo-tinh-gon.md](Luong-demo-tinh-gon.md). Phần giao nhận/thanh toán thao tác thủ công bên dưới mô tả bản trước nâng cấp, được giữ để tra cứu lịch sử.


Ngày: 20/12/2026. Bản phục vụ học phần Công nghệ phần mềm, chạy local; chưa phát hành production.

## Chức năng bàn giao

- Ba vai trò: Admin quản lý toàn hệ thống; Nhân viên tiếp nhận, giao nhận và xử lý chuyến được giao; Người dùng tìm, đặt và nhận xe.
- Danh mục và ảnh xe, tìm kiếm/lịch trống, khuyến mãi có mô tả, hồ sơ và ảnh giấy tờ, đặt xe giữ lịch 15 phút, ghi nhận giữ chỗ 30%, thanh toán thủ công, giao nhận, hủy/hoàn, đánh giá và hỗ trợ.
- Quản trị xe, tài khoản, giấy tờ, đơn, khuyến mãi, đánh giá, hỗ trợ và nội dung. Địa điểm xếp Hà Nội → Đà Nẵng → TP. Hồ Chí Minh.
- Dữ liệu nghiệp vụ dùng PostgreSQL; không nạp danh mục mẫu vào database chính. Fixture phục vụ kiểm thử tách riêng.

## Sửa lỗi nghiệp vụ trong đợt rà soát

1. Hoàn tiền tính cả phần còn lại đã thu; tách tiền giữ chỗ được hoàn, phần còn lại được hoàn và khoản giữ lại.
2. Giá thay đổi giữa xem và đặt phải được khách xác nhận lại, không âm thầm tạo đơn với giá mới.
3. Chặn hoàn tất khi chưa đủ thanh toán, chưa có khách xác nhận nhận xe hoặc chưa giao thành công đối với giao tận nơi. Lưu thời điểm/người xác nhận trả xe.
4. Chặn xác minh hồ sơ thiếu số giấy tờ hoặc thiếu ảnh; tải ảnh mới đưa hồ sơ về chờ xác minh.
5. Yêu cầu hủy mới xóa phản hồi xử lý cũ trên đơn; lý do các lần xử lý vẫn nằm trong lịch sử.
6. Mức hoàn giữ chỗ tính tại thời điểm khách gửi yêu cầu hủy, tránh việc xử lý trễ làm giảm quyền lợi.

Quy tắc hoàn hiện tại: trước bàn giao, phần tiền còn lại đã thu được hoàn toàn bộ; giữ chỗ hoàn 100% nếu còn ít nhất 7 ngày, 70% nếu còn ít nhất 48 giờ, dưới 48 giờ không hoàn giữ chỗ. Xác nhận thanh toán/hoàn chỉ là ghi nhận sau giao dịch thực tế.

## Cài đặt và chạy mã nguồn

Đã kiểm chứng bằng PHP 8.5.10 với pdo_pgsql/fileinfo và PostgreSQL 18 trên macOS. Frontend không cần build hay npm. Tạo database PostgreSQL tên micar và tài khoản có quyền tạo/cập nhật bảng trong database đó bằng pgAdmin hoặc công cụ PostgreSQL. Sau đó:

```sh
cp .env.example .env
# Sửa MICAR_DSN, MICAR_DB_USER, MICAR_DB_PASSWORD trong .env
php backend/database/setup.php
php -S 127.0.0.1:8097 -t frontend
```

Mở http://127.0.0.1:8097/ ; trang nhân sự: http://127.0.0.1:8097/staff.html . API và FE chạy cùng server. Cấu hình máy hiện tại đã có trong .env, không cần ghi đè. File .env không đưa vào Git.

Máy mới tạo nhân sự qua MICAR_ADMIN_EMAIL/MICAR_ADMIN_PASSWORD và MICAR_STAFF_EMAIL/MICAR_STAFF_PASSWORD khi chạy setup; mật khẩu tạo mới qua CLI tối thiểu 12 ký tự. Hướng dẫn chi tiết và môi trường kiểm thử ở [backend/README.md](../backend/README.md).

Khi nâng cấp bản đã có dữ liệu: sao lưu database và thư mục ảnh, chạy lại `php backend/database/setup.php` để bổ sung schema, bao gồm dữ liệu sự kiện JSONB. Setup giữ các bản ghi hiện có. Ảnh riêng trong backend/storage/documents; ảnh xe trong frontend/uploads/vehicles; sao lưu cả hai cùng database.

## Kiểm chứng

52 unit test độc lập database và 6 kịch bản lỗi tái diễn; kiểm tra tích hợp, đặt xe đồng thời và luồng trình duyệt được ghi trong [Unit-Test.md](Unit-Test.md) cùng log thực chạy. Thiết kế và liên kết yêu cầu với mã/test ở [Requirement-Design.md](Requirement-Design.md).

## Giới hạn và phần để sau

Chưa tích hợp cổng thanh toán, GPS hoặc email khôi phục mật khẩu. Chưa đo tải production. Xác minh giấy tờ do người quản trị xem và quyết định, không phải dịch vụ định danh tự động. Chi phí phát sinh sau chuyến chưa có quy trình tính tự động.

Theo yêu cầu người dùng, **danh sách thành viên, phần việc và tỷ lệ đóng góp để bổ sung sau**. Không suy tỷ lệ từ số tính năng. Link GitHub, cập nhật form và nộp trước buổi báo cáo 24 giờ cũng để sau; chưa thực hiện các thao tác nộp bài.

## Cập nhật VietQR — 21/12/2026

Hiển thị QR giữ chỗ 30% qua Quick Link VietQR tại trang đặt xe thành công và chi tiết đơn. Người nhận MB Bank 07999999991, TRAN VAN TU; nội dung theo mã đơn không dấu gạch. Khách bấm “Tôi đã thanh toán” để thông báo, không phải bằng chứng ngân hàng. Nhân viên/Admin kiểm tra rồi xác nhận tiền như trước. Thông báo không gia hạn giữ xe 15 phút; hết hạn thì liên hệ hỗ trợ nếu đã chuyển. Loại các lựa chọn MoMo/VNPAY/thẻ chưa tích hợp khỏi form đặt mới; đơn lịch sử giữ thông tin cũ. Ảnh QR cần truy cập img.vietqr.io; thông tin chuyển khoản được hiển thị dạng chữ khi ảnh không tải được.

## Ảnh đối chiếu giao/nhận xe — 21/12/2026

Admin và nhân viên đang phụ trách đơn được thêm ảnh ở chi tiết đơn: “Lúc giao xe” khi đã xác nhận/đang thuê; “Lúc nhận xe trả” khi đang thuê, trước hoàn tất. Mỗi mốc tối đa 10 ảnh JPG/PNG/WebP, tối đa 5 MB/ảnh. Mỗi ảnh ghi thời điểm upload, người upload và ghi chú; thời điểm upload không được coi là thời điểm chụp. Ảnh chỉ bổ sung, không sửa/xóa qua giao diện. Không bắt buộc ảnh để chuyển trạng thái trong bản này.

Chủ đơn xem hai nhóm ảnh trong Đơn thuê → Chi tiết; Admin xem toàn bộ, nhân viên chỉ đơn đang phụ trách. Ảnh riêng ngoài web root tại backend/storage/condition-photos, metadata trong JSONB đơn và lịch sử sự kiện. Không đổi schema; deployment giữ ảnh trong shared/storage. Sao lưu thư mục storage cùng database.

## MiCar VR6 — 21/12/2026

Bổ sung đơn nhóm 1–5 xe, công việc giao/thu hồi và từng lần thử; điều phối lịch có chống trùng nhân viên; tham chiếu hợp đồng SIGNED và sẵn sàng xuất giao; biên bản km/nhiên liệu/tình trạng/phụ kiện/hư hỏng, ảnh và xác nhận hai bên có khóa; yêu cầu trả sớm/từng phần/toàn bộ, RECEIVED khác xe về kho, tình trạng kiểm tra/bảo dưỡng và quá hạn. Tất toán tách khỏi thu hồi. Các nút giao nhận cũ không vượt qua VR6 cho đơn mới; dữ liệu lịch sử giữ nguyên.

Nâng cấp bằng setup.php, sao lưu DB và ảnh trước khi chạy; SQL mới additive trong logistics.sql. CI hiện chạy PHP lint, 75 unit test, JS và VR6 API/DB trên PostgreSQL 16 riêng trước deploy. Chi tiết [VR6-Giao-nhan.md](VR6-Giao-nhan.md). Không có chữ ký điện tử; hợp đồng là tham chiếu do điều phối ghi nhận; chưa nối webhook/queue với hệ thống ngoài.
