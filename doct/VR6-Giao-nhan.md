# VR6 — Giao và thu hồi xe MiCar

> Luồng demo hiện hành: [Luong-demo-tinh-gon.md](Luong-demo-tinh-gon.md). Phần giao nhận/thanh toán thao tác thủ công bên dưới mô tả bản trước nâng cấp, được giữ để tra cứu lịch sử.


Bản triển khai ngày 21/12/2026, đối chiếu US01–US14 của báo cáo giữa kỳ nhóm 04. Báo cáo PDF gốc được giữ nguyên; tài liệu này mô tả sản phẩm thực tế và các khác biệt phạm vi.

## 1. Phạm vi và quyết định triển khai

- Giữ danh mục **ô tô** của MiCar. Báo cáo gốc ghi xe máy; nhóm cần dùng thống nhất phạm vi ô tô trong các tài liệu tiếp theo nếu tiếp tục bản này.
- Module giao nhận **không tính phí mới**. Phí giao nếu có vẫn thuộc báo giá của module thuê xe, không phải khoản phát sinh từ công việc giao/thu hồi.
- Hợp đồng chỉ lưu **mã tham chiếu, trạng thái ký, khách ký và thời điểm ghi nhận**. Admin ghi nhận kết quả từ hợp đồng đã xử lý bên ngoài; không có ký điện tử hay tự ký thay khách.
- Một đơn nhóm có 1–5 xe. Mỗi xe giữ một chi tiết thuê, một khoản giữ chỗ/QR riêng; thanh toán hiện tại tiếp tục đối soát thủ công. Lịch công việc giao/thu hồi độc lập với khoảng thuê, có thể khác nhau giữa các xe.
- **Thu hồi vật lý và tất toán là hai nghiệp vụ riêng.** Xe đã về kho không có nghĩa đã thu đủ tiền. returnedAt giữ thời điểm về kho; settledAt giữ thời điểm tất toán sau đó.
- Đơn tạo từ bản này dùng VR6. Đơn có trước nâng cấp giữ quy trình lịch sử, ảnh và dữ liệu cũ; không tự tạo biên bản hoặc xác nhận hồi tố. Các nút API cũ không được dùng để bỏ qua VR6 cho đơn mới.

## 2. Hướng dẫn thao tác

**Admin / điều phối:** vào `Giao nhận xe` từ sidebar nhân sự hoặc header → chọn đơn → ghi nhận tham chiếu hợp đồng → đánh dấu xe sẵn sàng → lập lịch và phân công. Khoảng lịch gồm cả thời gian di chuyển. Chỉ đổi lịch/nhân viên trước khi công việc bắt đầu. Nhân sự đang có công việc mở không được tạm ngừng hoặc đổi sang vai trò khách.

**Nhân viên được phân công:** bắt đầu công việc → lập biên bản số km, nhiên liệu, tình trạng, phụ kiện, hư hỏng → tải ít nhất một ảnh → xác nhận đúng biên bản. Chỉ nhân viên thực tế được phân công lập biên bản/xác nhận; Admin muốn trực tiếp thực hiện phải được phân công. Nhân viên phải khác khách thuê.

**Khách:** vào `Đơn của tôi → Giao nhận xe`, kiểm tra biên bản và ảnh, xác nhận bằng chính tài khoản khách của đơn. Sau xác nhận đầu tiên, biên bản và ảnh bị khóa. Đủ hai xác nhận rồi nhân viên mới hoàn tất giao hoặc ghi nhận đã nhận xe trả.

**Trả xe:** khách đề nghị trả sớm, trả từng xe hoặc chọn nhiều/toàn bộ xe đã giao trong cùng đơn → Admin duyệt bằng lập lịch/phân công, hoặc từ chối kèm lý do → nhân viên đến nhận và lập biên bản mới, đối chiếu với lúc giao → hai bên xác nhận → nhân viên bấm `Đã nhận xe từ khách` → khi xe thực sự về kho mới chọn tình trạng và hoàn tất thu hồi.

Tình trạng tại kho: READY, NEEDS_INSPECTION, NEEDS_MAINTENANCE. Xe cần kiểm tra/bảo dưỡng bị chặn báo giá mới và xuất giao; Admin xác nhận xử lý xong tại danh sách xe cần xử lý ở màn hình giao nhận.

**Thất bại/hủy:** phải có lý do; công việc cũ giữ nguyên. Điều phối tạo lần thực hiện mới; không tạo lại chiều đã thành công. Không hủy sau khi khách đã xác nhận hoặc đã nhận xe trả. Hủy công việc không tự hủy đơn thuê. Nếu cần hủy đơn, dùng nghiệp vụ đặt thuê và chỉ khi không có công việc đã bắt đầu/giao nhận thành công.

**Tất toán:** sau thu hồi đủ biên bản và xe về kho, nhân sự phụ trách thanh toán/Admin ghi nhận khoản còn lại rồi tất toán đơn tại Quản lý đơn. Không sửa thời điểm xe đã về kho bằng thời điểm tất toán.

## 3. Trạng thái

```mermaid
stateDiagram-v2
    [*] --> PLANNED
    PLANNED --> ASSIGNED: Phân công
    ASSIGNED --> PLANNED: Gỡ phân công trước bắt đầu
    ASSIGNED --> IN_PROGRESS: Kiểm tra điều kiện và bắt đầu
    IN_PROGRESS --> COMPLETED: Giao xe / biên bản và hai xác nhận
    IN_PROGRESS --> RECEIVED: Thu hồi / đã nhận từ khách
    RECEIVED --> COMPLETED: Xe về kho và tình trạng kho
    PLANNED --> CANCELLED: Có lý do
    ASSIGNED --> CANCELLED: Có lý do
    IN_PROGRESS --> FAILED: Chưa bàn giao / có lý do
    IN_PROGRESS --> CANCELLED: Chưa bàn giao / có lý do
```

DELIVERY không dùng RECEIVED. PICKUP bắt buộc qua RECEIVED. FAILED/CANCELLED kết thúc một lần; thử lại bằng công việc khác có attempt_no tăng. COMPLETED/FAILED/CANCELLED không sửa/xóa trực tiếp.

## 4. Thiết kế dữ liệu

Tái sử dụng users, vehicles và bookings; không nhân đôi danh mục khách/nhân viên/xe thành các bảng ref khác. Bổ sung:

| Bảng | Trách nhiệm |
|---|---|
| rental_orders | Nhóm các chi tiết thuê cùng chủ đơn; request_key/hash chống gửi lặp |
| logistics_contracts | Tham chiếu hợp đồng đúng đơn, trạng thái và khách ký |
| logistics_tasks | Công việc theo chi tiết xe, chiều giao/thu hồi, lần thực hiện, lịch và nhân viên |
| logistics_inspections | Một biên bản mỗi công việc: km, nhiên liệu, tình trạng, phụ kiện, hư hỏng |
| logistics_photos | Khóa ảnh riêng gắn biên bản; MIME, chú thích, người và lúc tải |
| logistics_confirmations | Tối đa một xác nhận mỗi vai trò CUSTOMER/EMPLOYEE trong công việc |
| logistics_history | Nhật ký trạng thái bất biến, người thay đổi, lý do; thêm ghi nhận đổi lịch/phân công |
| logistics_return_requests | Đề nghị trả sớm/từng phần/toàn bộ, phê duyệt hoặc từ chối và công việc tương ứng |

```mermaid
erDiagram
    users ||--o{ rental_orders : owns
    rental_orders ||--|{ bookings : contains
    vehicles ||--o{ bookings : rented
    rental_orders ||--o| logistics_contracts : references
    bookings ||--o{ logistics_tasks : schedules
    users ||--o{ logistics_tasks : assigned
    logistics_tasks ||--o| logistics_inspections : inspection
    logistics_inspections ||--o{ logistics_photos : evidence
    logistics_tasks ||--o{ logistics_confirmations : confirms
    logistics_tasks ||--o{ logistics_history : audits
    bookings ||--o{ logistics_return_requests : requests
```

Schema: backend/database/logistics.sql, được setup.php áp dụng trong transaction cùng schema nền. CHECK, FK, unique index có điều kiện và trigger bảo vệ quy tắc; partial unique chặn nhiều công việc đang mở/đã thành công cùng chiều/xe. Advisory transaction lock 7246001 tuần tự hóa các mutation giao nhận để kiểm tra lịch và số lần thực hiện an toàn khi có request đồng thời. Cách này phù hợp nhóm demo nhỏ; chưa tối ưu cho lưu lượng production lớn.

Ảnh nằm ngoài web root trong `backend/storage/logistics-photos`; chỉ API có xác thực đọc tệp. Tối đa 10 ảnh/biên bản, 5 MB/ảnh, JPG/PNG/WebP. Thời điểm ảnh là lúc tải lên, không xác minh thời điểm chụp. Không lấy ảnh lịch sử gắn sang biên bản mới tự động.

## 5. API và tích hợp

| API | Công dụng |
|---|---|
| POST createBooking | Đặt một xe; tự tạo đơn nhóm và đánh dấu dùng VR6 |
| POST createRentalOrder | items từ 1–5 xe, requestKey; tạo tất cả trong một transaction, chặn trùng xe/xung đột; retry cùng key và payload trả cùng kết quả |
| GET logistics | Trả đơn nhóm, tiến độ từng xe, công việc, biên bản, xác nhận, yêu cầu trả và lịch sử theo quyền |
| POST logistics | operation: contract, ready, plan, reschedule, inspection, confirm, transition, requestReturn/requestReturns, rejectReturn, employeeActive, vehicleReady |
| POST logisticsPhoto | Multipart taskId/photo/caption, cookie và CSRF; chỉ nhân viên được phân công |
| GET logisticsPhoto | taskId/photoId; chủ đơn, nhân viên hiện được phân công hoặc Admin |

GET logistics là hợp đồng đọc kết quả cho các module nội bộ, không tạo bản ghi khi đọc lại. Mỗi kết quả có mã đơn nhóm, mã chi tiết thuê, mã công việc/lần thực hiện, trạng thái và thời điểm. Chưa kết nối một hệ thống bên ngoài bằng webhook/queue; nếu tích hợp thật cần thống nhất mã tham chiếu, cơ chế xác thực dịch vụ và retry phía bên nhận.

Tiến độ tính bằng view logistics_progress: tổng xe, đã giao, đã nhận nhưng chưa về kho, đã về kho và quá hạn. Quá hạn chỉ tính xe đã giao, quá ngày thuê, chưa được nhận từ khách; đã RECEIVED thì không còn coi khách giữ xe quá hạn.

## 6. Đối chiếu User Story

| US | Bản triển khai và vị trí kiểm chứng |
|---|---|
| US01 | Đơn nhóm 1–5 xe, chi tiết riêng, requestKey chống lặp; API VR6-01/09 |
| US02 | Khoảng lịch/địa điểm/liên hệ từng công việc; UI điều phối và VR6-02 |
| US03 | Nhân viên hoạt động, chống trùng, đổi trước bắt đầu; VR6-02/08/10/12 |
| US04 | confirmed, đã đối soát giữ chỗ, dispatch_ready, hợp đồng SIGNED đúng khách; VR6-02 |
| US05 | Biên bản có km, nhiên liệu, tình trạng, phụ kiện, hư hỏng và ảnh; VR6-03/12 |
| US06 | Hai danh tính xác nhận, khóa sau xác nhận đầu tiên; VR6-03 và browser-vr6 |
| US07 | Thất bại có lý do, retry công việc mới, không giao lại đã thành công; VR6-04 |
| US08 | Yêu cầu trả sớm/từng xe/chọn nhiều xe trong đơn, không tính phí giao nhận mới; VR6-05/11 |
| US09 | Biên bản trả mới, ảnh và hai xác nhận, so km; VR6-05 và browser-vr6 |
| US10 | RECEIVED rồi mới về kho/COMPLETED, tình trạng kho và bảo dưỡng; VR6-05/07/13 |
| US11 | Đổi lịch trước bắt đầu, hủy có lý do, không hủy thu hồi đã nhận; VR6-02/05/12 |
| US12 | View tiến độ theo xe, trả một xe trong đơn hai xe vẫn là một phần; VR6-05 và browser-vr6 |
| US13 | Nhật ký lần thực hiện, trạng thái, lý do và lọc quá hạn; VR6-04/12/13 |
| US14 | API đọc có phân quyền và ID/thời điểm, retry tạo đơn không nhân đôi; VR6-01/06. Chưa nối dịch vụ bên ngoài |

## 7. Kiểm thử và cách trình bày

- Unit: `php backend/tests/unit.php` — 75 ca, gồm 23 ca mới cho biên bản, lịch và tổng hợp tiến độ.
- API/DB/đồng thời: `python3 backend/tests/vr6.py` trên server/database test riêng; 13 nhóm kịch bản gồm kiểm tra SQL trực tiếp và hai phiên điều phối đồng thời.
- E2E: `backend/tests/browser-vr6.cjs` qua 3 phiên độc lập; đặt 2 xe, điều phối, giao đủ, trả sớm 1 xe, đối chiếu và về kho. Kiểm tra 390/768/1440px.
- Bộ integration/business_regressions/payment_report/condition_photos kiểm tra tương thích dữ liệu lịch sử. integration.py chỉ trong DB test dùng fixture mô phỏng dòng trước migration bằng quyền quản trị DB; ứng dụng public không có tùy chọn tắt VR6.
- Log: doct/kiem-thu/unit-test.log, vr6-api.log, vr6-browser.log và các log hồi quy. Test không dùng dữ liệu VPS đang vận hành.

Kịch bản báo cáo nên tập trung: đơn hai xe → lịch giao khác nhau → thử phân công trùng bị chặn → thiếu biên bản/ảnh/xác nhận bị chặn → giao thành công → trả sớm một xe → nhìn rõ RECEIVED khác về kho → xe cần kiểm tra chưa được thuê lại → tất toán riêng. Có thể trình bày thêm giao thất bại và lần thử mới từ log kiểm thử.
