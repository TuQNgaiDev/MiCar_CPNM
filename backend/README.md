# Backend MiCar

PHP thuần, PostgreSQL, PDO và PHP session. Web root là frontend/. Mã nghiệp vụ nằm trong app/, điểm điều hướng API là router.php.

## Chạy local

Cần PHP có pdo_pgsql, mbstring và fileinfo, cùng PostgreSQL. Tạo database riêng, sao chép .env.example thành .env và điền kết nối trước khi setup.

```sh
php backend/database/setup.php
php -S 127.0.0.1:8097 -t frontend
```

Setup tạo bảng, ba địa điểm theo thứ tự Hà Nội → Đà Nẵng → TP. Hồ Chí Minh và cấu hình website ban đầu. Setup không thêm xe, đơn thuê, đánh giá hoặc mã khuyến mãi mẫu.

Để tạo Admin/Nhân viên mới qua CLI, đặt MICAR_ADMIN_EMAIL/MICAR_ADMIN_PASSWORD hoặc MICAR_STAFF_EMAIL/MICAR_STAFF_PASSWORD rồi chạy setup. Mật khẩu tạo qua CLI tối thiểu 12 ký tự. Admin hiện có cũng có thể đổi vai trò tài khoản đăng ký trong mục Quản lý tài khoản.

Database local đang sử dụng là micar ở 127.0.0.1:5432, trong server PostgreSQL 18 chính của pgAdmin. Website đọc thông tin kết nối từ .env. Tài khoản ứng dụng hiện dùng PostgreSQL user sieusubmxh có sẵn trên máy.

## Dữ liệu và quản lý nội dung

- Xe, khuyến mãi, tài khoản, đơn thuê, thanh toán, đánh giá và hỗ trợ được lưu PostgreSQL.
- site_content lưu thông tin liên hệ, văn phòng, địa điểm và FAQ. Admin cập nhật liên hệ/FAQ trong mục Nội dung website.
- Điểm đánh giá và số chuyến tính từ đánh giá công khai và đơn đã hoàn thành. Frontend không ghép đánh giá mẫu trong JSON xe.
- Thêm/sửa xe dùng chung form đầy đủ. Ảnh có thể dùng URL hoặc tải từ thiết bị, tối đa 10 ảnh/xe, mỗi ảnh 5 MB, JPG/PNG/WebP. Ảnh công khai lưu frontend/uploads/vehicles/.
- Giấy tờ riêng tư lưu backend/storage/documents/, được đọc qua API có kiểm tra quyền.
- Nội dung chưa nhập sẽ hiển thị trạng thái chưa cập nhật, các danh sách chưa có dữ liệu hiển thị trạng thái trống.

## Luồng vận hành

Khách đặt xe và giữ lịch 15 phút. Nhân viên tiếp nhận, xác nhận tiền giữ chỗ 30%, giao và bàn giao xe. Khách xác nhận đã nhận xe. Nhân viên ghi nhận phần còn lại đã thu và hoàn tất chuyến. Admin phân công lại nhân viên, xử lý hủy hoặc từ chối kèm lý do và ghi nhận tiền hoàn thực tế.

Trang theo dõi hiển thị trạng thái và lịch sử giao nhận từ đơn thuê, tự làm mới mỗi 20 giây. Tuyến di chuyển, vị trí xe và thời gian đến mô phỏng đã được gỡ. Hệ thống chưa tích hợp GPS.

Khách đăng nhập xem lại yêu cầu hỗ trợ và phản hồi tại trang Liên hệ. Ghi chú nội bộ của Admin được tách khỏi phản hồi công khai cho khách.

Thanh toán và hoàn tiền vẫn là xác nhận thủ công sau khi giao dịch thực tế đã diễn ra. Chưa kết nối cổng thanh toán hoặc email khôi phục mật khẩu.

## API và bảo vệ dữ liệu

API giữ cấu trúc api/index.php?action=... . GET bootstrap trả catalog, tài khoản và CSRF token. POST JSON cần X-CSRF-Token và cookie session. Upload dùng multipart. Backend kiểm tra quyền độc lập với menu giao diện.

Mọi tài khoản đều xem và sửa hồ sơ của mình. Nhân viên thao tác các đơn đã được tiếp nhận/phân công, chỉ xem giấy tờ của chuyến đang phụ trách. Admin quản lý toàn bộ. Người dùng chỉ xem đơn, lịch sử và phiếu hỗ trợ của mình.

## Kiểm thử tách biệt

Dữ liệu thử ở PostgreSQL riêng cổng 55439, database micar, được phục vụ qua cổng 8098. Không chạy test tạo dữ liệu trên database chính cổng 5432.

```sh
MICAR_DSN='pgsql:host=/tmp;port=55439;dbname=micar' MICAR_DB_USER=vtusdanang MICAR_DB_PASSWORD='' php backend/database/setup.php
MICAR_DSN='pgsql:host=/tmp;port=55439;dbname=micar' MICAR_DB_USER=vtusdanang MICAR_DB_PASSWORD='' PHP_CLI_SERVER_WORKERS=4 php -S 127.0.0.1:8098 -t frontend
```

Trong Terminal khác, chạy các kiểm tra cần thiết.

```sh
php backend/tests/unit.php
python3 backend/tests/business_regressions.py
python3 backend/tests/integration.py
python3 backend/tests/content_vehicle.py
python3 backend/tests/concurrency.py
```

integration.py nhập fixture riêng từ backend/tests/fixtures.json vào database kiểm thử. content_vehicle.py kiểm tra thêm/sửa xe, upload, nội dung, quyền hỗ trợ, phản hồi khách và từ chối hủy. concurrency.py gửi sáu yêu cầu đồng thời.

browser-flow.cjs cần Playwright, tài khoản kiểm thử trong biến MICAR_TEST_ADMIN_EMAIL/PASSWORD, MICAR_TEST_STAFF_EMAIL/PASSWORD và tùy chọn MICAR_TEST_CHROME. URL mặc định là cổng 8098.

## Sao lưu khi dọn dữ liệu mẫu

Bản dump trước khi dọn dữ liệu nằm trong backend/storage/backups/, ngoài Git và ngoài web root. Dữ liệu nguồn từ prototype được giữ riêng trong bản sao lưu để đối chiếu. Các tệp trong storage và ảnh người dùng tải lên không được đưa vào Git.

Admin có thể hỗ trợ đặt lại mật khẩu trong Quản lý tài khoản. Thao tác cần xác thực lại bằng mật khẩu Admin, thu hồi các phiên đang đăng nhập của tài khoản được đặt lại. Đổi mật khẩu cá nhân giữ phiên hiện tại và thu hồi các phiên khác.

Đợt dọn dữ liệu đã sao lưu bản chính trước khi xóa các fixture đã nhận diện. Hai tài khoản do người dùng chỉ định được giữ. Các dữ liệu do người dùng nhập mới, như mã khuyến mãi MICAR, tiếp tục được giữ và phục vụ qua API.

## Quy tắc được tách để kiểm thử

app/rules.php chứa tính ngày, tiền, giảm giá, mức hoàn, đối chiếu báo giá, điều kiện chuyển trạng thái, xác minh giấy tờ và hạn giữ chỗ. Chạy 52 unit test bằng `php backend/tests/unit.php`, không cần database.

createBooking yêu cầu báo giá khách đã xem, gồm totalAmount và depositAmount; gửi các trường giá/phí khác để đối chiếu đầy đủ. Khi giá đổi, API trả 409 với code QUOTE_CHANGED và quote mới; frontend cập nhật số tiền và đợi khách bấm xác nhận lần nữa. Backend luôn tính lại giá trong transaction.

Hủy trước bàn giao hoàn toàn bộ phần còn lại đã thu; giữ chỗ theo mức 100%/70%/0% tại mốc 7 ngày/48 giờ. Dùng thời điểm khách yêu cầu hủy khi có yêu cầu đang chờ. booking_events.data lưu lý do các lần xử lý; chạy lại setup khi nâng cấp schema. Hoàn tất cần balancePaid, receivedAt và đã giao đối với giao tận nơi. Xác minh cần số CCCD/GPLX và đủ ảnh; ảnh mới đưa hồ sơ về chờ xác minh.

Xem doct/Requirement-Design.md, doct/Unit-Test.md và doct/Release-Notes.md để đối chiếu hồ sơ học phần.

## VR6 — giao/thu hồi riêng với thanh toán

Chạy lại setup.php để thêm schema logistics.sql (transaction, không xóa dữ liệu cũ). Đơn mới dùng VR6; đơn trước nâng cấp giữ xử lý lịch sử. returnedAt là lúc xe về kho, settledAt là lúc tất toán. Sao lưu storage/logistics-photos cùng DB. Xem doct/VR6-Giao-nhan.md để biết API, quy tắc và cách demo. PHP cần thêm mbstring.

Chạy `python3 backend/tests/vr6.py` trên test 8098/55439. Script từ chối URL/port của production; có thể đặt MICAR_TEST_PG_HOST=127.0.0.1, PGUSER/PGPASSWORD khi CI dùng PostgreSQL service. Test này kiểm tra luồng mới. Các test tích hợp cũ dùng fixture dữ liệu lịch sử để kiểm tra tương thích, không phải đường bỏ qua VR6 cho đơn mới.

Luồng UI hiện hành đã tinh gọn theo doct/Luong-demo-tinh-gon.md. backend/dispatch.php chạy tự phân công sau 60 phút, lịch lấy từ đơn; VPS dùng cron riêng mỗi phút. Xác nhận QR chỉ mô phỏng. Test mới demo_flow.py và browser-demo-flow.cjs thay cho E2E giao diện cũ.
