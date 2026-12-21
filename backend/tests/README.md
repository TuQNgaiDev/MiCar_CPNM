# Bộ kiểm thử MiCar hiện hành

Các bài tích hợp tạo dữ liệu kiểm thử: dùng PHP tại `127.0.0.1:8098`, PostgreSQL riêng cổng `55439` theo backend/README.md. Không chạy vào database vận hành. Unit test không cần database.

| Loại | Bài hiện hành | Phạm vi |
|---|---|---|
| Unit | `php backend/tests/unit.php` | 128 quy tắc giá, trạng thái, chứng cứ và ngưỡng phụ phí |
| API | `vr6.py` | Tính toàn vẹn nền VR6 và chứng cứ lịch sử |
| API | `demo_flow.py`, `flow_exceptions.py` | Giao/nhận, hủy, đổi lịch, phân công, thao tác đồng thời |
| API | `vehicle_types.py`, `rental_polish.py` | Xe máy/ô tô, ưu đãi, hết hạn, các khoản phụ phí và thu tiền |
| Playwright | `browser-account-actions.cjs` | Tài khoản, giấy tờ, phân quyền, đặt lại mật khẩu, lỗi mạng và bấm gửi lặp |
| Playwright | `browser-demo-flow.cjs`, `browser-flow-exceptions.cjs` | Ba vai trò, biên bản/ảnh, cảnh báo mất nội dung, đối chiếu và thanh toán |
| Playwright | `browser-rental-polish.cjs` | Dashboard ưu đãi, đặt xe giảm giá, xác nhận lại giá, chính sách, trang chủ và phân trang di động |
| Playwright | `browser-legacy-progress.cjs`, `browser-demo-legacy.cjs`, `browser-vehicle-types.cjs` | Tương thích đơn cũ, phân loại xe và dashboard |

Playwright cần Node.js, gói `playwright`, trình duyệt đã cài; có thể đặt `MICAR_TEST_CHROME` và tài khoản admin local bằng `MICAR_TEST_ADMIN_EMAIL/PASSWORD`. Chạy `vehicle_types.py` trước browser-vehicle-types để tạo fixture. `MICAR_TEST_TAILWIND` tùy chọn chỉ tới bản JS Tailwind đã tải để kiểm tra không phụ thuộc kết nối CDN trong lúc chạy.

## Bài UI lịch sử

`browser-flow.cjs`, `browser-vr6.cjs`, `browser-payment.cjs`, `browser-price-consent.cjs`, `browser-condition-photos.cjs`, `browser-document-save.cjs` mô tả giao diện trước khi tinh gọn. Các file được giữ để tra cứu và in **SKIP** khi gọi, không được tính là test đạt. Luồng giảm giá và xác nhận lại giá nay được kiểm tra trong browser-rental-polish; luồng ảnh/biên bản nằm trong browser-demo-flow và browser-flow-exceptions. Các kiểm thử API cũ cho dữ liệu tương thích vẫn giữ riêng.

## Kiểm tra giờ giao nhận và xe trả trễ (22/12/2026)

`handover_guards.py` kiểm tra chặn bắt đầu/gửi biên bản trước lịch, ngăn giao khi xe chưa thu hồi, chặn đặt khi quá hạn chưa có ETA, ETA do admin ghi nhận và chống ghi đè, lịch trả sớm, địa chỉ cửa hàng chuẩn, tình trạng xe bắt buộc và người tiếp nhận trong lịch sử. `browser-handover-guards.cjs` kiểm tra trực tiếp thanh đặt xe/QR, nhãn phân công, địa chỉ đổi theo hình thức, ETA và biên bản trả.

Các test luồng cũ từng dùng ngày thuê rất xa trong tương lai. `prepare_task_clock.py <taskId>` đưa đúng fixture local về mốc bắt đầu trước khi thao tác; chỉ cho URL localhost:8098, PostgreSQL local cổng khác 5432, database micar. Không có cờ bỏ qua thời gian hay endpoint tua giờ trong ứng dụng/VPS. CI vẫn chạy kiểm tra thời gian thật qua handover_guards.py, không dùng helper cho các ca cần bị từ chối.

## Hoàn thiện các tính năng nền

`basic_completeness.py` kiểm tra dữ liệu tài khoản, chuẩn hóa số di động Việt Nam (0/+84), lỗi chỉ rõ trường bằng tiếng Việt, lịch xe và tổng tiền từ ledger. `browser-basic-completeness.cjs` kiểm tra chuyển hướng ba vai trò, lỗi form, đổi lịch liên tục/mất mạng, tổng kết chi phí và in PDF có ảnh biên bản/quyền riêng tư. Trang `booking-summary.html?id=...` chỉ đọc dữ liệu đơn được cấp quyền; không phải hóa đơn điện tử.

## Quy định phiên bản 2

Một ngày là 24 giờ, tối thiểu một ngày; giờ tròn thêm 100.000đ/giờ, bỏ phút lẻ. Trả trễ tách ngày 24 giờ theo giá xe trước rồi tính giờ, không còn miễn 2 giờ cho đơn v2. Nhiên liệu hụt >30 điểm % tính toàn bộ phần hụt theo loại xe. Giao/nhận tận nơi chỉ 05:00–trước 22:00 theo giờ Việt Nam, kiểm tra cả lịch và thời điểm bắt đầu/gửi biên bản. Tại cửa hàng không giới hạn này.

`policy_v2.py` kiểm tra đầy đủ cả ô tô/xe máy; `browser-policy-v2.cjs` kiểm tra thực tế báo giá 26 giờ, giờ cấm, nhiên liệu 80→40, khách xác nhận, tất toán và bản in. Các test luồng v1 dùng `prepare_historical_task`/`--historical` để tạo fixture tương thích cũ trên database kiểm thử riêng; không thay dữ liệu vận hành. Các ca v2 không dùng chế độ historical. Không có nút hoặc endpoint bỏ qua kiểm tra trong ứng dụng.
