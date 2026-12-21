# Nghiệm thu luồng demo tinh gọn MiCar

## Trước nâng cấp

- Đã fetch toàn bộ nhánh origin và kiểm tra diff, nhánh hau/footer-update đã nằm trong main qua PR #2.
- Đã fast-forward local lên 87c0426 trước khi sửa; giữ tên MiCar theo xác nhận người dùng.
- Không thay remote upstream, tên miền, database hay tài khoản hiện có.

## Các vòng kiểm tra local

1. **API:** 7 nhóm demo: xác nhận mô phỏng một lần, lịch/địa chỉ từ đơn, quyền nhân viên, gửi biên bản và yêu cầu sửa, nhận/trả tại cửa hàng hoặc tận nơi, thu tiền ở cả hai mốc, kết thúc tự động.
2. **Đồng thời/tác vụ nền:** CLI tự phân công không cần mở trang; mốc 59 phút chưa phân công, sau 60 phút có nhân viên phù hợp thì phân công, không phù hợp tiếp tục chờ; hai phiên xác nhận cùng một QR chỉ một khoản giữ chỗ và một công việc.
3. **Chứng cứ:** không sửa bản đã gửi; yêu cầu kiểm tra lại tạo phiên bản mới, không xóa bản cũ; sai người hoặc thiếu biên bản/ảnh bị chặn.
4. **Giao diện:** 3 phiên Admin/Nhân viên/Khách qua đặt xe, QR demo, chọn nhân viên, một nút gửi biểu mẫu+ảnh, khách kiểm tra lại, nhận xe, thu khoản còn lại, trả tận nơi, xe về cửa hàng và kết thúc. Kiểm tra 390/768/1440px và rà ảnh chụp màn hình.
5. **Trang phụ:** trang chủ/danh sách xe/login/register không tràn ngang; quản lý chỉ còn Xe/Tài khoản, hồ sơ bỏ tab giấy tờ, đường giao nhận cũ chuyển hướng.
6. **Tương thích:** đơn cũ đang thuê vẫn kết thúc qua khu vực riêng, giữ ảnh/lịch sử. Hồi quy API thanh toán cũ, nội dung/xe, phân quyền, 6 phiên đặt cùng lịch, 13 nhóm VR6 nền và 75 unit test đạt.

Log trong doct/kiem-thu: demo-flow-api.log, demo-flow-browser.log, demo-shells.log, demo-legacy-browser.log và các log hồi quy. Ảnh minh họa là từ local sau kiểm thử, dữ liệu thử không đưa lên VPS.

## Triển khai

- [x] CI PostgreSQL 16: syntax, 75 unit tests, VR6 nền và demo mới.
- [x] Backup trước migration và triển khai bản mới.
- [x] Cài cron riêng user micar; kiểm tra CLI và cron service.
- [x] Kiểm tra HTTPS, đăng nhập, menu khách, trang công việc và API phân quyền.
- [x] Đối chiếu SHA local/main/VPS; kiểm tra SieuSubMxh không bị ảnh hưởng.

Các mục triển khai chỉ đánh dấu sau khi có kết quả thực tế. Phạm vi và hướng dẫn ở [Luong-demo-tinh-gon.md](Luong-demo-tinh-gon.md).

## Kết quả triển khai thực tế

- CI run 50729697078 thành công trên PHP 8.4/PostgreSQL 16, chạy 75 unit test + 13 nhóm VR6 nền + 7 nhóm demo mới trước deploy.
- Bản chức năng 1dcd952 đã triển khai; backup trước migration before-20261221-044043.dump đã kiểm tra đọc được bằng pg_restore --list.
- Đã kiểm tra trình duyệt HTTPS bằng cặp tài khoản kiểm thử dành riêng: Admin và Nhân viên vào đúng trang làm việc, link quản lý chỉ hiện với Admin; phía Đơn của tôi không có menu Giao nhận. Các màn 390/768/1440px không tràn ngang.
- Đơn cũ trên VPS giữ nguyên: 1 completed, 2 expired, 3 ongoing ở thời điểm đối chiếu. Không tạo đơn, chuyển tiền hay ảnh fixture trên VPS.
- Cron riêng /etc/cron.d/micar-dispatch, root:root 644, chạy user micar; đã quan sát lần chạy thực tế 11:42:01 ngày 21/12/2026, flock đúng user, không lỗi. Không phụ thuộc có người mở web.
- Anonymous deliveryFlow trả 401; trang status/work/my-bookings HTTP 200. micar-php, cron, PHP-FPM và scheduler SieuSubMxh vẫn active, website SieuSubMxh HTTP 200.
- Sau triển khai, rà thêm và bỏ lựa chọn khuyến mãi/bảo hiểm nâng cấp/thống kê chủ xe ở các form đặt xe; kiểm tra lại E2E và các trang phụ trước khi cập nhật tiếp.
