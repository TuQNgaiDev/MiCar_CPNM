# Kế hoạch và chỉ mục bàn giao MiCar

> Luồng demo hiện hành: [Luong-demo-tinh-gon.md](Luong-demo-tinh-gon.md). Phần giao nhận/thanh toán thao tác thủ công bên dưới mô tả bản trước nâng cấp, được giữ để tra cứu lịch sử.


Cập nhật ngày 20/12/2026. Bản này thay kế hoạch triển khai ban đầu; hành vi hiện tại được mô tả trong Requirement-Design.md.

## Phương án hiện tại

PHP thuần + PDO + PostgreSQL, đăng nhập bằng session; frontend HTML/CSS/JavaScript gọi API cùng tên miền. Tách frontend và backend, mỗi nhóm chức năng có một tệp chính, không chia nhỏ thành quá nhiều lớp.

Ba vai trò: Admin quản lý toàn website; Nhân viên tiếp nhận và giao nhận chuyến được phân công; Người dùng thuê và nhận xe. Quyền được kiểm tra tại backend.

Đơn chờ giữ lịch 15 phút. Giữ chỗ 30%, thanh toán/hoàn tiền ghi nhận thủ công. Khách tự hủy đơn chờ; với đơn xác nhận thì gửi yêu cầu để Admin xử lý. Giá thay đổi phải được khách đồng ý lại. Hoàn tất cần đã thanh toán đủ và khách xác nhận nhận xe; giao tận nơi còn cần trạng thái đã giao. Theo dõi dùng lịch sử/trạng thái thật, chưa tích hợp bản đồ GPS.

Xe, khuyến mãi có mô tả, nội dung, hồ sơ/giấy tờ, đơn, thanh toán, đánh giá và hỗ trợ lấy từ PostgreSQL. Admin nhập dữ liệu qua giao diện; không đưa fixture vào database chính. Ba địa điểm luôn theo thứ tự Hà Nội → Đà Nẵng → TP. Hồ Chí Minh.

## Tài liệu đối chiếu đề môn học

| Hạng mục | Tệp bàn giao |
|---|---|
| Requirement & Design | [Requirement-Design.md](Requirement-Design.md): phạm vi, vai trò, yêu cầu, use case, quy tắc, kiến trúc, trạng thái, trình tự, ERD và truy vết |
| Source Code | frontend/, backend/; cách chạy ở [README](../README.md) và [backend/README](../backend/README.md) |
| Unit Test | [Unit-Test.md](Unit-Test.md), backend/tests/unit.php và [log](kiem-thu/unit-test.log) |
| Release Notes và cách chạy | [Release-Notes.md](Release-Notes.md) |

Báo cáo tiến độ và rà soát cũ được giữ để theo dõi lịch sử. Khi nội dung cũ khác bản thiết kế hiện tại, dùng Requirement-Design.md làm căn cứ.

## Phần để sau theo yêu cầu

Thông tin thành viên, phần việc và tỷ lệ đóng góp chưa điền. Link GitHub, form và hạn nộp 24 giờ chưa thực hiện. Chưa kết nối cổng thanh toán, email hay GPS; đây là giới hạn phạm vi đã ghi trong Release Notes.

## Trọng tâm VR6 từ 21/12/2026

Đặc tả giao/thu hồi cho đơn mới, biên bản, xác nhận, điều phối và đơn nhiều xe ở [VR6-Giao-nhan.md](VR6-Giao-nhan.md). Phần này thay quy trình giao nhận đơn giản của kế hoạch nền; giữ nguyên thanh toán thủ công/giữ chỗ 15 phút.
