# MiCar — Requirement & Design

Cập nhật: **22/12/2026**. Tài liệu mô tả yêu cầu, thiết kế và liên kết kiểm thử
của bản mã nguồn bàn giao. Kết quả nghiệm thu ở mục 9 áp dụng các ca đã thực
chạy; giới hạn triển khai được ghi trong Release Notes.

## 1. Bài toán và phạm vi

MiCar là mô-đun thương mại điện tử cho dịch vụ cho thuê ô tô/xe máy. Trọng tâm
của nhóm là **giao xe, xác nhận bàn giao, thu hồi, đối chiếu và kết thúc đơn**.
Đặt xe, tài khoản, ưu đãi và quản lý xe là các chức năng hỗ trợ luồng này.

Phạm vi hiện hành không bao gồm thuê nhóm trên giao diện, đối soát tiền tự động
qua ngân hàng, GPS, hóa đơn điện tử hoặc gửi email khôi phục mật khẩu. Địa điểm
theo thứ tự Hà Nội → Đà Nẵng → TP. Hồ Chí Minh.

## 2. Tác nhân và quyền

| Chức năng                                      | Khách thuê   | Nhân viên                                    | Admin                           |
| ---------------------------------------------- | ------------ | -------------------------------------------- | ------------------------------- |
| Xem xe, lịch trống, báo giá                    | Có           | Có                                           | Có                              |
| Đặt xe, xem đơn/biên bản                       | Đơn của mình | Khi là chủ đơn hoặc được cấp quyền công việc | Có quyền quản lý                |
| Phân công nhân viên, duyệt lịch thu hồi        | Không        | Không                                        | Có                              |
| Bắt đầu công việc, nhập và gửi biên bản        | Không        | Công việc được phân công                     | Chỉ khi là người được phân công |
| Xác nhận nhận/trả xe hoặc yêu cầu kiểm tra lại | Chủ đơn      | Không thay khách xác nhận                    | Không thay khách xác nhận       |
| Thu tiền, ghi nhận tình trạng xe về cửa hàng   | Không        | Theo công việc được giao                     | Theo quyền quản trị             |
| Quản lý xe, tài khoản, ưu đãi, xử lý hủy       | Không        | Không                                        | Có                              |

Backend kiểm tra session, quyền và quan hệ với đơn ở từng API; ẩn nút trên giao
diện không thay thế phân quyền. Khách ở khu vực Đơn của tôi; nhân sự ở dashboard
`manage.html`.

## 3. Yêu cầu chức năng và tiêu chí chấp nhận

| Mã    | Yêu cầu                          | Tiêu chí chấp nhận                                                                                                                                                                               |
| ----- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| FR-01 | Tài khoản và phân quyền          | Từ chối tên rỗng/ngày sinh tương lai/SĐT sai; chuẩn hóa SĐT Việt Nam; Admin/nhân viên vào dashboard; người không có quyền không đọc đơn/ảnh riêng.                                               |
| FR-02 | Danh mục và lịch trống           | Phân biệt ô tô/xe máy; admin thêm/sửa xe; kiểm tra lịch ở danh sách, chi tiết và lần tạo đơn cuối; xe tạm ngừng hoặc cần bảo dưỡng không nhận lịch trái điều kiện.                               |
| FR-03 | Báo giá và voucher               | Server tính giá, kiểm tra mã/điều kiện; khi giá thay đổi phải yêu cầu xác nhận lại; lưu điều khoản đã chấp nhận vào đơn.                                                                         |
| FR-04 | Giữ chỗ và xác nhận chuyển khoản | Giữ lịch 15 phút; hết hạn chặn xác nhận; bấm xác nhận QR ghi nhận một lần và xác nhận đơn theo cơ chế demo. Khoản giữ chỗ là 30% tổng tiền đơn.                                                  |
| FR-05 | Phân công                        | Lấy thời gian/địa điểm từ đơn; admin chỉ chọn nhân viên phù hợp; tự phân công sau 60 phút khi có người trống; không giao trùng lịch hoặc phân công lặp.                                          |
| FR-06 | Biên bản giao xe                 | Chặn giao sớm hơn 2 tiếng hoặc xe chưa sẵn sàng; có km, nhiên liệu, tình trạng, phụ kiện, hư hỏng và ảnh; nhân viên gửi, khách xác nhận hoặc yêu cầu kiểm tra lại; giữ chứng cứ phiên bản cũ.           |
| FR-07 | Thu hồi và trả sớm               | Khách chọn hình thức, lịch và địa chỉ; tại cửa hàng lấy địa chỉ cửa hàng, tận nơi yêu cầu địa chỉ khách; xử lý đề nghị/đổi lịch, giữ đúng thông tin đã duyệt.                                    |
| FR-08 | Xe quá hạn và trạng thái sau trả | Quá hạn chưa có lịch thu hồi dự kiến thì chặn đặt tiếp; có lịch do admin ghi nhận mới xét lịch tương lai; luôn chặn giao đơn kế tiếp cho đến khi xe thực sự sẵn sàng; cảnh báo đơn bị ảnh hưởng. |
| FR-09 | Phụ phí, thu tiền và hoàn thành  | Đối chiếu giao/trả, tính phụ phí theo phiên bản đơn; khách xác nhận; nhân viên ghi nhận tiền đã thu; hoàn thành khi đủ điều kiện vật lý và tài chính, không thu lặp.                             |
| FR-10 | Tiến độ và truy vết              | Hiển thị tiến độ, trạng thái phân công, lịch sử người/thời điểm; phân biệt khách đã trả, nhân viên tiếp nhận và xe về cửa hàng; tổng kết đơn có số tiền và biên bản.                             |
| FR-11 | Hủy, ngoại lệ và quản trị        | Hủy đơn chờ hoặc gửi yêu cầu theo trạng thái; admin xử lý có lý do; bảo toàn lịch sử thất bại/thử lại, hoàn tiền và thay đổi quyền.                                                              |

## 4. Quy tắc nghiệp vụ

| Mã    | Quy tắc                                                                                                                                                                                                                                                                    |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BR-01 | Thời điểm trả sau nhận. Một ngày là 24 giờ, tối thiểu một ngày; tách ngày trước; phần giờ thuê thêm = giá ngày × số giờ tròn ÷ 24, làm tròn đến đồng một lần, bỏ phút lẻ. Ví dụ xe 150.000đ/ngày thuê 60 giờ có tiền thuê 375.000đ. Mức 100.000đ/giờ chỉ dùng cho trả trễ. |
| BR-02 | Giữ lịch 15 phút kể từ lúc tạo; tại đúng hạn đã hết hiệu lực. Hai khoảng lịch nối tiếp đúng biên không tự coi là trùng. Backend kiểm tra lại trong thao tác tạo/xử lý.                                                                                                     |
| BR-03 | Khoản giữ chỗ/cọc là 30% tổng tiền đơn, làm tròn đến đồng. Thao tác xác nhận VietQR là mô phỏng việc đã thu, không phải thông báo từ ngân hàng.                                                                                                                            |
| BR-04 | Admin phân công từ lịch đơn; sau 60 phút hệ thống tìm nhân viên trống. Không có nhân viên phù hợp thì tiếp tục chờ, không gán người bận.                                                                                                                                   |
| BR-05 | Giao và xác nhận nhận xe được thực hiện sớm tối đa 2 tiếng; tại cửa hàng, nhân viên được phân công có thể tiếp nhận xe sớm sau khi đã giao xe thành công và đơn đang thuê. Thu hồi tận nơi vẫn theo lịch đã duyệt. Khách có thể đề nghị đổi lịch trả. Không giao/nhận tận nơi từ 22:00 đến trước 05:00 theo giờ Việt Nam; tại cửa hàng không bị giới hạn bởi quy tắc tận nơi này.                                                                |
| BR-06 | Gửi biên bản ghi nhận trách nhiệm nhân viên; khách xác nhận riêng. Khách yêu cầu kiểm tra lại thì xử lý phiên bản tiếp theo, không xóa chứng cứ đã xác nhận.                                                                                                               |
| BR-07 | Mỗi ngày hạn mức 500 km. Nếu phần vượt đạt từ 10 km thì tính toàn bộ phần vượt × 20.000đ/km; dưới ngưỡng chưa thu.                                                                                                                                                         |
| BR-08 | Trả trễ theo điều khoản v2: tách mỗi 24 giờ thành ngày theo giá xe, phần giờ tròn còn lại 100.000đ/giờ; bỏ phút lẻ, không còn miễn 2 giờ như quy tắc cũ.                                                                                                                   |
| BR-09 | Xe bẩn: 200.000đ vệ sinh. Hư hỏng: ghi nội dung và số tiền đánh giá thực tế trong biên bản, không áp một giá cố định cho mọi vết xước.                                                                                                                                     |
| BR-10 | Nếu nhiên liệu hụt hơn 30 điểm phần trăm so với giao, thu toàn bộ phần hụt: ô tô 20.000đ/điểm %, xe máy 10.000đ/điểm %. Đúng 30 điểm % chưa thu. Ví dụ ô tô 80% → 40%: 800.000đ.                                                                                           |
| BR-11 | Khi nhận lại xe, phải chọn rõ sẵn sàng/cần kiểm tra/cần bảo dưỡng. Không tự coi mọi vết xước là xe hỏng và không mặc định xe được mở thuê lại.                                                                                                                             |
| BR-12 | Xe quá hạn chưa có lịch thu hồi dự kiến thì chưa cho đặt tiếp. Lịch dự kiến không đồng nghĩa xe đã về; bắt đầu giao đơn sau vẫn phải kiểm tra tình trạng thực tế.                                                                                                          |
| BR-13 | Thu khoản còn lại ở mốc giao hoặc trả theo thao tác được cho phép; hoàn thành đơn cần đủ điều kiện trả xe và tiền, không chỉ dựa vào một nhãn hiển thị.                                                                                                                    |
| BR-14 | Điều khoản phí và số tiền lưu theo đơn; không hồi tố giá/chính sách mới vào đơn cũ. Tác vụ lặp không được tạo khoản thu hoặc công việc trùng.                                                                                                                              |

Chính sách hủy/hoàn được ứng dụng kiểm tra theo trạng thái và điều khoản của
đơn; khi trình bày phải đối chiếu chính sách hiển thị cho đơn cụ thể, không dùng
các mức tiền lịch sử làm quy tắc mới.

## 5. Use case trọng tâm

| Mã              | Tác nhân / tiền điều kiện                   | Luồng chính                                                                                           | Ngoại lệ / hậu điều kiện                                                                               |
| --------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| UC-01 Đặt xe    | Khách đăng nhập, xe có lịch phù hợp         | Chọn lịch → báo giá/voucher → tạo đơn → QR → xác nhận chuyển khoản                                    | Giá đổi cần xác nhận lại; giữ chỗ hết hạn không xác nhận được. Thành công tạo đơn và công việc giao.   |
| UC-02 Phân công | Admin, đơn đã xác nhận                      | Mở dashboard → chọn nhân viên trống → chỉ định                                                        | Người bận bị chặn. Tác vụ nền có thể phân công sau 60 phút.                                            |
| UC-03 Giao xe   | Nhân viên được giao, đúng lịch, xe sẵn sàng | Bắt đầu → nhập biên bản/ảnh → gửi → khách xem/xác nhận                                                | Thiếu dữ liệu bị từ chối; khách yêu cầu kiểm tra lại giữ bản cũ. Xác nhận thành công chuyển đang thuê. |
| UC-04 Thu hồi   | Khách là chủ đơn đang thuê                  | Chọn lịch/hình thức/địa chỉ → admin xử lý → phân công → nhân viên thu hồi, đối chiếu → khách xác nhận | Cho phép nhân viên được phân công nhận sớm tại cửa hàng khi đang thuê; tận nơi theo lịch đã duyệt và chặn ngoài giờ; có thể thất bại/thử lại có lý do.                  |
| UC-05 Tất toán  | Xe đã trả theo điều kiện, phí được xác nhận | Xem tiền thuê/giữ chỗ/phụ phí/đã thu/còn lại → ghi nhận đã thu → hoàn thành                           | Không thu phí chưa được khách xác nhận; không thu trùng; xe bảo dưỡng vẫn không mở thuê lại.           |

```mermaid
sequenceDiagram
    actor K as Khách thuê
    participant H as Hệ thống
    actor A as Admin
    actor N as Nhân viên
    K->>H: Tạo đơn và xác nhận chuyển khoản qua QR
    H-->>K: Đã xác nhận, đang phân công
    A->>H: Chọn nhân viên trống
    H-->>N: Công việc có lịch và địa điểm từ đơn
    N->>H: Bắt đầu, nhập biên bản/ảnh và gửi
    H-->>K: Biên bản chờ xác nhận
    K->>H: Xác nhận nhận xe
    H-->>K: Đang thuê
    K->>H: Đề nghị trả xe
    A->>H: Xử lý lịch và phân công thu hồi
    N->>H: Đối chiếu xe trả, gửi biên bản/phí
    K->>H: Xác nhận đã trả và nội dung biên bản
    N->>H: Ghi nhận xe về, tình trạng và khoản đã thu
    H-->>K: Hoàn thành khi đủ điều kiện
```

## 6. Thiết kế kiến trúc và dữ liệu

Giao diện gọi cùng nguồn `frontend/api/index.php`; router phân phối tới module
PHP theo nghiệp vụ. `bootstrap.php` đọc `.env`, khởi tạo session và PDO. Quy tắc
thuần nằm trong `rules.php` và `logistics-rules.php`; thao tác nghiệp vụ có kiểm
tra quyền, transaction và ràng buộc database. `dispatch.php` chạy CLI cho hết
hạn và tự phân công.

```mermaid
erDiagram
    users ||--o{ bookings : dat_xe
    vehicles ||--o{ bookings : duoc_thue
    rental_orders |o--o{ bookings : gom_don
    bookings ||--o{ payments : ghi_nhan
    bookings ||--o{ booking_events : lich_su
    bookings ||--o{ logistics_tasks : giao_thu_hoi
    bookings ||--o{ logistics_return_requests : de_nghi_tra
    users |o--o{ logistics_tasks : phan_cong
    logistics_tasks ||--o| logistics_inspections : bien_ban
    logistics_inspections ||--o{ logistics_photos : anh
    logistics_tasks ||--o{ logistics_confirmations : xac_nhan
    logistics_tasks ||--o{ logistics_history : chuyen_trang_thai
```

Đây là sơ đồ rút gọn quan hệ nghiệp vụ giữa các bảng chính; không thay thế
schema đầy đủ tại `backend/database/schema.sql` và
`backend/database/logistics.sql`. `rental_orders` và một số thành phần hợp đồng
tồn tại để tương thích; không suy ra UI thuê nhóm đang được mở.

| Thành phần                   | Vị trí                                                                                 |
| ---------------------------- | -------------------------------------------------------------------------------------- |
| Tài khoản, hồ sơ, session    | `backend/app/auth.php`, `backend/bootstrap.php`                                        |
| Xe, lịch trống, báo giá      | `backend/app/vehicles.php`                                                             |
| Đơn, thanh toán và lịch sử   | `backend/app/bookings.php`, `backend/app/demo-flow.php`                                |
| Công việc, biên bản, thu hồi | `backend/app/logistics.php`, `backend/app/logistics-rules.php`                         |
| Quy tắc giá và phí           | `backend/app/rules.php`                                                                |
| Dashboard                    | `frontend/manage.html`, `frontend/js/admin.js`, `frontend/js/workspace.js`             |
| Tiến độ và tổng kết khách    | `frontend/booking-status.html`, `frontend/booking-summary.html`, `frontend/js/flow.js` |

## 7. Yêu cầu chất lượng

- **Toàn vẹn:** kiểm tra trùng lịch, transaction/ràng buộc và chống gửi lặp tại
  các nghiệp vụ có thể phát sinh khoản thu hoặc phân công.
- **Phân quyền và riêng tư:** session, CSRF cho thao tác ghi, PDO tham số hóa;
  ảnh biên bản/giấy tờ chỉ truy cập theo quyền. Không công bố bí mật trong
  repository.
- **Truy vết:** ghi người, thời điểm, lý do và chứng cứ; phân biệt dữ liệu lịch
  sử với trạng thái hiện tại.
- **Khả dụng giao diện:** thông báo lỗi tiếng Việt, chỉ rõ trường; cảnh báo rời
  form có thay đổi; hiển thị lỗi mạng và thao tác thử lại.
- **Bảo trì:** FE/BE tách rõ, test riêng, cấu hình ngoài mã; hướng dẫn chạy có
  thể làm theo từ clone mới.

Không tuyên bố đã kiểm toán bảo mật hoặc đã thử tải ở quy mô sản xuất.

## 8. Ma trận truy vết yêu cầu–mã–kiểm thử

Các tên test bên dưới nằm trong `Unit_Test/`; hướng dẫn đầy đủ tại
[README kiểm thử](../Unit_Test/README.md).

| Yêu cầu      | Module chính                     | Kiểm thử liên quan                                                                |
| ------------ | -------------------------------- | --------------------------------------------------------------------------------- |
| FR-01        | `auth.php`, `admin.php`          | `ApiChucNangCoBan.py`, `GiaoDienChucNangCoBan.cjs`, `GiaoDienThaoTacTaiKhoan.cjs` |
| FR-02, FR-03 | `vehicles.php`, `rules.php`      | `DonViQuyTacNghiepVu.php`, `ApiPhanLoaiXe.py`, `ApiDatXeVaPhuPhi.py`              |
| FR-04        | `vehicles.php`, `demo-flow.php`  | `DonViQuyTacNghiepVu.php`, `ApiLuongGiaoNhan.py`, `ApiHopDongVaTaiAnh.py`         |
| FR-05        | `demo-flow.php`, `dispatch.php`  | `ApiLuongGiaoNhan.py`, `ApiNgoaiLeGiaoNhan.py`                                    |
| FR-06        | `demo-flow.php`, `logistics.php` | `ApiLuongGiaoNhan.py`, `ApiNghiepVuGiaoNhanVR6.py`, `GiaoDienLuongGiaoNhan.cjs`   |
| FR-07, FR-08 | `logistics.php`, `vehicles.php`  | `ApiDieuKienGiaoNhan.py`, `ApiNgoaiLeGiaoNhan.py`, `GiaoDienDieuKienGiaoNhan.cjs` |
| FR-09        | `rules.php`, `demo-flow.php`     | `DonViQuyTacNghiepVu.php`, `ApiDatXeVaPhuPhi.py`, `ApiChinhSachThueV2.py`         |
| FR-10        | `demo-flow.php`, `flow.js`       | `ApiChucNangCoBan.py`, `GiaoDienChucNangCoBan.cjs`, `GiaoDienTienDoDonCu.cjs`     |
| FR-11        | `demo-flow.php`, `admin.php`     | `ApiNgoaiLeGiaoNhan.py`, `GiaoDienNgoaiLeGiaoNhan.cjs`                            |

Liên kết test cho biết nơi kiểm chứng liên quan, không có nghĩa mỗi dòng yêu cầu
đã được bao phủ đầy đủ. Xem [Release Notes](GhiChuPhienBan.md) để biết kết quả
đã chạy và vấn đề còn mở.

## 9. Ma trận nghiệm thu đã thực hiện

Kết quả dựa trên đợt chạy local được đính kèm tại
[báo cáo JSON](../Unit_Test/KetQuaKiemThu.json) và
[nhật ký](../Unit_Test/NhatKyKiemThu.txt), không suy từ việc script tồn tại. Mức
“Đạt” áp dụng các ca đã mô tả, không tuyên bố bao phủ mọi giá trị đầu vào.

| Yêu cầu                | Ca kiểm tra và minh chứng                                                                                                                                | Kết quả |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| FR-01                  | `ApiChucNangCoBan`, `ApiTichHopHeThong`, `GiaoDienThaoTacTaiKhoan`, `GiaoDienChucNangCoBan`: dữ liệu, quyền, phiên và đổi/reset mật khẩu                 | Đạt     |
| FR-02                  | `ApiPhanLoaiXe`, `ApiNoiDungVaQuanLyXe`, `GiaoDienPhanLoaiXe`, `GiaoDienChucNangCoBan`: CRUD, lịch, loại xe, chặn thuê                                   | Đạt     |
| FR-03                  | `DonViQuyTacNghiepVu`, `ApiDatXeVaPhuPhi`, `ApiHoiQuyNghiepVu`, `GiaoDienDatXeVaPhuPhi`: giá/voucher và xác nhận lại                                     | Đạt     |
| FR-04                  | `ApiLuongGiaoNhan` FLOW-01/05/07, `ApiHopDongVaTaiAnh` HTTP-03, `GiaoDienDieuKienGiaoNhan`: hạn giữ, cọc 30%, QR, thanh toán lặp và thanh tiến độ        | Đạt     |
| FR-05                  | `ApiLuongGiaoNhan` FLOW-04, `ApiNgoaiLeGiaoNhan`, `GiaoDienLuongGiaoNhan`: 59/60 phút, lịch trống và phân công                                           | Đạt     |
| FR-06                  | `ApiNghiepVuGiaoNhanVR6`, `ApiLuongGiaoNhan` FLOW-02, `ApiHopDongVaTaiAnh` HTTP-03, `GiaoDienLuongGiaoNhan`: biên bản/ảnh, hai bên, sửa và khóa chứng cứ | Đạt     |
| FR-07                  | `ApiNgoaiLeGiaoNhan` EX-04/05/09, `ApiDieuKienGiaoNhan` GUARD-03, `GiaoDienNgoaiLeGiaoNhan`: trả sớm, địa chỉ, sửa/rút đề nghị, retry                    | Đạt     |
| FR-08                  | `ApiDieuKienGiaoNhan` GUARD-02/04, `GiaoDienDieuKienGiaoNhan`: quá hạn, ETA, xe về và cần kiểm tra/bảo dưỡng                                             | Đạt     |
| FR-09                  | `ApiDatXeVaPhuPhi` POLISH-03/04, `ApiChinhSachThueV2`, `GiaoDienChinhSachThueV2`: km/giờ, nhiên liệu, vệ sinh/hư hỏng, tất toán và điều khoản cũ         | Đạt     |
| FR-10                  | `ApiChucNangCoBan` BASIC-03, `GiaoDienChucNangCoBan`, `GiaoDienTienDoDonCu`, `GiaoDienTuongThichDuLieuCu`: lịch sử, tổng kết, ảnh và bản in              | Đạt     |
| FR-11                  | `ApiNgoaiLeGiaoNhan`, `ApiNoiDungVaQuanLyXe`, `GiaoDienNgoaiLeGiaoNhan`: hủy/hoàn, ngoại lệ và quyền quản lý                                             | Đạt     |
| HTTP và upload         | `ApiHopDongVaTaiAnh` HTTP-01/02/03: mã lỗi, CSRF, JSON, ảnh 5 MiB và quyền; các ca VR6 kiểm tra ảnh giả/số lượng ảnh                                     | Đạt     |
| Khung UI và điều hướng | `GiaoDienKhungTrang`, `GiaoDienPhanLoaiXe`, `GiaoDienDieuKienGiaoNhan`: dashboard tập trung, chuyển hướng và độ rộng điện thoại/máy tính                 | Đạt     |

Các ca lỗi được mong đợi bị từ chối vẫn được tính là đạt khi API/UI trả đúng lỗi
và dữ liệu không thay đổi trái quy tắc. Một số thao tác xác nhận/thanh toán được
kiểm tra đồng thời; không thay thế đánh giá chịu tải.

## 10. Cơ sở dữ liệu hiện hành: 15 bảng

| Nhóm                  | Bảng                        | Nhiệm vụ                                                        |
| --------------------- | --------------------------- | --------------------------------------------------------------- |
| Tài khoản và danh mục | `users`                     | Hồ sơ, vai trò, mật khẩu và trạng thái nhận việc của nhân viên. |
| Tài khoản và danh mục | `vehicles`                  | Kho xe, giá và tình trạng sẵn sàng.                             |
| Tài khoản và danh mục | `promotions`                | Mã ưu đãi và điều kiện áp dụng.                                 |
| Tài khoản và danh mục | `site_content`              | Nội dung liên hệ, địa điểm và FAQ; không lưu phiếu hỗ trợ.      |
| Đơn thuê              | `rental_orders`             | Đơn tổng và khóa chống tạo lặp.                                 |
| Đơn thuê              | `bookings`                  | Từng đơn thuê, lịch và điều khoản đã chấp nhận.                 |
| Đơn thuê              | `booking_events`            | Lịch sử nghiệp vụ của đơn.                                      |
| Đơn thuê              | `payments`                  | Các khoản giữ chỗ, thu thêm và hoàn tiền.                       |
| Giao nhận             | `logistics_contracts`       | Trạng thái xác nhận hợp đồng của đơn.                           |
| Giao nhận             | `logistics_tasks`           | Phân công, lịch, địa chỉ và trạng thái công việc giao/thu hồi.  |
| Giao nhận             | `logistics_inspections`     | Km, nhiên liệu, phụ kiện và tình trạng xe.                      |
| Giao nhận             | `logistics_photos`          | Thông tin ảnh biên bản.                                         |
| Giao nhận             | `logistics_confirmations`   | Xác nhận của nhân viên và khách.                                |
| Giao nhận             | `logistics_history`         | Lịch sử chuyển trạng thái công việc.                            |
| Giao nhận             | `logistics_return_requests` | Đề nghị trả sớm và đổi lịch thu hồi.                            |

Đã loại bỏ bảng đánh giá `reviews`, phiếu hỗ trợ `contact_messages` và nhật ký
bật/tắt nhân viên `employee_activity_events`. Các API đánh giá/phiếu hỗ trợ cũ
trả 404; thao tác yêu cầu kiểm tra lại biên bản giao nhận vẫn hoạt động, không
liên quan chức năng đánh giá chuyến.

Cài mới chạy `setup.php` sẽ tạo 15 bảng. Với database cũ, triển khai mã mới
trước, sao lưu rồi chạy `backend/database/giam-con-15-bang.sql`; file dùng
`RESTRICT` để không tự xóa các đối tượng phụ thuộc ngoài dự kiến. Không tự động
xóa bảng mỗi khi chạy setup.
