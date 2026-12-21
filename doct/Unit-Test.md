# Kiểm thử MiCar

**Bản hiện hành 21/12/2026:** `php backend/tests/unit.php` đạt 87 test. API hiện hành: vr6.py, demo_flow.py, flow_exceptions.py, vehicle_types.py, rental_polish.py. UI hiện hành và các bài lịch sử được liệt kê trong [backend/tests/README.md](../backend/tests/README.md). Các kết quả ngày 20/12 bên dưới được giữ làm lịch sử, không dùng để khẳng định giao diện hiện tại.

Ngày kiểm chứng: 20/12/2026. Các kết quả chỉ áp dụng cho mã nguồn và môi trường local tại thời điểm kiểm tra.

## 1. Unit test thực sự

Chạy từ thư mục gốc, chỉ cần PHP CLI:

```sh
php backend/tests/unit.php
```

Runner tự trả exit code khác 0 khi có lỗi. Tệp chỉ nạp `backend/app/rules.php`, không khởi động session, gọi HTTP hay kết nối PostgreSQL. Đầu vào thời gian được cố định để kết quả có thể lặp lại. So sánh giá trị thực tế với kỳ vọng và kiểm tra DomainException ở đầu vào không hợp lệ.

| Nhóm test | Số ca | Nội dung |
|---|---:|---|
| UT-PRICE | 11 | Số ngày, thứ tự thời gian, phụ phí, số tiền, làm tròn giữ chỗ 30% |
| UT-PROMO | 9 | Phần trăm/số tiền cố định, giới hạn giảm, hết hạn, số ngày tối thiểu |
| UT-REFUND | 13 | Mốc 7 ngày/48 giờ, tiền giữ chỗ, hoàn phần còn lại đã thu |
| UT-QUOTE | 5 | Báo giá khớp, thiếu trường, thay đổi tổng tiền/giữ chỗ |
| UT-STATE | 8 | Trạng thái nguồn, giao xe, xác nhận nhận xe, thanh toán trước hoàn tất |
| UT-VERIFY | 3 | Thiếu số giấy tờ, thiếu ảnh, hồ sơ đủ điều kiện |
| UT-HOLD | 3 | Trước, đúng và sau thời điểm hết giữ chỗ |
| **Tổng** | **52** | **52 đạt, 0 lỗi** |

Tên và đầu vào từng ca nằm trực tiếp trong `backend/tests/unit.php`; kết quả chạy ở [unit-test.log](kiem-thu/unit-test.log). Các hàm được kiểm tra: rentalDays, rentalAmounts, promotionDiscount, refundBreakdown, quoteMatches, rentalTransitionError, verificationError, holdIsActive.

## 2. Integration và kiểm tra lỗi tái diễn

Các bài này gọi API thật và PostgreSQL nên được ghi nhận riêng, không tính vào 52 unit test.

```sh
python3 backend/tests/business_regressions.py
python3 backend/tests/content_vehicle.py
python3 backend/tests/concurrency.py
```

Chỉ chạy trên server kiểm thử mặc định `127.0.0.1:8098`, database riêng cổng `55439`. Các script có tạo dữ liệu thử. Xem cấu hình trong backend/README.md; không trỏ tới database đang sử dụng.

| Mã | Kỳ vọng và kết quả đạt |
|---|---|
| REG-01 | Đã thu 1.360.000đ, hủy đủ điều kiện thì hoàn cả 408.000đ giữ chỗ và 952.000đ còn lại |
| REG-02 | Giá thay đổi thì HTTP 409, không tạo đơn; chỉ tạo khi khách gửi lại báo giá mới |
| REG-03 | Chặn giao nhận sai thứ tự; hoàn tất cần đã thu đủ, khách nhận xe và giao thành công nếu giao tận nơi |
| REG-04 | Không xác minh hồ sơ trống; cần số CCCD/GPLX và cả hai ảnh |
| REG-05 | Yêu cầu hủy mới không hiển thị phản hồi từ chối cũ |
| REG-06 | Mức hoàn dựa trên lúc khách yêu cầu hủy; lịch sử giữ lý do xử lý |

business_regressions.py chạy cả integration.py trước các REG. content_vehicle.py cũng chạy nền integration rồi kiểm tra CRUD xe/ảnh, nội dung, hỗ trợ và phân quyền. concurrency.py gửi 6 yêu cầu đặt cùng xe, cùng lịch và yêu cầu chỉ đúng 1 đơn được tạo.

Bằng chứng: [business-regression.log](kiem-thu/business-regression.log), [integration.log](kiem-thu/integration.log), [concurrency.log](kiem-thu/concurrency.log), [php-syntax.log](kiem-thu/php-syntax.log).

## 3. Kiểm tra trình duyệt

`backend/tests/browser-flow.cjs` dùng Playwright và ba phiên độc lập: Admin, Nhân viên, Khách. Luồng gồm đăng ký, đặt xe, tiếp nhận, xác nhận giữ chỗ, bàn giao, khách xác nhận nhận xe, thu phần còn lại, hoàn tất. Thiết lập tài khoản bằng biến môi trường theo backend/README.md. Cần chạy integration trước để tạo xe fixture.

`backend/tests/browser-price-consent.cjs` kiểm tra bổ sung việc đổi giá khi trang đặt xe đang mở: lần bấm đầu hiện giá mới và chưa tạo đơn; lần bấm thứ hai tạo đơn đúng số tiền mới. Bằng chứng trình duyệt lưu trong [browser.log](kiem-thu/browser.log).

## 4. Giới hạn

Đây là kiểm thử nghiệp vụ và một số luồng giao diện ở local, chưa phải đánh giá tải production hay kiểm toán bảo mật độc lập. Không có giao dịch tiền thật, GPS, email hay cổng thanh toán trong các ca kiểm tra. Log là bằng chứng của lần chạy, không thay thế việc chạy lại sau khi sửa mã.

## Kiểm tra lỗi lưu giấy tờ 20/12/2026

`backend/tests/browser-document-save.cjs` kiểm tra giao diện với API mô phỏng, chạy trên static server cổng 8099 (hoặc MICAR_TEST_URL). Ca này xác nhận ảnh PNG 27 MB bị từ chối tại trình duyệt trước upload, giới hạn JPG/PNG tối đa 5 MB mỗi ảnh được ghi rõ, lưu hai ảnh, ngăn submit trùng, hiển thị ảnh đã lưu sau reload và báo lỗi định dạng không hợp lệ ngay trong form. Cần Playwright và tùy chọn MICAR_TEST_CHROME như các bài trình duyệt khác. Đây là kiểm tra giao diện, không tính vào 52 unit test.

## VietQR và thông báo đã chuyển tiền

Chạy `python3 backend/tests/payment_report.py` trên database kiểm thử riêng: kiểm tra người nhận, nội dung, chủ sở hữu, gửi lặp, không ghi nhận tiền tự động/không gia hạn giữ xe, nhân viên xác nhận thủ công và từ chối báo ở đơn hết hạn. Kết quả tại kiem-thu/payment-report.log. `backend/tests/browser-payment.cjs` kiểm tra QR và số tiền, bấm thông báo, mở lại chi tiết và giao diện 390/1440px, dùng cấu hình Playwright như các bài trình duyệt khác. Chạy integration trước để có xe fixture, không chạy bài tạo đơn này trên database chính.

## Ảnh đối chiếu giao/nhận xe

`python3 backend/tests/condition_photos.py` chạy trên DB kiểm thử, kiểm tra quyền khách/nhân viên khác, trạng thái cho phép, định dạng ảnh, giới hạn 10 ảnh/mốc, metadata, xem ảnh sau hoàn tất và chặn bổ sung sau kết thúc. Log tại kiem-thu/condition-photos.log. Giới hạn dung lượng 5 MB được kiểm tra ở cả FE và BE.

## Bổ sung VR6 21/12/2026 — kết quả hiện hành

Tổng unit test hiện tại **75** (52 ca nền + 23 ca VR6). Quy tắc unit mới ở logistics-rules.php: biên bản/km/nhiên liệu/ghi chú, lịch có timezone Việt Nam và tiến độ từng phần.

`vr6.py` kiểm tra 13 nhóm API/DB/đồng thời; `browser-vr6.cjs` là E2E hiện hành cho đơn mới. Xem [đặc tả và ma trận](VR6-Giao-nhan.md). Log tại [vr6-api.log](kiem-thu/vr6-api.log), [vr6-browser.log](kiem-thu/vr6-browser.log). Các bài browser-flow/browser-condition-photos cũ mô tả quy trình lịch sử, không dùng để xác nhận đơn VR6 mới.

## Bản demo tinh gọn hiện hành

- `python3 backend/tests/demo_flow.py`: 7 nhóm tình huống mới: xác nhận demo một lần, lịch lấy từ đơn, phân công/CLI mốc 59–60 phút, biên bản kiểm tra lại, khóa chứng cứ, thu tiền một lần ở giao hoặc trả, nhận tại cửa hàng/tận nơi và tự đóng đơn, 2 phiên xác nhận QR đồng thời.
- `backend/tests/browser-demo-flow.cjs`: luồng 3 phiên hiện hành, **một nút gửi biên bản** sau nhập thông tin/chọn ảnh; khách yêu cầu kiểm tra lại, nhận xe, trả xe tận nơi và hoàn thành. Kiểm tra 390/768/1440px. Các browser-vr6/payment cũ mô tả UI trước nâng cấp.
- CI chạy cả bộ VR6 nền (fixture phiên bản cũ) và demo mới trên database PostgreSQL 16 riêng. Không có fixture hoặc tùy chọn bỏ qua quy tắc trên production.
