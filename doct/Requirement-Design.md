# MiCar — Requirement & Design

> Luồng demo hiện hành: [Luong-demo-tinh-gon.md](Luong-demo-tinh-gon.md). Phần giao nhận/thanh toán thao tác thủ công bên dưới mô tả bản trước nâng cấp, được giữ để tra cứu lịch sử.


Phiên bản nền 1.0 ngày 20/12/2026; bổ sung VR6 ngày 21/12/2026. Quy trình giao/thu hồi cho đơn mới được đặc tả tại [VR6-Giao-nhan.md](VR6-Giao-nhan.md); các trạng thái giao nhận đơn giản bên dưới chỉ áp dụng dữ liệu lịch sử. Tài liệu mô tả bản cài đặt hiện tại, dùng làm cơ sở kiểm thử và trình bày môn Công nghệ phần mềm.

## 1. Mục tiêu và phạm vi

MiCar là mô-đun thương mại điện tử cho dịch vụ thuê xe tự lái. Khách xem danh mục, nhận báo giá, giữ chỗ và theo dõi quá trình thực hiện dịch vụ. Nhân viên tiếp nhận đơn, giao xe, ghi nhận thanh toán và xác nhận trả xe. Admin quản lý danh mục, tài khoản, nội dung và ngoại lệ hủy/hoàn tiền.

Ba khu vực hoạt động luôn theo thứ tự Hà Nội → Đà Nẵng → TP. Hồ Chí Minh. Website và API chạy cùng tên miền, PHP thuần kết nối PostgreSQL. Phương thức thanh toán do khách chọn được lưu trong đơn, nhân viên đối chiếu giao dịch và ghi nhận thủ công.

Giới hạn của phiên bản này gồm cổng thanh toán tự động, SMTP gửi thư khôi phục mật khẩu, GPS và tính phụ phí từ thiết bị đo tự động. Nhân viên chịu trách nhiệm xác nhận các nghiệp vụ thực tế trước khi ghi nhận trên hệ thống.

## 2. Tác nhân và phân quyền

| Chức năng | Người dùng | Nhân viên | Admin |
|---|---|---|---|
| Xem xe, tìm kiếm, nhận báo giá | Có | Có | Có |
| Đặt thuê và xem đơn của mình | Có | Có với tư cách khách | Có với tư cách khách |
| Cập nhật hồ sơ/giấy tờ của mình | Có | Có | Có |
| Xác nhận đã nhận xe | Chủ đơn | Khi là chủ đơn | Khi là chủ đơn |
| Tiếp nhận đơn chưa phân công | — | Có | Có |
| Xác nhận tiền/giao xe/bàn giao/trả xe | — | Đơn đang phụ trách | Toàn bộ đơn |
| Phân công hoặc thay nhân viên | — | — | Có |
| Tự hủy đơn chờ | Chủ đơn | Khi là chủ đơn | Khi là chủ đơn |
| Gửi yêu cầu hủy đơn đã xác nhận | Chủ đơn | Khi là chủ đơn | Khi là chủ đơn |
| Duyệt/từ chối hủy, ghi nhận hoàn tiền | — | — | Có |
| Xem ảnh giấy tờ | Của mình | Khách ở chuyến đang phụ trách | Có |
| Duyệt/từ chối xác minh hồ sơ | — | — | Có |
| Quản lý xe, ưu đãi, nội dung, vai trò | — | — | Có |
| Xem phiếu hỗ trợ và phản hồi | Của mình | Của mình | Toàn bộ phiếu |
| Đặt lại mật khẩu tài khoản khác | — | — | Xác thực lại mật khẩu Admin |

Tài khoản đăng ký công khai có vai trò customer. Backend đọc quyền từ database và kiểm tra ở từng API. Tên menu hiển thị theo vai trò.

## 3. Yêu cầu chức năng và tiêu chí chấp nhận

| Mã | Yêu cầu | Tiêu chí chấp nhận |
|---|---|---|
| FR-01 | Tài khoản và hồ sơ | Đăng ký kiểm tra trùng email/điện thoại, đăng nhập/đăng xuất, sửa hồ sơ, đổi mật khẩu. Reset/đổi mật khẩu thu hồi các phiên khác theo quy tắc BR-11. |
| FR-02 | Danh mục xe | Admin thêm/sửa toàn bộ thông tin, ảnh và trạng thái nhận đơn. Xe tạm ngừng bị chặn tạo đơn mới. Dữ liệu hiển thị từ PostgreSQL. |
| FR-03 | Tìm xe | Bộ lọc lấy giá trị từ danh mục thực. Kiểm tra lịch trống tại server. Một xe chỉ có tối đa một đơn giữ lịch trong các khoảng thời gian giao nhau. |
| FR-04 | Báo giá và khuyến mãi | Tính giá theo BR-01/02. Mã ưu đãi có thời hạn, mức giảm, giới hạn và điều kiện số ngày. Khách xác nhận lại khi báo giá thay đổi. |
| FR-05 | Tạo đơn và giữ chỗ | Ghi chủ đơn theo session. Giữ lịch đúng 15 phút, lưu chi tiết giá tại lúc đặt. Hết hạn giải phóng lịch. |
| FR-06 | Tiếp nhận và phân công | Một đơn chỉ một nhân viên tiếp nhận. Admin phân công lại, quyền xử lý của người cũ kết thúc theo phân công hiện tại. |
| FR-07 | Giao nhận và hoàn tất | Đơn mới dùng công việc giao/thu hồi, biên bản và xác nhận hai bên theo VR6-Giao-nhan.md. Xe về kho tách biệt tất toán; đơn lịch sử giữ quy trình cũ. |
| FR-08 | Hủy và hoàn tiền | Khách hủy đơn chờ hoặc gửi yêu cầu hủy đơn xác nhận. Admin quyết định. Hoàn tiền tính theo thời điểm yêu cầu và toàn bộ khoản đã thu thuộc phạm vi BR-05. |
| FR-09 | Xác minh giấy tờ | Hồ sơ có số CCCD/GPLX và hai ảnh tương ứng trước khi Admin duyệt. Thay giấy tờ đưa hồ sơ về chờ xác minh. |
| FR-10 | Đánh giá | Mỗi đơn hoàn thành được đánh giá một lần. Điểm và số chuyến tính từ dữ liệu thực. Admin có thể ẩn/hiện đánh giá. |
| FR-11 | Hỗ trợ và nội dung | Khách gửi phiếu, xem phản hồi của mình. Admin lưu phản hồi riêng với ghi chú nội bộ, quản lý liên hệ và FAQ. |
| FR-12 | Lịch sử và truy vết | Ghi người thực hiện, thời điểm và lý do của yêu cầu hủy/từ chối. Theo dõi đơn chỉ trả dữ liệu cho chủ đơn, Admin hoặc nhân viên phụ trách. |

## 4. Quy tắc nghiệp vụ

- **BR-01 — Ngày thuê và tiền.** Giờ trả phải sau giờ nhận. Tính theo chênh lệch ngày lịch, tối thiểu một ngày. Tiền VND lưu bằng số nguyên. Tổng = giá ngày × số ngày + phí giao + bảo hiểm − giảm giá. Bảo hiểm mở rộng 65.000đ/ngày. Khoản giữ chỗ là 30% tổng, làm tròn đến đồng.
- **BR-02 — Ưu đãi.** Mã có hiệu lực hết ngày được ghi ở hạn dùng, xét giờ Việt Nam. Mức giảm không vượt tiền thuê, mức tối đa bằng 0 có nghĩa không giới hạn thêm. Mã đang bật phải có một loại giảm hợp lệ, gồm phần trăm hoặc số tiền cố định.
- **BR-03 — Chấp nhận giá.** Server tính lại giá trong transaction giữ xe. Nếu giá/chi tiết tiền đã thay đổi hoặc thiếu số tiền khách chấp nhận, trả QUOTE_CHANGED và báo giá mới, chưa tạo đơn. Giao diện cập nhật tóm tắt và cần lần xác nhận tiếp theo của khách.
- **BR-04 — Giữ lịch.** Hạn giữ là thời điểm tạo + 15 phút. Đúng thời điểm hết hạn thì không còn được xác nhận. Khoảng thuê được xét theo dạng [nhận, trả), cho phép hai lịch nối tiếp đúng giờ. Trạng thái pending còn hạn, confirmed và ongoing chiếm lịch.
- **BR-05 — Hoàn tiền trước bàn giao.** Chính sách giữ chỗ áp dụng trên khoản 30% đã nhận. Từ 7 ngày trở lên hoàn 100% khoản giữ chỗ, từ 48 giờ đến dưới 7 ngày hoàn 70%, dưới 48 giờ giữ khoản giữ chỗ. Khoản 70% thanh toán còn lại nếu đã thu trước bàn giao được hoàn toàn bộ khi duyệt hủy. Tổng hoàn lấy từ sổ khoản đã thu, không vượt khoản thực nhận.
- **BR-06 — Thời điểm hủy.** Với yêu cầu do khách gửi, xét mốc gửi yêu cầu để tránh thay đổi quyền lợi do thời gian chờ Admin xử lý. Admin chủ động hủy khi chưa có yêu cầu thì xét thời điểm Admin thao tác. Yêu cầu mới xóa phản hồi hiện hành của lần trước, lý do cũ vẫn nằm trong lịch sử sự kiện.
- **BR-07 — Bàn giao.** Đơn giao tận nơi phải có trạng thái delivered trước start. Đơn tự nhận tại xe được bàn giao từ confirmed. Người dùng xác nhận nhận xe sau khi đơn đã ongoing.
- **BR-08 — Hoàn tất.** Cần ongoing, khách đã xác nhận nhận xe, phần còn lại đã được ghi nhận, và delivered nếu giao tận nơi. Nhân viên xác nhận trả xe và hoàn tất, hệ thống lưu returnedAt/returnedBy và sự kiện tương ứng.
- **BR-09 — Xác minh.** Số giấy tờ và cả hai ảnh là điều kiện dữ liệu tối thiểu. Admin chịu trách nhiệm đối chiếu ảnh với thông tin. Upload/sửa giấy tờ hủy trạng thái đã xác minh trước đó.
- **BR-10 — Thanh toán một lần.** Mỗi đơn chỉ có một bản ghi cho từng loại deposit, balance và refund. Thao tác lặp lại bị chặn. Hoàn tiền được ghi nhận sau khi thực hiện giao dịch thực tế.
- **BR-11 — Session.** Phiên có phiên bản xác thực. Đổi mật khẩu giữ phiên đang thực hiện và làm hết hiệu lực các phiên khác. Admin reset mật khẩu tài khoản khác cần xác thực lại và làm hết hiệu lực phiên của tài khoản được reset.

Các quy tắc BR-03, BR-05 đến BR-09 được cụ thể hóa trong đợt sửa sau rà soát nghiệp vụ. Đây là cơ sở cho các regression test.

## 5. Use Case chính

| Use Case | Tác nhân, tiền điều kiện | Luồng chính | Ngoại lệ và hậu điều kiện |
|---|---|---|---|
| UC-01 Đặt xe | Khách đã đăng nhập, xe đang mở nhận đơn | Chọn lịch → xem giá → nhập thông tin → xác nhận → server khóa xe, kiểm tra giá và lịch → tạo pending | Giá đổi trả QUOTE_CHANGED, trùng lịch trả 409. Thành công lưu giá và hạn giữ 15 phút. |
| UC-02 Tiếp nhận/xác nhận | Nhân viên hoặc Admin, đơn pending còn hạn | Tiếp nhận/phân công → đối chiếu khoản giữ chỗ → xác nhận | Người không phụ trách bị chặn. Hết hạn không xác nhận được. Thành công có khoản deposit và confirmed. |
| UC-03 Giao/bàn giao | Nhân viên phụ trách, đơn confirmed | Cập nhật giao xe nếu cần → bàn giao → khách xác nhận đã nhận | Chưa delivered thì chặn bàn giao tận nơi. Khách khác không xác nhận được. Thành công ongoing và receivedAt. |
| UC-04 Trả xe/hoàn tất | Nhân viên phụ trách, ongoing | Đối chiếu khoản còn lại → ghi nhận đã thu → xác nhận trả xe và hoàn tất | Thiếu xác nhận nhận xe hoặc thanh toán thì chặn. Thành công completed, returnedAt/returnedBy. |
| UC-05 Hủy/hoàn | Chủ đơn và Admin | Gửi lý do → Admin duyệt/từ chối → tính khoản hoàn → thực hiện hoàn và ghi nhận | Pending được tự hủy. Yêu cầu mới không mang phản hồi cũ. Thành công cancelled và thông tin hoàn tiền rõ từng khoản. |
| UC-06 Xác minh | Admin, khách đã gửi thông tin/ảnh | Xem giấy tờ → kiểm tra → duyệt hoặc từ chối kèm ghi chú | Hồ sơ thiếu số hoặc ảnh thì chặn duyệt. Thành công cập nhật verificationStatus. |

## 6. Thiết kế kiến trúc

```mermaid
flowchart LR
    UI[HTML/CSS và JavaScript] --> API[frontend/api/index.php]
    API --> Router[backend/router.php]
    Router --> App[backend/app - nghiệp vụ và phân quyền]
    App --> Rules[rules.php - hàm quy tắc thuần]
    App --> PDO[PDO - transaction và truy vấn có tham số]
    PDO --> DB[(PostgreSQL)]
    App --> Files[Ảnh xe công khai / giấy tờ riêng tư]
```

JavaScript của trang khách nằm cùng HTML tương ứng. components.js dùng chung giao diện, store.js gọi API và giữ cache phiên trong bộ nhớ, admin.js phục vụ quản trị/nhân viên. Các hàm quy tắc trong rules.php độc lập với HTTP và database để có thể unit test trực tiếp.

## 7. Trạng thái đơn và giao xe

```mermaid
stateDiagram-v2
    [*] --> pending: Tạo đơn theo báo giá đã chấp nhận
    pending --> confirmed: Đã nhận tiền giữ chỗ, còn hạn
    pending --> expired: Hết 15 phút
    pending --> cancelled: Khách/Admin hủy
    confirmed --> ongoing: Nhân viên bàn giao
    confirmed --> cancelled: Admin duyệt hủy
    ongoing --> completed: Đủ xác nhận nhận xe, thanh toán và trả xe
    expired --> [*]
    cancelled --> [*]
    completed --> [*]
```

Yêu cầu hủy được lưu riêng trong cancel_requested để giữ nguyên lịch xe cho đến khi được duyệt. Giao xe có ba trạng thái waiting → delivering → delivered. Thanh toán có các dòng deposit, balance và refund; trạng thái tổng của đơn không thay thế các dòng tiền chi tiết.

## 8. Trình tự tạo đơn

```mermaid
sequenceDiagram
    actor Khach as Khách
    participant FE as Frontend
    participant BE as PHP API
    participant DB as PostgreSQL
    Khach->>FE: Xác nhận báo giá
    FE->>BE: createBooking + chi tiết tiền đã chấp nhận
    BE->>DB: BEGIN, khóa dòng xe FOR UPDATE
    BE->>BE: Tính lại giá và so sánh
    alt Giá thay đổi
        BE->>DB: ROLLBACK
        BE-->>FE: 409 QUOTE_CHANGED + báo giá mới
        FE-->>Khach: Hiển thị lại tổng tiền, yêu cầu xác nhận
    else Giá phù hợp
        BE->>DB: Kiểm tra khoảng thuê giao nhau
        alt Xe bận
            BE->>DB: ROLLBACK
            BE-->>FE: 409 - xe đã được giữ
        else Xe còn lịch
            BE->>DB: INSERT bookings và booking_events, COMMIT
            BE-->>FE: 201 + mã đơn, giá và expiresAt
        end
    end
```

## 9. Thiết kế dữ liệu

```mermaid
erDiagram
    users ||--o{ bookings : "đặt thuê"
    users o|--o{ bookings : "được phân công"
    vehicles ||--o{ bookings : "được thuê"
    bookings ||--o{ payments : "ghi nhận tiền"
    users ||--o{ payments : "xác nhận"
    bookings ||--o{ booking_events : "lịch sử"
    users o|--o{ booking_events : "thực hiện"
    bookings ||--o| reviews : "đánh giá một lần"
    users ||--o{ reviews : "viết"
    vehicles ||--o{ reviews : "được đánh giá"
    users o|--o{ contact_messages : "gửi hỗ trợ"
    users { bigint id PK }
    vehicles { text id PK }
    bookings { text id PK
      bigint user_id FK
      text car_id FK
      bigint assigned_to FK
      timestamptz pickup_at
      timestamptz return_at
      text status
      jsonb data }
    payments { bigint id PK
      text booking_id FK
      bigint actor_id FK
      text kind
      bigint amount }
    booking_events { bigint id PK
      text booking_id FK
      bigint actor_id FK
      text action
      timestamptz created_at
      jsonb data }
    reviews { bigint id PK
      text booking_id FK
      bigint user_id FK
      text car_id FK
      int rating }
    contact_messages { bigint id PK
      bigint user_id FK
      jsonb data }
    promotions { text code PK
      jsonb data }
    site_content { text key PK
      jsonb data }
```

Có 9 bảng. Profile của khách nằm trong users.profile. Giá chốt, thông tin người nhận, xác nhận nhận/trả và phân rã khoản hoàn nằm trong bookings.data. FK bảo vệ liên kết chính; bảng payments có UNIQUE(booking_id, kind), reviews có booking_id duy nhất. JSONB được dùng cho nhóm trường linh hoạt trong phạm vi mô-đun; các quy tắc liên trường được kiểm tra ở lớp nghiệp vụ.

## 10. Truy vết yêu cầu và kiểm thử

| Yêu cầu | Mã xử lý chính | Bằng chứng |
|---|---|---|
| FR-01 | auth.php, admin.php, bootstrap.php | integration.py, content_vehicle.py - reset/session |
| FR-02/03 | vehicles.php, bookings.php | content_vehicle.py, concurrency.py |
| FR-04 | rules.php, vehicles.php, booking.html | UT-PRICE, UT-PROMO, UT-QUOTE; REG-02; kiểm tra trình duyệt đổi giá |
| FR-05 | bookings.php, bootstrap.php | UT-HOLD; integration.py - expiry; concurrency.py |
| FR-06 | bookings.php | integration.py - assignment/reassignment |
| FR-07 | rules.php, bookings.php | UT-STATE; REG-03; browser-flow.cjs |
| FR-08 | rules.php, bookings.php | UT-REFUND; REG-01/05/06 |
| FR-09 | rules.php, admin.php, documents.php | UT-VERIFY; REG-04 |
| FR-10/11 | support.php, content.php, admin.php | content_vehicle.py, integration.py |
| FR-12 | bookings.php, booking_events | REG-05/06, kiểm tra lịch sử theo quyền |

## 11. Yêu cầu chất lượng và giới hạn kiểm chứng

- Quyền truy cập được kiểm tra ở API cho từng vai trò và chủ sở hữu, có test từ chối truy cập.
- Transaction bảo vệ tạo đơn và cập nhật trạng thái. Bài kiểm tra sáu request đồng thời phải tạo đúng một đơn cho cùng xe/cùng lịch.
- Unit test chạy bằng một lệnh PHP, dùng thời gian đầu vào cố định và không kết nối database.
- Setup tạo được schema và cấu hình ban đầu, giữ dữ liệu đã có khi chạy lại, không nạp danh mục mẫu vào database chính.
- Giấy tờ riêng tư nằm ngoài web root, ảnh xe công khai có kiểm tra loại và dung lượng.
- Kiểm tra desktop/tablet/mobile thực hiện ở local. Chưa đo năng lực phục vụ production; các kết quả tải đồng thời chỉ áp dụng cho cấu hình đã chạy thử.
