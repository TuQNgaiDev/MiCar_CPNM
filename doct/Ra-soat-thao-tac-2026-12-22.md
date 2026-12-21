# Rà soát nút thao tác MiCar — 22/12/2026

## Những điểm đã sửa

| Khu vực | Vấn đề | Xử lý |
|---|---|---|
| Hồ sơ quản trị | Luôn có nút xem ảnh dù chưa có giấy tờ | API trả cờ tồn tại ảnh; chỉ hiển thị liên kết thật, không lộ đường dẫn lưu trữ |
| Hồ sơ quản trị | Trộn xác minh giấy tờ với quản lý Admin/nhân viên | Tách thông tin, giấy tờ (nếu liên quan), nhận việc, vai trò và mật khẩu thành các phần rõ ràng |
| Xác minh | Ghi chú bị bắt buộc ngầm; mặc định quyết định duyệt | Ghi chú không bắt buộc; chọn quyết định rõ ràng. Chỉ cho duyệt nếu đủ số và hai ảnh, backend vẫn kiểm tra |
| Vai trò | Cho lưu quyền chính mình hoặc vai trò chưa thay đổi | Giải thích cần Admin khác, không hiện nút không thực hiện được; chỉ bật Lưu khi đổi giá trị |
| Lưu dữ liệu | Lỗi ở đầu hộp thoại, xa nút vừa bấm; tải lại lỗi bị hiểu là chưa lưu | Lỗi ngay trong nhóm thao tác, giữ nội dung và cho thử lại. Phân biệt lưu thành công với tải lại danh sách thất bại |
| Bấm liên tục | Một số form có thể gửi nhiều lần | Khóa khi đang gửi ở đăng nhập, đăng ký, hồ sơ, đổi mật khẩu; giữ khóa sẵn có của đặt xe/giao nhận. Không tự gửi lại yêu cầu ghi dữ liệu khi mất mạng |
| Kết nối | Hiện Failed to fetch hoặc lỗi phân tích JSON | Thông báo tiếng Việt, hướng dẫn tải lại kiểm tra trạng thái nếu phản hồi máy chủ không hợp lệ |
| Giao nhận | Phản hồi làm mới chậm có thể xóa nội dung vừa nhập | Không render phản hồi cũ hoặc khi đã có nội dung chưa gửi/đang lưu; chặn làm mới liên tiếp. Giữ cảnh báo rời biên bản, không thêm lưu nháp |
| Khởi tạo trang | Có thể bấm Hiện mật khẩu/Quên mật khẩu trước khi gắn sự kiện | Chỉ bật các nút khi giao diện sẵn sàng, đồng nhất nút Đăng nhập |
| Điều hướng | Quên mật khẩu về trang chủ; điều khoản đăng ký về FAQ không liên quan | Hướng dẫn đúng luồng Admin đặt lại mật khẩu; liên kết điều khoản sang policies.html |

## Kiểm thử

- `browser-account-actions.cjs`: thao tác nút/form thực tế, lỗi mạng, hủy xác nhận, bấm lặp, đặt lại mật khẩu đúng/sai, vô hiệu phiên cũ, liên kết ảnh, xác minh ghi chú trống, hồ sơ cá nhân, màn hình 390/768/1440px.
- `browser-flow-exceptions.cjs`: thêm tình huống làm mới đang chờ phản hồi rồi nhập biên bản; tiếp tục kiểm tra giao/nhận, hủy, đổi lịch, ảnh, đối chiếu/thu phụ phí và hoàn tất.
- `browser-rental-polish.cjs`: quản lý ưu đãi, voucher, chuyển mã sang đặt xe, xác nhận lại giá, trang chủ và phân trang.
- Unit và API tích hợp kiểm tra lại quy tắc nghiệp vụ, phân quyền và tính toàn vẹn dữ liệu. Xem các log trong doct/kiem-thu.

Kết quả local: 87/87 unit test; 34 nhóm API (13 VR6, 7 demo, 1 phân loại xe, 9 ngoại lệ, 4 ưu đãi/phụ phí); 5 nhóm thao tác tài khoản, 3 nhóm đặt xe/ưu đãi, 3 nhóm demo và 5 nhóm ngoại lệ trên trình duyệt đạt. Một fixture API từng trùng số điện thoại do chỉ dùng 8 chữ số cuối nanosecond (lặp mỗi 0,1 giây); tăng phần thời gian để tránh trùng khi chạy nhiều lần, chạy lại toàn bộ API đạt.

Các bài ghi dữ liệu chỉ chạy trên PostgreSQL kiểm thử riêng. Trên VPS chỉ kiểm tra đọc/hiển thị, không đổi quyền, mật khẩu, trạng thái công việc hoặc khoản thu thật của nhóm. Đây là phạm vi kiểm chứng, không phải khẳng định hệ thống không còn lỗi trong mọi tình huống/trình duyệt.
