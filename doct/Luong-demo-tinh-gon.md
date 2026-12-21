# MiCar — Luồng demo giao nhận tinh gọn

Chốt theo trao đổi ngày 21/12/2026. Tên hệ thống giữ **MiCar**. Không đổi tên miền/repository/database. Bản này thay luồng thao tác VR6 trước đó cho **đơn mới**; giữ nguyên chứng cứ/dữ liệu cũ để tra cứu.

## 1. Kiểm tra và hợp nhất nhánh trước nâng cấp

Đã fetch/prune origin. Nhánh còn tồn tại hau/footer-update (12d2d0a) đã được merge bằng PR #2 vào origin/main (87c0426); không có commit chưa hợp nhất trên nhánh này. Local cập nhật fast-forward 634b76a → 87c0426 trước khi sửa. Giữ cấu trúc/footer của thành viên, điều chỉnh nội dung/link theo phạm vi demo mới. Không sửa upstream của repo cũ.

## 2. Giao diện theo vai trò

- **Khách:** Trang chủ → Thuê xe → Đặt xe → QR demo → Đơn của tôi → **Chi tiết trạng thái**. Không có menu Giao nhận riêng. Tiến độ, nhân viên, lịch/địa chỉ, biên bản, ảnh và đề nghị trả xe ở cùng trang trạng thái.
- **Nhân viên:** Dashboard `manage.html` → Công việc được phân công → chi tiết, biên bản và thao tác của bước tiếp theo trong cùng dashboard.
- **Admin:** Một dashboard `manage.html`, sidebar gồm Đơn thuê / Xe cho thuê / Tài khoản. Danh sách đơn, chi tiết tiến độ, phân công, biên bản giao trả và xử lý xe đều nằm trong dashboard. Không còn điều phối thủ công hợp đồng, sẵn sàng, thời gian, địa chỉ qua nhiều form.
- Bỏ khỏi hành trình chính: menu liên hệ/hỗ trợ, form đánh giá xe, lựa chọn bảo hiểm nâng cấp/mã giảm giá và thống kê chủ xe, yêu cầu CCCD/GPLX khi đặt demo, tab giấy tờ cá nhân, các mục quản trị khuyến mãi/đánh giá/nội dung/hỗ trợ và menu Giao nhận cũ.
- API/dữ liệu lịch sử được giữ để tránh mất thông tin. logistics.html/delivery-tracking.html là đường chuyển hướng tương thích, không còn UI điều phối thứ hai. Bản ghi trước nâng cấp giữ đọc được; các đơn cũ đang thuê có thao tác kết thúc tương thích và bổ sung ảnh trong khu vực riêng, không tự chế biên bản hay xác nhận hồi tố.

## 3. Quy trình chính

1. **Đặt xe:** khách chọn xe, ngày/giờ, hình thức và địa chỉ. Giữ chỗ 15 phút trước khi xác nhận demo.
2. **QR demo:** hiển thị MB Bank 07999999991 / TRAN VAN TU và thông tin giữ chỗ. Ghi rõ không cần chuyển tiền thật. Bấm Xác nhận đã chuyển khoản (demo) ghi nhận một khoản giữ chỗ mô phỏng, xác nhận đơn ngay, chuẩn bị điều kiện hợp đồng/xe demo và tạo một việc giao theo lịch/địa chỉ đơn. Không xem đây là webhook/ngân hàng đã xác nhận.
3. **Phân công:** Admin chỉ chọn nhân viên, không nhập lại lịch hay địa điểm. Sau 60 phút **từ created_at của đơn thuê**, nếu chưa được phân công, tác vụ định kỳ chọn nhân viên staff đang hoạt động, khác khách, không trùng lịch và không đang thực hiện/thu hồi chuyến khác. Khoảng dự kiến mặc định 60 phút từ giờ giao, gồm thời gian phục vụ/di chuyển. Đây là khoảng cấu hình nghiệp vụ demo, không tính từ bản đồ thực tế.
4. **Giao xe:** nhân viên bấm Bắt đầu giao xe; điền km/nhiên liệu/tình trạng/phụ kiện/hư hỏng, chọn ảnh, bấm **Gửi biên bản cho khách xác nhận** một lần. Frontend tự lưu thông tin, upload ảnh, ghi nhận xác nhận của nhân viên theo thứ tự. Không có nút Lưu biên bản, Upload hay Hoàn tất giao bắt buộc riêng.
5. **Khách kiểm tra:** chọn Xác nhận nhận xe hoặc Yêu cầu kiểm tra lại. Xác nhận hợp lệ tự hoàn tất giao và chuyển Đang thuê. Yêu cầu kiểm tra lại giữ nguyên bản cũ đã khóa, ghi lý do, tạo phiên bản/lần thực hiện mới đang mở với thông tin kiểm tra đã điền lại; nhân viên sửa và cung cấp ảnh cho phiên bản mới rồi gửi lại. Không xóa lịch sử.
6. **Tiền còn lại:** nhân viên phụ trách có thể ghi nhận đã thu ở lúc giao hoặc nhận xe trả, một lần duy nhất. Chưa đủ tiền vẫn nhận xe trả được.
7. **Trả xe:** khách đề nghị lịch/địa chỉ (điền sẵn từ đơn, có thể trả sớm). Admin sắp xếp việc nhận trả từ thông tin này và chọn nhân viên. Nhân viên lập biên bản trả bằng cùng biểu mẫu; khách xác nhận trả xe tự ghi nhận đã nhận từ khách. Trả tại cửa hàng hoàn tất nhận tại chỗ với tình trạng nhân viên đã chọn; nhận tận nơi còn bước Xe đã về cửa hàng.
8. **Hoàn thành:** tự hoàn thành đơn khi xe đã về cửa hàng và khoản còn lại đã thu đủ, không thêm nút tất toán. Xe cần kiểm tra/bảo dưỡng vẫn bị chặn nhận đơn mới; Admin đánh dấu đã xử lý khi thực sự sẵn sàng.

## 4. Tiến độ khách

**Đã xác nhận → Đang phân công → Đang giao → Đã nhận xe → Đang thuê → Đã trả xe → Hoàn thành đơn**.

Đã nhận xe là mốc lịch sử được ghi cùng lúc chuyển Đang thuê, không đòi khách xác nhận hai lần. Mỗi bước có thời điểm nếu đã thực hiện. Chi tiết tự kiểm tra tiến độ mỗi 15 giây khi tab đang mở, không có thao tác nhập hoặc ảnh chưa gửi; không tải lại làm mất nội dung đang soạn. Khách có nút làm mới thủ công.

Không có nhân viên phù hợp: giữ chờ, báo rõ ở trang Admin sau mốc 60 phút, thử lại định kỳ; không cố ép một người vào lịch trùng. Nhân viên đang làm việc thực tế được coi bận cả khi lịch dự kiến đã hết.

## 5. Tổ chức mã và tác vụ nền

- backend/app/demo-flow.php: xác nhận demo, lịch theo đơn, nhân viên trống, phân công, gửi/kiểm tra lại/xác nhận biên bản, về cửa hàng và hoàn thành tự động.
- backend/app/logistics.php + logistics.sql: biên bản, ảnh, danh tính, khóa chứng cứ và ràng buộc dữ liệu VR6 được tái sử dụng. flowVersion=2 chỉ do server gắn khi tạo đơn, không lấy từ client.
- backend/dispatch.php: CLI tự phân công; deploy/micar-dispatch.cron chạy mỗi phút bằng user micar, không dùng root trong ứng dụng. Có flock chống tích tụ và advisory transaction lock chống hai worker phân công cùng lúc.
- GET/POST deliveryFlow có cookie/CSRF/phân quyền. GET cũng thử phân công để tiến độ cập nhật khi demo local; **VPS có cron riêng**, không phụ thuộc có người mở trang.
- frontend/booking-status.html + flow.js: trang trạng thái của khách. frontend/manage.html dùng flow.js cho phần Đơn thuê/Công việc; staff.html chỉ chuyển hướng link cũ về dashboard và giữ mã đơn. Không hiển thị các biểu mẫu điều phối cho khách.
- manage.html + workspace.js: đầu vào dashboard duy nhất, tải flow.js cho đơn thuê hoặc admin.js cho xe/tài khoản; các mục không thuộc trọng tâm bị bỏ khỏi điều hướng. Backend giữ tương thích cho dữ liệu lịch sử.

## 6. Kiểm chứng

Bộ mới: backend/tests/demo_flow.py (7 nhóm API/đồng thời, gồm CLI tự phân công), browser-demo-flow.cjs (3 phiên Admin/Nhân viên/khách, có sửa biên bản và trả tận nơi). Log tại doct/kiem-thu/demo-flow-api.log và demo-flow-browser.log. UI kiểm tra 390/768/1440px. 75 unit test nền vẫn áp dụng.

vr6.py tiếp tục kiểm tra tính toàn vẹn của nền VR6 gốc trên fixture flowVersion=1, không phải tùy chọn cho client tắt demo; integration.py dùng fixture dữ liệu lịch sử. CI chạy cả vr6.py và demo_flow.py trên PostgreSQL 16 riêng trước khi deploy.

Giới hạn: thanh toán/hợp đồng là mô phỏng theo phạm vi được chốt; không xác thực tiền/người ký thực tế. Tự phân công dựa lịch và trạng thái, không dựa GPS/tối ưu tuyến đường. Chứng cứ ảnh có thời gian tải lên, không chứng thực thời điểm chụp. Không tạo dữ liệu mẫu hay xóa dữ liệu vận hành trên VPS.

Các vòng kiểm tra bổ sung: giao diện khách/trang làm việc/biểu mẫu một nút gửi, xem trước ảnh, chặn ảnh quá lớn trước upload, sửa biên bản giữ snapshot cũ, màn hình kết thúc thu gọn biên bản đã xác nhận. Bộ browser-demo-shells và browser-demo-legacy kiểm tra các trang phụ/đường chuyển hướng và kết thúc đơn trước nâng cấp. Dữ liệu cũ không bị xóa.

## Điều chỉnh trang chủ theo phản hồi mới nhất

Khôi phục bố cục trang chủ từ main 87c0426: ảnh hero, khung tìm xe, danh sách xe, địa điểm, các khối giới thiệu và FAQ như bản cũ. Không dùng layout landing mới. Điều hướng vẫn giữ menu khách tinh gọn, không có menu Giao nhận; các luồng trạng thái/trang làm việc không đổi. Tối ưu nhẹ tính ổn định khi tải: nút login/register chỉ sẵn sàng sau khi phiên API đã khởi tạo.

## Đồng bộ dashboard và đơn lịch sử

Không còn trang điều phối độc lập. Nhân viên chỉ thấy Công việc; Admin thấy thêm Xe cho thuê/Tài khoản, API vẫn kiểm tra quyền. Đơn cũ cũng có thanh 7 bước, suy từ trạng thái và mốc lịch sử thực đã lưu; không bù thời gian giả. Danh sách đơn khách và dashboard đều có ảnh xe, ảnh thay thế khi thiếu/hỏng. Kiểm chứng bằng browser-legacy-progress.cjs và chạy lại browser-demo-flow.cjs trên PostgreSQL riêng.

## Phân loại phương tiện

Xe có `vehicleType`: `car` (Ô tô) hoặc `motorbike` (Xe máy), lưu trong dữ liệu JSONB hiện tại. Xe cũ thiếu trường này được đọc là Ô tô; không sửa lịch sử đơn. Dashboard Xe cho thuê có bộ lọc và trường phân loại khi thêm/sửa. Xe máy có kiểu Xe tay ga/Xe số/Xe côn tay, lựa chọn truyền động Tay ga/Số/Côn tay và 2 chỗ; backend kiểm tra theo nhóm. Trang thuê xe lọc theo phân loại (hỗ trợ URL `vehicles.html?vehicleType=motorbike`), thẻ/chi tiết xe và danh sách đơn hiển thị nhóm xe. Luồng đặt thuê, phân công, ảnh, biên bản giao trả dùng chung. Không tự thêm xe mẫu trên VPS.

## Bỏ thuê xe nhóm

Đã bỏ liên kết và biểu mẫu thuê nhiều xe khỏi giao diện khách. Mỗi lần đặt thuê chọn một xe theo luồng hiện hành. Link `rent-multiple.html` cũ chuyển về danh sách xe; giữ dữ liệu các đơn đã tạo trước đó.

## Hoàn thiện các nhánh ngoại lệ giao nhận

- **Hủy đơn:** khách phải nhập lý do. Đơn còn giữ chỗ được hủy ngay; đơn đã xác nhận cần admin duyệt/từ chối kèm lý do. Chỉ thực hiện trước khi bất kỳ lần giao nào đã bắt đầu. Khi chờ duyệt hủy, hệ thống dừng tự phân công, phân công thủ công, bắt đầu giao và ghi nhận thêm tiền. Duyệt hủy hủy các công việc chưa bắt đầu, giải phóng lịch; từ chối giữ nguyên đơn. Khoản hoàn áp dụng chính sách đang có theo thời điểm khách gửi yêu cầu, admin ghi nhận hoàn **mô phỏng**, không chuyển tiền thật; không ghi trùng khoản hoàn.
- **Đề nghị trả xe:** khách sửa/rút đề nghị đang chờ trước khi admin xử lý, giữ lịch sử thay đổi. Nếu đã phân công nhưng nhân viên chưa bắt đầu, khách gửi đề nghị đổi lịch mới; lịch cũ chưa bị thay thế cho đến khi admin duyệt. Trong thời gian chờ, nhân viên chưa được bắt đầu nhận trả. Admin duyệt thay công việc cũ bằng công việc mới từ đúng đề nghị, hoặc từ chối kèm lý do để tiếp tục lịch cũ. Sau khi nhân viên đã bắt đầu nhận xe, không đổi/rút lịch trên web.
- **Nhận trả thất bại:** chỉ lập lại lần thực hiện mới nhất; giữ lịch, địa chỉ, hình thức, địa chỉ cửa hàng và liên hệ của lần đó. Lịch sử/ảnh/biên bản cũ không bị ghi đè.
- **Nhân viên nhận việc:** Admin vào Tài khoản → Xem hồ sơ → Trạng thái nhận việc. Chỉ tạm nghỉ khi không có công việc mở, không phân công hoặc tự phân công cho nhân viên tạm nghỉ. Ghi người đổi, thời điểm và trạng thái vào `employee_activity_events`.
- **Thu khoản còn lại:** Admin có thể ghi nhận thay nhân viên trong chi tiết đơn, không cần tự phân công cho mình. Giữ phân quyền khách/nhân viên, ghi người thực hiện trong thanh toán và lịch sử, không ghi trùng. Khi xe đã về cửa hàng và đã thu đủ, đơn tự hoàn thành.

Kiểm thử bổ sung: `flow_exceptions.py` (9 nhóm API, có thao tác đồng thời hủy/bắt đầu và sửa/duyệt lịch trả), `browser-flow-exceptions.cjs` (3 phiên trình duyệt đi qua các nút/form thực tế ở 390/768/1440px). Chạy trên PostgreSQL riêng, không tạo dữ liệu kiểm thử trên VPS. CI chạy thêm flow_exceptions.py trước triển khai.

Khi duyệt/từ chối lịch trả hoặc hủy đơn, giao diện gửi phiên bản yêu cầu đang hiển thị. Nếu khách đã sửa/rút yêu cầu hoặc một phiên khác đã xử lý, hệ thống từ chối thao tác cũ và yêu cầu tải lại, không tự tạo lịch từ dữ liệu mặc định.

## Hoàn thiện giao diện, ưu đãi và phụ phí (21/12/2026)

- Rời biên bản đang nhập (về danh sách, đổi mục, đăng xuất hoặc tải lại) phải xác nhận. Không thêm tự lưu nháp khi nhập; chỉ gửi khi nhân viên bấm gửi biên bản.
- Bỏ GPLX khỏi form demo. Nội dung giấy tờ phù hợp loại Xe máy/Ô tô; xem `policies.html` trước khi đồng ý đặt xe. Trang chủ giữ bố cục, bỏ bảo hiểm mở rộng/đánh giá/ký gửi, ẩn ưu đãi khi trống, có anchor `#guide` đúng.
- Admin có Quản lý ưu đãi (thêm/sửa/mô tả/tạm dừng); khách áp dụng hoặc bỏ mã trong form đặt. Server tính lại báo giá, nếu giá thay đổi cần khách xác nhận lại.
- Đơn mới có snapshot `feePolicy` từ server: giới hạn 500 km × số ngày tính phí. Vượt dưới 10 km miễn, từ 10 km tính toàn bộ phần vượt × 20.000đ. Trễ không quá 120 phút miễn; vượt 120 phút tính 100.000đ × số giờ trễ tròn (bỏ phút lẻ). Ví dụ 512 km/1 ngày và trễ 3 giờ: 540.000đ; trễ 2 giờ 10 phút: 200.000đ tiền trễ.
- Xe bẩn: 200.000đ vệ sinh. Nhân viên ghi chi phí thiệt hại và nội dung trong biên bản trả, có ảnh đối chiếu; khách được xem và yêu cầu kiểm tra lại. Không tính phí vệ sinh/thiệt hại ngầm.
- Phụ phí tính ở lần gửi biên bản nhận trả đầu tiên; sửa biên bản giữ nguyên mốc nhận trả để không tính thêm thời gian chờ. Mỗi phiên bản có sự kiện đối chiếu phí. Chỉ thu phụ phí sau khách xác nhận biên bản trả, lưu riêng khoản `surcharge`; khoản thuê đã thu giữ nguyên. Đơn chỉ hoàn thành khi xe về cửa hàng, đã thu tiền thuê và phụ phí. Đơn cũ không có feePolicy giữ khoản đã thỏa thuận, không tính hồi tố.
- Ghi chú đặt xe hiển thị cho nhân viên; cảnh báo giao/trả quá giờ. Poll tiến độ và cron cập nhật hết hạn giữ chỗ; khi mất mạng có thông báo/thử lại. Phân trang thu gọn và nút không co nhỏ trên điện thoại.

Kiểm chứng mới: 87 unit test, `rental_polish.py` (mã giảm giá, hết hạn, đối chiếu/điều chỉnh/thu phụ phí, không hồi tố), `browser-rental-polish.cjs` và bộ browser-flow-exceptions mở rộng. Các test UI trước khi tinh gọn được đánh dấu SKIP lịch sử, xem backend/tests/README.md.
