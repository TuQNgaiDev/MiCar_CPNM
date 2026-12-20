# Tiến độ triển khai backend MiCar

## Đã triển khai

- PHP thuần, PostgreSQL qua PDO, session và kiểm tra CSRF.
- Nhập 12 xe từ danh mục FE, lấy danh mục qua API và đếm xe theo thành phố.
- Đăng ký, đăng nhập bằng email/số điện thoại, đăng xuất, sửa hồ sơ và đổi mật khẩu.
- Lưu giấy tờ, upload ảnh JPG/PNG tối đa 5 MB, trả ảnh qua API kiểm tra quyền.
- Tính giá phía server, áp dụng khuyến mãi, bảo hiểm và tiền giữ chỗ 30%.
- Transaction khóa dòng xe để chống đặt lịch giao nhau, giữ lịch 15 phút và giải phóng đơn hết hạn.
- Danh sách/chi tiết đơn riêng cho từng khách, hủy đơn chờ, yêu cầu hủy đơn đã xác nhận.
- Trang nhân viên xác nhận tiền, bàn giao, hoàn tất, duyệt hủy, ghi nhận hoàn tiền và cập nhật giao xe.
- Đánh giá cho mỗi đơn hoàn thành, phiếu liên hệ lưu PostgreSQL.
- FE gọi API thay việc lưu nghiệp vụ vào localStorage. Trang đặt xe hiển thị đồng hồ giữ xe.

## Đã kiểm tra

- Cú pháp toàn bộ PHP, JavaScript dùng chung và script trong HTML.
- API đăng ký, báo giá, trùng lịch, quyền sở hữu, hết hạn, hồ sơ, quyền nhân viên và đăng xuất.
- Xác nhận tiền, ngăn xác nhận lặp, bàn giao, hoàn tất, đánh giá và ngăn đánh giá lặp.
- Gửi phiếu liên hệ, yêu cầu hủy đã xác nhận, hoàn tiền và ngăn hoàn lặp.
- Chrome headless tải 11 trang, gồm trang nhân viên, không phát sinh ngoại lệ JavaScript.
- Chrome thực hiện đăng ký qua form, chuyển hồ sơ, gửi form đặt xe, hiển thị countdown và đọc lại đơn.
- Upload ảnh thật, đọc ảnh trong phiên đăng nhập và từ chối tệp giả ảnh.

## Quyết định triển khai và giới hạn

Bộ lọc, sắp xếp và phân trang dùng danh mục nhận từ API rồi xử lý bằng JavaScript hiện có. Kiểm tra lịch trống và kiểm tra cuối khi tạo đơn chạy ở server.

Thành phố và khuyến mãi dùng catalog.json trong backend. Xe nằm trong PostgreSQL. Ảnh xe và đánh giá mẫu được giữ trong danh mục để tiếp tục hiển thị nội dung FE. Đánh giá mới lưu trong PostgreSQL.

Bản đồ tiếp tục mô phỏng. Thanh toán/hoàn tiền được nhân viên ghi nhận sau khi thực hiện giao dịch thực tế. Quên mật khẩu tiếp tục hiển thị thông tin liên hệ hỗ trợ.

Màn hình nhân viên dùng giao diện tối thiểu để thao tác và xem dữ liệu. Chưa kiểm tra tải lớn hoặc triển khai production. Các bài kiểm tra trùng lịch dùng hai phiên khách liên tiếp, chưa phải phép đo tải đồng thời nhiều tiến trình.

PostgreSQL kiểm thử chạy riêng tại /tmp/micar-pg-dev, cổng 55439, database micar. Có dữ liệu kiểm thử. Tài khoản nhân viên local lưu trong backend/storage/local-staff.txt, được loại khỏi Git.

Hướng dẫn cài đặt nằm trong backend/README.md. Kiểm thử API có thể chạy lại bằng backend/tests/integration.py. Thay đổi hiện ở local.

## Giao diện admin

Đã thay giao diện nhân viên dạng dữ liệu thô bằng khu vực quản trị gồm 7 mục trong sidebar. Dùng cùng font Be Vietnam Pro và màu xanh MiCar, nền sáng, bảng danh sách và hộp thoại chi tiết. Giao diện điều hướng bằng hash trong staff.html để dùng chung khung trang.

Có tổng quan, xử lý đơn theo trạng thái, chỉnh tên/giá/phí giao/địa chỉ/tình trạng xe, duyệt hoặc từ chối hồ sơ, tạo/sửa/bật tắt khuyến mãi, ẩn/hiện đánh giá và cập nhật phiếu hỗ trợ kèm ghi chú. Khuyến mãi được chuyển sang bảng promotions trong PostgreSQL.

Đã kiểm tra trên Chrome ở desktop 1440px và mobile 390px. Đăng nhập nhân viên, chuyển 7 mục, sửa giá rồi khôi phục giá gốc, tạo mã thử rồi xóa, tìm kiếm và cập nhật phiếu hỗ trợ đều hoạt động. Không có ngoại lệ JavaScript hoặc tràn chiều ngang ở mobile trong lượt kiểm tra.

Phạm vi quản lý xe hiện hỗ trợ chỉnh các thông tin vận hành của danh mục có sẵn. Thêm xe mới, đổi ảnh và chỉnh toàn bộ thông số xe cần bổ sung ở bước tiếp theo. Thống kê tiền giữ chỗ hiện tổng hợp toàn bộ thời gian. Giao diện dùng dữ liệu kiểm thử local đang có.

## Thêm xe cho thuê

Đã bổ sung nút Thêm xe ở mục Quản lý xe, nhập mã xe duy nhất, thông số cơ bản, chủ xe, thành phố/địa chỉ, giá thuê và phụ phí, tiện ích, mô tả và các lựa chọn giao xe/miễn thế chấp/đặt nhanh/nhận đơn. Ảnh nhập bằng 1–10 đường dẫn HTTP/HTTPS, mỗi dòng một ảnh.

Backend kiểm tra quyền nhân viên, mã xe, dữ liệu số, thành phố và đường dẫn ảnh rồi lưu PostgreSQL. Xe mới có cấu trúc đầy đủ để hiển thị trong giao diện khách và đặt thuê. Đã kiểm tra bằng Chrome qua form thêm xe, trang chi tiết, báo giá, tạo đơn và hủy đơn thử. Kiểm thử API nghiệp vụ hiện có vẫn chạy qua. Xe kiểm thử được giữ trong database local cùng đơn hủy, dùng tên TOYOTA TEST 2025.


## Cập nhật bàn giao 20/12/2026

Các lỗi nghiệp vụ trong đợt rà soát đã có sửa và kiểm tra tái diễn. Tài liệu hiện hành: [Requirement & Design](Requirement-Design.md), [Unit Test](Unit-Test.md), [Release Notes](Release-Notes.md). Phần thành viên/đóng góp và thao tác nộp bài để sau theo yêu cầu. Các mô tả trước đây là lịch sử, cần đối chiếu bản hiện hành.
