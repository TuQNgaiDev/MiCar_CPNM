# Triển khai VR6 — 21/12/2026

Nguồn đối chiếu: báo cáo giữa kỳ nhóm 04, 04_VR6_Vehicle Handover and Receipt Module Ver 2.pdf.

Phạm vi thống nhất trong bản triển khai: giữ danh mục ô tô của MiCar; giao nhận không tính phí mới, phí có sẵn ở module đặt thuê. Hợp đồng là tham chiếu do điều phối ghi nhận, không triển khai ký điện tử. Nhận xe về kho tách khỏi tất toán. Đơn lịch sử tiếp tục xử lý theo quy trình cũ, đơn mới theo VR6; không tự tạo chứng cứ/biên bản cho các chuyến cũ.

## Checklist

- [x] Schema quan hệ công việc, biên bản, ảnh, xác nhận, lịch sử, hợp đồng tham chiếu và đơn nhiều xe.
- [x] API lập lịch, phân công, chống trùng lịch, điều kiện xuất giao, chuyển trạng thái và giao lại.
- [x] API biên bản/ảnh riêng, xác nhận đúng hai bên và khóa chứng cứ.
- [x] Yêu cầu trả sớm, nhận từ khách, xe về kho, tình trạng kho và quá hạn.
- [x] UI điều phối/nhân viên/khách, so sánh giao-trả và tiến độ nhiều xe.
- [x] Tích hợp đặt nhiều xe, đồng bộ kết quả idempotent và chặn API cũ vượt quy trình.
- [x] Unit, API, DB invariants, đồng thời và kiểm thử trình duyệt; sửa và chạy lại ca bị ảnh hưởng.
- [x] Cập nhật main/VPS, xác nhận CI và website sau migration.

## Kiểm chứng local

75 unit test đạt; 13 nhóm VR6 API/DB/đồng thời đạt; luồng trình duyệt ba vai trò đạt qua đặt 2 xe, giao đủ, trả sớm 1 xe và nhận về kho; kiểm tra khách 390/768/1440px, Admin/header 390/768/1024/1440px. Hồi quy nghiệp vụ nền, nội dung/xe, thanh toán VietQR, ảnh lịch sử và đặt xe đồng thời được kiểm tra ở DB 55439, không ghi fixture lên VPS.

Đặc tả và ma trận US01–US14: [VR6-Giao-nhan.md](VR6-Giao-nhan.md).

## Kiểm chứng CI và VPS

- Actions run 50710318158 dừng ở kiểm thử vì lịch fixture dùng múi giờ máy runner UTC. Chưa deploy ở lần này.
- Đã sửa fixture dùng Asia/Ho_Chi_Minh tường minh, kiểm tra local dưới TZ=UTC và chạy CI lại.
- Actions run 50710408615 thành công trên PHP 8.4/PostgreSQL 16: lint, 75 unit test, JS, 13 nhóm VR6 API/DB/đồng thời và triển khai. Commit chức năng dbca7a2.
- Website thật: logistics.html và rent-multiple.html HTTP 200; GET logistics chưa đăng nhập trả 401. Đăng nhập Admin kiểm thử, API theo quyền và bố cục 390/1024/1440px đạt.
- Không tạo đơn/ảnh fixture trên VPS. Dữ liệu trước nâng cấp giữ quy trình lịch sử; bảng công việc mới chưa tự sinh dữ liệu hồi tố. Backup trước migration: shared/backups/before-20261221-015338.dump.
- micar-php, PHP-FPM và scheduler SieuSubMxh vẫn active; website SieuSubMxh HTTP 200 sau triển khai.

## Các vòng rà soát đã xử lý

1. Kiểm tra nghiệp vụ/API và SQL: thêm tình trạng kho bắt buộc, khóa dữ liệu sau xác nhận, kiểm tra đúng danh tính, không bỏ qua luồng bằng API cũ, không xuất giao xe chưa về kho ở công việc khác.
2. Kiểm tra đồng thời: chặn phân công trùng lịch và đơn nhóm không tạo một phần khi có xe xung đột.
3. Kiểm tra giao diện: sửa tràn ngang 390px, ẩn shortcut quản trị với khách và tách nhãn trạng thái vật lý khỏi tất toán. Header giữ căn giữa.
4. Kiểm tra hồi quy: thuê xe, nội dung, VietQR, ảnh lịch sử, phân quyền và đồng thời; fixture lịch sử chỉ trong DB test.
5. Kiểm tra CI khác môi trường: sửa timezone fixture và xác nhận PostgreSQL 16 trước deploy.

Giới hạn: chưa kết nối hệ thống hợp đồng/đặt hàng bên ngoài bằng webhook/queue; hợp đồng là tham chiếu được điều phối ghi nhận. Ảnh lưu thời điểm tải, không chứng thực thời điểm chụp. Chưa đánh giá tải production lớn; advisory lock ưu tiên tính đúng đắn cho nhóm demo nhỏ.

Rà soát đồng thời bổ sung: khi xác nhận phải chờ giao dịch cập nhật biên bản, thời điểm xác nhận lấy clock_timestamp() tại lúc thực thi, tránh bị coi sớm hơn biên bản vì timestamp bắt đầu transaction. Ca chờ khóa/cập nhật/xác nhận đã được bổ sung vào nhóm VR6-12 và đạt dưới TZ=UTC.
