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

- [ ] CI PostgreSQL 16: syntax, 75 unit tests, VR6 nền và demo mới.
- [ ] Backup trước migration và triển khai bản mới.
- [ ] Cài cron riêng user micar; kiểm tra CLI và cron service.
- [ ] Kiểm tra HTTPS, đăng nhập, menu khách, trang công việc và API phân quyền.
- [ ] Đối chiếu SHA local/main/VPS; kiểm tra SieuSubMxh không bị ảnh hưởng.

Các mục triển khai chỉ đánh dấu sau khi có kết quả thực tế. Phạm vi và hướng dẫn ở [Luong-demo-tinh-gon.md](Luong-demo-tinh-gon.md).
