# Báo cáo rà soát FE và BE MiCar

## Phạm vi đã thực hiện

Hệ thống dùng PHP thuần, PostgreSQL và session cùng tên miền. Đợt rà soát cập nhật ba vai trò Admin, Nhân viên và Người dùng xuyên suốt database, API và giao diện. Mã nguồn và dữ liệu vẫn ở môi trường local.

## Thay đổi chính

| Phần | Kết quả |
|---|---|
| Phân quyền | Admin truy cập toàn bộ quản trị và đổi vai trò tài khoản. Nhân viên chỉ có khu vực đơn thuê. Người dùng truy cập đơn của mình. API kiểm tra quyền độc lập với việc ẩn nút. |
| Tiếp nhận và phân công | Nhân viên tiếp nhận đơn chờ. Admin phân công hoặc đổi người phụ trách. Nhân viên khác bị chặn cập nhật đơn. Khóa dòng trong transaction xử lý tranh chấp. |
| Giao và nhận xe | Trạng thái giao xe đi tuần tự chờ giao → đang giao → đã giao. Chỉ áp dụng cho đơn giao tận nơi. Sau bàn giao, khách xác nhận đã nhận xe trong Chuyến của tôi. |
| Thanh toán | Giữ chỗ 30%, xác nhận thủ công trong 15 phút. Bổ sung ghi nhận đã thu khoản còn lại. Chỉ hoàn tất chuyến sau khi khoản này được ghi nhận. Hủy và hoàn tiền cần Admin. |
| Giấy tờ | Nhân viên chỉ xem giấy tờ của khách ở chuyến đang phụ trách. Admin xem và duyệt hồ sơ. Thay thông tin định danh làm hồ sơ trở về chờ xác minh. |
| Trải nghiệm khách | Link xe sai hiện thông báo và lối quay lại danh sách. Đặt xe yêu cầu đăng nhập. Đơn cũ đọc đúng thông tin xe dù xe đã ngừng nhận đơn. |
| Danh mục và bộ lọc | Loại xe, số chỗ và nhiên liệu lấy theo danh mục thực tế, bao gồm xe mới do Admin thêm. Số xe của thành phố đếm xe đang nhận đơn. |
| Xử lý lỗi | Từ chối JSON sai định dạng, trường dữ liệu sai kiểu và request JSON quá lớn. Báo lỗi ngay trong hộp thoại admin. Đăng xuất đợi server xác nhận. |
| Cài đặt | Cấu hình .env ngoài thư mục web, có .env.example. Setup chạy lại được, cập nhật schema và hỗ trợ tạo Admin ban đầu. Tài khoản nhân sự có thể để trống điện thoại khi chưa cung cấp. |
| Sidebar | Nới sidebar desktop, chia rõ icon/nhãn và bổ sung cuộn cho menu ở màn hình thấp. Mobile dùng menu cuộn ngang. |

Việc yêu cầu ghi nhận khoản còn lại trước khi hoàn tất là quy tắc bổ sung trong đợt rà soát này để đối chiếu phần 70% thanh toán khi nhận xe. Nhân viên chỉ bấm xác nhận sau khi đã thu tiền thực tế.

## Kiểm thử đã chạy

- Lặp lại kiểm tra tích hợp sau các nhóm thay đổi. Gồm đăng ký, đăng nhập, báo giá, giữ xe, hết hạn, lịch trùng, quyền sở hữu, hủy và hoàn, đánh giá và liên hệ.
- Kiểm tra riêng ba vai trò, chặn API quản trị đối với Nhân viên, chặn tự nâng quyền, tranh chấp tiếp nhận đơn, phân công và thay người phụ trách.
- Chạy 6 session đồng thời trên PHP nhiều worker và PostgreSQL. Một đơn được tạo, năm request còn lại nhận 409. Đơn thắng được hủy sau bài kiểm tra.
- Chrome chạy qua 7 mục Admin, sửa giá, khuyến mãi, tìm kiếm, liên hệ và responsive desktop/mobile.
- Chrome kiểm tra đăng ký bằng form, đặt xe, đồng hồ giữ chỗ và đọc lại đơn sau tải trang.
- Chrome upload ảnh giấy tờ thật, đọc ảnh qua phiên hợp lệ và từ chối tệp giả ảnh.
- Chrome chạy toàn luồng với ba phiên độc lập. Admin thêm xe, khách đăng ký và đặt, Nhân viên tiếp nhận/xác nhận tiền/bàn giao, khách xác nhận nhận xe, Nhân viên ghi nhận phần còn lại và hoàn tất. Xe kiểm thử được ngừng nhận đơn sau bài kiểm tra.
- Kiểm tra cú pháp PHP và JavaScript, đối chiếu quyền menu Admin/Nhân viên, kiểm tra xe không tồn tại và khoảng ngày giờ không hợp lệ.

## Cách kiểm tra lại

- API dùng `python3 backend/tests/integration.py` trên database thử.
- Tranh chấp dùng `python3 backend/tests/concurrency.py`, mặc định cổng 8098 với PHP nhiều worker.
- Luồng trình duyệt lưu tại `backend/tests/browser-flow.cjs`. Cần Playwright và biến môi trường MICAR_TEST_ADMIN_EMAIL, MICAR_TEST_ADMIN_PASSWORD, MICAR_TEST_STAFF_EMAIL, MICAR_TEST_STAFF_PASSWORD. Có thể đặt MICAR_TEST_URL và MICAR_TEST_CHROME.

## Tài khoản và truy cập

Mở http://127.0.0.1:8097/. Hai tài khoản do người dùng yêu cầu đã được tạo và kiểm tra đăng nhập là admin@gmail.com với quyền Admin và nhanvien@gmail.com với quyền Nhân viên. Mật khẩu dùng đúng giá trị người dùng đã chỉ định. Tệp báo cáo tránh ghi lại mật khẩu.

## Giới hạn xác minh

Thanh toán và hoàn tiền vẫn cần thao tác giao dịch thực tế rồi ghi nhận trên hệ thống. Bản đồ giao xe mô phỏng. Chưa triển khai production, chưa tích hợp email khôi phục mật khẩu hoặc cổng thanh toán và chưa đo tải lớn. Kiểm tra đồng thời là sáu session, không đại diện cho năng lực phục vụ production.

Database local chứa tài khoản, đơn, đánh giá và phiếu liên hệ từ các bài kiểm tra. Thống kê hiện phản ánh cả dữ liệu này. Xe của bài kiểm tra toàn luồng đã tắt nhận đơn. Các bản ghi lịch sử được giữ để kiểm tra lại.

Sidebar đã được đo kiểm tra tại 1440×900, 1024×768, 800×500 và 390×844. Nhãn menu hiển thị đầy đủ. Ở desktop thấp, menu có cuộn riêng và nút đăng xuất vẫn nằm trong vùng nhìn thấy. Giá xe và mã khuyến mãi dùng trong bài kiểm thử giao diện đã được khôi phục/dọn lại.

## Đợt tinh chỉnh giao diện khách và quản trị

Đã chỉnh font, độ tương phản chữ phụ, nhãn form, viền, trạng thái focus, nút, ảnh và tương tác trên thẻ xe. Header khách bám đầu trang để điều hướng khi cuộn. Form trên mobile dùng cỡ chữ 16px. Tóm tắt đơn được đưa lên trước form trên mobile để khách xem xe và tổng tiền trước khi điền thông tin. Nội dung thanh toán được sửa cho đúng quy trình nhân viên xác nhận thủ công trong hạn 15 phút.

Admin được chỉnh khoảng cách, phân cấp tiêu đề, bảng, ô tìm kiếm, nút thao tác, hộp thoại và biểu tượng sidebar. Ở màn hình vừa, thống kê chuyển thành hai cột. Các tên tab đã chốt được giữ, tab đầu là Tổng quan.

Thứ tự địa điểm được cố định là Hà Nội → Đà Nẵng → TP. Hồ Chí Minh trong catalog backend, dữ liệu mẫu frontend, các dropdown, địa điểm nổi bật, footer và form thêm xe admin. Nội dung giới thiệu liệt kê địa điểm theo cùng thứ tự.

Đã kiểm tra 10 trang khách tại 1440px, 768px và 390px, không phát hiện tràn ngang trang trong các lượt kiểm tra. Đã xem ảnh chụp trang chủ, danh sách và đặt xe. Các lượt kiểm tra admin/sidebar/phân quyền, thao tác chỉnh xe/khuyến mãi/liên hệ và luồng ba vai trò bằng Chrome đã chạy qua. Kiểm thử API tích hợp vẫn chạy qua sau các thay đổi giao diện.

Xe tạo bởi bài kiểm thử được tắt nhận đơn để tránh xuất hiện trên danh mục khách. Các bản ghi lịch sử kiểm thử vẫn giữ trong database local. Ảnh xe và ảnh địa điểm tiếp tục dùng nguồn có sẵn của dự án, việc tải ảnh phụ thuộc dịch vụ bên ngoài.

## Tối ưu cấu trúc mã nguồn

Đã nhóm sáu file nghiệp vụ trong backend/app. frontend/api/index.php trở thành điểm vào ngắn, gọi backend/router.php. Bootstrap, database, storage và tests giữ các nhiệm vụ riêng. Chức năng thêm xe được gom vào app/vehicles.php để sửa nghiệp vụ xe ở một nơi.

Đã bỏ frontend/js/data.js và chuyển FAQ vào backend/database/catalog.json. Frontend nhận catalog và FAQ qua API. Các điều khiển đăng nhập demo cũ và dữ liệu tài khoản demo được gỡ khỏi frontend. Header, footer và thẻ xe nằm trong components.js, API và bộ nhớ phiên nằm trong store.js, giao diện nhân viên/quản trị nằm trong admin.js. JavaScript riêng của trang khách vẫn đặt trong HTML cùng tên để dễ tìm theo trang.

Các URL trang và action API tiếp tục dùng đường dẫn hiện tại. Ảnh giấy tờ vẫn nằm tại backend/storage/documents. README ở gốc có sơ đồ và bảng tìm file theo công việc. PHP và JavaScript dùng chung được định dạng lại để dễ đọc.

Đã chạy lại setup, kiểm tra cú pháp, API tích hợp, sáu phiên đặt xe đồng thời, kiểm tra tải 11 trang, upload/xem ảnh giấy tờ, kiểm tra quyền Admin/Nhân viên và toàn bộ luồng ba vai trò qua trình duyệt sau khi đổi đường dẫn. Các tham chiếu nội bộ trong HTML đã được kiểm tra.

Nhóm cuối sidebar có Trang Admin dành riêng Admin, Trang người dùng và Đăng xuất, kèm biểu tượng và vùng bấm đầy đủ. Sidebar vẫn hỗ trợ cuộn ở màn hình thấp.

## Bỏ dữ liệu mẫu và hoàn thiện luồng vận hành

### Dữ liệu chính

Đã sao lưu database micar trên PostgreSQL chính trước khi dọn các dữ liệu kiểm thử đã xác định. Bản dump nằm tại backend/storage/backups/micar-before-demo-cleanup-20261220-162417.dump.

Đã xóa 105 tài khoản thử, 17 xe mẫu/thử, 115 đơn thử, 82 bản ghi thanh toán, 369 sự kiện thử, 17 đánh giá, 17 phiếu liên hệ và 3 khuyến mãi mẫu. Giữ hai tài khoản admin@gmail.com và nhanvien@gmail.com với vai trò và mật khẩu theo yêu cầu. Các dấu hiệu nhận diện dựa trên email/tên của fixture, ID xe thử và so khớp toàn bộ dữ liệu với catalog mẫu. Dữ liệu đã chỉnh sửa hoặc chưa xác định là mẫu được giữ. Mã khuyến mãi MICAR mới đang có trong database chính được giữ nguyên.

Setup đã bỏ nhập xe, khuyến mãi và FAQ mẫu. Nội dung ban đầu chỉ gồm ba địa điểm hoạt động và thông tin website để trống khi chưa được nhập. Các dữ liệu thử được đặt riêng trong backend/tests và chỉ nhập ở database thử cổng 55439, qua máy chủ cổng 8098. Website chính dùng PostgreSQL cổng 5432 và máy chủ cổng 8097.

### Các luồng được bổ sung

- Form thêm và sửa xe dùng chung toàn bộ trường thông tin, địa điểm, mô tả, tiện ích, phí và hình thức giao nhận. Upload ảnh thật JPG/PNG/WebP tối đa 5 MB/ảnh và 10 ảnh/xe.
- Nội dung website quản lý thông tin liên hệ, văn phòng và FAQ trong PostgreSQL. Các số điện thoại, email, địa chỉ, mã đăng ký và cam kết phản hồi mẫu đã được gỡ khỏi frontend.
- Điểm đánh giá và số chuyến lấy từ review công khai và đơn hoàn thành. Đánh giá gắn trong JSON xe mẫu được loại khỏi dữ liệu hiển thị.
- Admin phản hồi phiếu hỗ trợ. Khách đăng nhập xem lịch sử yêu cầu và phản hồi của mình. Ghi chú nội bộ không được trả cho khách.
- Admin có thể từ chối yêu cầu hủy kèm lý do. Khách thấy phản hồi trong chi tiết đơn.
- Trang giao xe dùng trạng thái và lịch sử xử lý thực, làm mới mỗi 20 giây. Đã bỏ tuyến xe, vị trí và thời gian đến giả lập.
- Admin hỗ trợ đặt lại mật khẩu, cần nhập lại mật khẩu Admin. Phiên đăng nhập của tài khoản được reset bị thu hồi. Đổi mật khẩu cá nhân cũng thu hồi các phiên khác.
- Danh sách trống, xe chưa có đánh giá và thông tin chưa nhập có trạng thái phù hợp. Bộ lọc giá lấy giới hạn theo danh mục thực.

### Kiểm tra

Đã chạy lại kiểm thử API tích hợp, quyền theo ba vai trò, sáu yêu cầu đặt xe đồng thời, upload ảnh, thêm/sửa/tạm ngừng xe, nội dung/FAQ, quyền sở hữu phiếu hỗ trợ, ghi chú nội bộ, phản hồi hủy, lịch sử đơn và thu hồi session sau đổi/reset mật khẩu.

Chrome đã chạy form quản lý nội dung, upload ảnh và thêm/sửa xe, toàn luồng ba vai trò qua giao nhận và đọc lịch sử thực. Đã kiểm tra 10 trang khách tại 1440px, 768px và 390px với dữ liệu chính đã dọn. Phần Admin được kiểm tra cả 8 mục. Bản ghi khuyến mãi do người dùng bổ sung trong lúc kiểm tra được bảo toàn.

Hệ thống vẫn xác nhận thanh toán và hoàn tiền thủ công. Chưa tích hợp cổng thanh toán, SMTP khôi phục mật khẩu hay GPS. Thông tin đơn vị và văn phòng cần dữ liệu thật do Admin nhập. Chưa triển khai production hoặc kiểm tra tải lớn.

Đã bổ sung kiểm tra giảm giá ở backend, gồm ngày thuê tối thiểu, mức giảm tối đa, mã bị tắt và trường hợp mức tối đa bằng 0 được hiểu là không giới hạn, thống nhất với phần tính thử trên frontend. Mã đang bật cần có mức giảm hợp lệ và không được đồng thời giảm phần trăm lẫn số tiền cố định. Các ảnh PNG 1×1 đúng nội dung fixture của bài kiểm thử đã được chuyển khỏi thư mục upload công khai vào thư mục sao lưu.

Hai tài khoản chính đã được kiểm tra đăng nhập lại sau khi dọn dữ liệu. Luồng xác nhận nhận xe, xem lịch sử thực, gửi phiếu hỗ trợ bằng form, Admin phản hồi và khách đọc phản hồi đã chạy qua trên database kiểm thử. Việc đổi/reset mật khẩu và thu hồi session được kiểm tra riêng, giữ nguyên mật khẩu hai tài khoản người dùng yêu cầu.


## Cập nhật bàn giao 20/12/2026

Các lỗi nghiệp vụ trong đợt rà soát đã có sửa và kiểm tra tái diễn. Tài liệu hiện hành: [Requirement & Design](Requirement-Design.md), [Unit Test](Unit-Test.md), [Release Notes](Release-Notes.md). Phần thành viên/đóng góp và thao tác nộp bài để sau theo yêu cầu. Các mô tả trước đây là lịch sử, cần đối chiếu bản hiện hành.
