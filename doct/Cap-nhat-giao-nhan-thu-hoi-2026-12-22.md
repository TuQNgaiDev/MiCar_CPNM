# Cập nhật 7 mục giao nhận và thu hồi — 22/12/2026

## Kết quả chức năng

| Mục | Hành vi sau cập nhật |
|---|---|
| Đúng thời điểm | Backend chặn bắt đầu, gửi biên bản và xác nhận giao trước giờ thuê/lịch công việc. Lịch nhận trả có thể trước ngày trả trong hợp đồng nếu khách đề nghị và admin duyệt, nhưng không được bắt đầu trước lịch đã duyệt. Giao diện hiện lý do chờ, không thêm nút bỏ qua kiểm tra. |
| Xe trả trễ | Khi xe đang quá hạn chưa về và chưa có mốc thu hồi tương lai còn hiệu lực, không báo giá/tạo đơn tiếp. Admin có form Dự kiến thu hồi xe quá hạn. Nếu đã có công việc thu hồi được duyệt, lấy mốc muộn hơn giữa kết thúc công việc và ETA do admin cập nhật. Chỉ nhận đặt từ mốc đó; quá mốc mà chưa về thì lại chặn. Đơn kế tiếp đã tồn tại có cảnh báo. |
| Xe thực sự sẵn sàng | Kể cả đã đến lịch và đã có ETA, không cho bắt đầu giao nếu xe chưa về từ đơn trước hoặc đang cần kiểm tra/bảo dưỡng. Thu hồi xong nhưng chưa tất toán tiền không tự giữ xe nếu xe đã được đánh giá sẵn sàng. |
| Tình trạng xe | Nhân viên phải chọn rõ tình trạng khi nhận tại cửa hàng hoặc đưa xe về cửa hàng. Không chọn sẵn READY; backend vẫn xác minh giá trị. Không suy mọi vết xước thành xe hỏng. Xe NEEDS_INSPECTION/NEEDS_MAINTENANCE không nhận đơn đến khi admin xử lý. |
| Địa chỉ trả | Trả tại cửa hàng dùng địa chỉ cửa hàng và chỉ đọc. Chọn nhân viên đến nhận thì cho nhập địa chỉ khách, không tự giữ địa chỉ cửa hàng. Có phần xem trước ngay; chuyển qua lại giữ địa chỉ khách đã nhập. Backend chuẩn hóa địa chỉ cửa hàng cả khi tạo/sửa đề nghị. |
| Phân công | Giữ 7 bước. Khi có người phụ trách, nhãn và bước tương ứng hiện Đã phân công; thời gian phân công lấy từ sự kiện phân công, không dùng nhầm giờ xác nhận đơn. |
| Lịch sử | Khách xác nhận đã trả xe; nhân viên gửi biên bản tiếp nhận. Với trả tại cửa hàng, hệ thống tự ghi nhận xe về theo biên bản, lưu nhân viên tiếp nhận, giờ nhân viên ký và khách kích hoạt bước xác nhận. Không ghi khách là người tiếp nhận xe. Bản ghi cũ được diễn giải theo bằng chứng hiện có, không sửa lịch sử gốc. |
| Thanh đặt xe | Tạo đơn chỉ chuyển sang bước xác nhận giữ chỗ. Bước Hoàn tất chỉ sáng sau xác nhận chuyển khoản thành công. Nút đổi thành Xác nhận đã chuyển khoản, bỏ hậu tố demo. Cơ chế xác nhận vẫn là mô phỏng/tự báo chuyển khoản, chưa có đối soát ngân hàng tự động. |

## Điều kiện và giới hạn

- ETA chỉ là dự kiến xe về cửa hàng, không đổi giờ trả hợp đồng, không thay thế biên bản, không miễn phụ phí và không xác nhận xe đã về.
- Chỉ admin cập nhật ETA cho đơn quá hạn đang thuê chưa về; kiểm tra phiên bản tránh tab cũ ghi đè; có sự kiện audit.
- Không tự sửa thời gian hay tình trạng của đơn vận hành đang tồn tại khi triển khai. Không đổi các khoản tiền đã thỏa thuận.
- Không thay bố cục tổng thể/màu sắc. Form ETA chỉ xuất hiện cho admin ở đơn quá hạn; các thao tác xác nhận giao/nhận hiện có giữ nguyên.

## Kiểm thử

- 87 unit test và 38 nhóm API gồm VR6, demo, phân loại xe, ngoại lệ, ưu đãi/phụ phí và handover_guards.py.
- browser-handover-guards.cjs: 4 nhóm UI thực tế về thanh QR, nhãn phân công/chặn sớm, ETA, địa chỉ, điều kiện xe và lịch sử tiếp nhận.
- Chạy lại browser-demo-flow.cjs và browser-flow-exceptions.cjs để kiểm tra ba vai trò, sửa biên bản, hủy/đổi lịch, nhận tại địa chỉ, đưa xe về cửa hàng và thu/tất toán tiền.
- Test fixtures cũ dùng lịch nhiều năm sau; prepare_task_clock.py chỉ điều chỉnh fixture trên PostgreSQL local riêng để kiểm tra khi đã tới giờ. handover_guards.py kiểm tra từ chối thời điểm sai bằng giờ thật, không gọi helper cho ca bị chặn. Ứng dụng không có endpoint/cờ tua giờ.
- Log API và UI mới: doct/kiem-thu/handover-guards-api.log và handover-guards-browser.log. Kiểm tra VPS chỉ đọc/mở giao diện, không tạo đơn hay đổi lịch/tình trạng/thu tiền cho dữ liệu thật.
