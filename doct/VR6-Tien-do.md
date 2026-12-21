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
- [ ] Cập nhật main/VPS, xác nhận CI và website sau migration.

## Kiểm chứng local

75 unit test đạt; 13 nhóm VR6 API/DB/đồng thời đạt; luồng trình duyệt ba vai trò đạt qua đặt 2 xe, giao đủ, trả sớm 1 xe và nhận về kho; kiểm tra khách 390/768/1440px, Admin/header 390/768/1024/1440px. Hồi quy nghiệp vụ nền, nội dung/xe, thanh toán VietQR, ảnh lịch sử và đặt xe đồng thời được kiểm tra ở DB 55439, không ghi fixture lên VPS.

Đặc tả và ma trận US01–US14: [VR6-Giao-nhan.md](VR6-Giao-nhan.md).
