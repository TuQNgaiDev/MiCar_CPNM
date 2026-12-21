# Hoàn thiện tính năng cơ bản MiCar

- Tài khoản: họ tên không chỉ gồm khoảng trắng, ngày sinh hợp lệ không ở tương lai; số di động Việt Nam 10 chữ số đầu 03/05/07/08/09. Chấp nhận +84 và khoảng trắng/dấu phân cách rồi chuẩn hóa về 0. Áp dụng ở đăng ký, cập nhật hồ sơ và thông tin người thuê; đăng nhập bằng +84 được chuẩn hóa. Không tự thay dữ liệu tài khoản cũ.
- Lỗi trả thông báo tiếng Việt và trường cần sửa; FE focus/đánh dấu trường tương ứng, giữ nội dung để sửa.
- Admin/nhân viên đăng nhập luôn vào manage.html, kể cả có redirect về trang khách; khách giữ điều hướng hợp lệ. Khách đã đăng nhập vào quản lý được báo không có quyền.
- Lịch xe: trang chi tiết kiểm tra lại ngày/giờ ngay khi thay đổi, chặn chọn thuê nếu trùng hoặc chưa xác nhận được lịch; bỏ kết quả phản hồi cũ, có thử lại khi mất kết nối. Danh sách và chi tiết dùng chung availability, bao gồm giữ chỗ, ngừng nhận và xe trả trễ. BE vẫn kiểm tra lại khi tạo đơn.
- Tài khoản đổi nhãn cột đúng. Bỏ nhãn/bộ lọc Đặt nhanh vì mọi đơn cùng luồng xác nhận. Đang nhận đặt xe là cờ hiển thị nhận đơn; Miễn thế chấp tài sản không miễn giữ chỗ 30%. Trường instantBook cũ giữ tương thích dữ liệu.
- Tổng kết tài chính lấy số đã thu/hoàn từ ledger; tách tiền thuê, giảm giá, phí giao nhận, giữ chỗ, phụ phí chờ/đã xác nhận, đã thu, đã hoàn, còn thu/còn hoàn. Không cộng giữ chỗ hai lần, không cộng phụ phí chưa duyệt vào nghĩa vụ thu.
- booking-summary.html chỉ đọc đơn được cấp quyền, in/lưu PDF gồm tổng kết và ảnh/biên bản, xác nhận hai bên. Không phải hóa đơn điện tử. Không tải dữ liệu từ tài khoản khác.

Kiểm thử: 111 unit test; 41 nhóm API hiện hành; browser-basic-completeness 4 nhóm, browser-rental-polish 3 nhóm và browser-flow-exceptions 5 nhóm. PDF được xuất và xem lại, kiểm tra hiển thị 390/1440px, quyền riêng tư và tải ảnh biên bản. API mới được chạy trong CI trước triển khai. Các thao tác ghi chỉ thử local/PostgreSQL riêng; VPS kiểm tra chỉ đọc.
