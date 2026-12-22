# MiCar — Release Notes

**Ngày cập nhật tài liệu:** 22/12/2026. **Phạm vi:** bản mã nguồn local phục vụ
bàn giao học phần Công nghệ phần mềm. Bản mã nguồn chưa gắn tag phát hành. Nội
dung mô tả đợt bàn giao local, không xác nhận các thay đổi đã được triển khai
lên website.

## 1. Thông tin nhóm

| STT | Họ và tên          | Mã sinh viên | Đóng góp | Phần việc                                                                                                                                                                                                                                                                              |
| --- | ------------------ | ------------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Trần Văn Tú        | 3120224169   | 30%      | Phân tích yêu cầu, đặc tả luồng; thiết kế kiến trúc và database; lập trình backend/API, phân quyền và quy tắc nghiệp vụ; tích hợp Frontend–Backend, hoàn thiện Dashboard và luồng giao/thu hồi; xây dựng kiểm thử tự động, sửa lỗi; cấu hình CI/CD, VPS, sao lưu và tài liệu bàn giao. |
| 2   | Lê Trung Hậu       | 3120224052   | 26%      | Thiết kế giao diện; hỗ trợ kiểm thử.                                                                                                                                                                                                                                                   |
| 3   | Lê Dương Hoàng Hải | 3120224042   | 22%      | Kiểm thử chức năng và luồng nghiệp vụ.                                                                                                                                                                                                                                                 |
| 4   | Phan Văn Hợp       | 3120224064   | 22%      | Kiểm thử chức năng và luồng nghiệp vụ.                                                                                                                                                                                                                                                 |

Phân công và tỷ lệ đóng góp do nhóm thống nhất; tổng tỷ lệ là 100%.

## 2. Nội dung hiện có

- Ba vai trò; khách theo dõi tại Đơn của tôi, Admin/nhân viên xử lý trong
  dashboard.
- Danh mục ô tô/xe máy, lịch trống, báo giá, voucher, giữ lịch 15 phút, VietQR
  và xác nhận chuyển khoản theo cơ chế demo.
- Phân công thủ công và tác vụ nền sau 60 phút; chặn xung đột lịch và giao xe
  khi đơn trước chưa thu hồi.
- Biên bản km, nhiên liệu, tình trạng, phụ kiện, hư hỏng và ảnh; thao tác gửi
  của nhân viên ghi nhận bên giao/nhận, khách xác nhận sau hoặc yêu cầu kiểm tra
  lại.
- Đề nghị trả sớm, tại cửa hàng/tận nơi, lịch thu hồi dự kiến, phân biệt khách
  đã trả, nhân viên tiếp nhận và xe về cửa hàng.
- Tính phụ phí theo điều khoản lưu trong đơn; đối chiếu tiền đã thu/còn lại;
  trạng thái cần kiểm tra/bảo dưỡng chặn mở xe lại.
- In tổng kết đơn/biên bản có phân quyền. Đây không phải hóa đơn điện tử.

Khoản giữ chỗ/cọc là **30% tổng tiền đơn**, khớp hàm báo giá hiện hành.

## 3. Đợt chuẩn hóa mã nguồn và tài liệu

- Chuyển bộ test từ `backend/tests` sang `Unit_Test`; đổi 34 tên file sang tiếng
  Việt không dấu, viết liền và hoa đầu mỗi từ; cập nhật import, dữ liệu, CI và
  lệnh triển khai.
- Dùng dữ liệu hiển thị tự nhiên; vẫn giữ định danh và môi trường riêng cho
  test.
- Bỏ báo cáo tiến độ, log/ảnh kiểm tra cũ và CSS không sử dụng. Không xóa cấu
  hình, ảnh hoặc dữ liệu vận hành.
- Khôi phục có chọn lọc nội dung cần thiết từ `doct` vào `Tai_Lieu`, viết lại
  theo mã hiện hành; không khôi phục hàng loạt tài liệu lịch sử đã lỗi thời.
- Tách hướng dẫn dự án trong README gốc khỏi hướng dẫn kiểm thử trong
  `Unit_Test/README.md`.

## 4. Kết quả nghiệm thu ngày 22/12/2026

Đã chạy tuần tự bằng `Unit_Test/ChayToanBo.py` trên bản sao mã, PostgreSQL tạm
cổng 55441 và PHP 8098. Môi trường thực chạy: PHP 8.5.10, PostgreSQL 18.6,
Python 3.14.6, Playwright 1.66.1 và Chrome headless trên macOS. Từng suite dùng
database và thư mục ảnh/giấy tờ mới; các bài tạo phiên đăng nhập riêng; không
chạm `.env`, database hoặc ảnh của local/VPS đang vận hành.

| Phạm vi                       | Kết quả                                                         | Minh chứng                                                                    |
| ----------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Unit PHP                      | 130 phép kiểm tra đạt, 0 lỗi                                    | `DonViQuyTacNghiepVu` trong báo cáo JSON và nhật ký                           |
| Chín suite API chính          | 47 nhóm đạt                                                     | Giao/thu hồi, thời gian, phụ phí và ca HTTP/upload mới                        |
| Sáu suite API/hồi quy bổ sung | Tất cả đạt                                                      | Tài khoản, CRUD, nội dung, API cũ đã bỏ, tương thích, thanh toán và đồng thời |
| 11 suite Playwright hiện hành | Tất cả đạt                                                      | Tài khoản, giao/thu hồi, ngoại lệ, điều kiện, v2, ưu đãi, phân loại và đơn cũ |
| Tổng suite hiện hành          | **27 đạt, 0 lỗi**                                               | [KetQuaKiemThu.json](../Unit_Test/KetQuaKiemThu.json)                         |
| Sáu bài giao diện lịch sử     | `SKIP`, không tính là đạt                                       | Đã xác nhận script trả thông báo bỏ qua                                       |
| Cú pháp và tài liệu           | PHP/JS/Python, liên kết nội bộ và khối lệnh shell được kiểm tra | Đợt nghiệm thu local                                                          |

[Nhật ký rút gọn](../Unit_Test/NhatKyKiemThu.txt) lưu stdout thực chạy của 27
suite. Một số bài hồi quy import bộ tích hợp nên các nhóm chung được lặp lại;
không cộng mọi dòng PASS thành số yêu cầu độc lập. Chưa đo phần trăm coverage,
thử tải production hoặc thực hiện kiểm toán bảo mật độc lập.

### Lỗi đã xử lý trong đợt nghiệm thu

1. Bổ sung kiểm tra phương thức HTTP cho API giấy tờ; chuẩn hóa thứ tự kiểm tra
   phương thức/CSRF của upload ảnh xe.
2. Thêm `ApiHopDongVaTaiAnh.py`: JSON hỏng/mảng/quá dung lượng, phương thức sai,
   thiếu/sai CSRF, truy cập chưa đăng nhập, ảnh giả, đúng 5 MiB/vượt một byte,
   quyền xem ảnh và khóa chứng cứ sau gửi; kiểm tra cọc 30% và chống ghi tiền
   lặp ở đơn hiện hành.
3. Sửa fixture ảnh dùng URL local hợp lệ; thay các số điện thoại cũ không đáp
   ứng quy tắc di động Việt Nam.
4. Khai báo rõ khoảng thuê 48 giờ cho ca hồi quy hai ngày, không dùng kỳ vọng
   tính ngày lịch cũ.
5. Các bài giao diện dùng tài khoản admin cấu hình qua biến môi trường; đồng bộ
   tên người/địa chỉ kỳ vọng với dữ liệu tiếng Việt mới.
6. Thêm runner độc lập và cấu hình CI chạy cả Playwright, lưu artifact. CI mới
   chưa được thực thi trên GitHub trong đợt local này; chỉ xác nhận kết quả
   local được đính kèm.

Đã thử setup hai lần trên PostgreSQL tạm riêng: không tạo admin trùng, không
nhập xe mẫu; giữ cấu hình khởi tạo. Hướng dẫn PHP local có giới hạn upload phù
hợp để không bị cấu hình mặc định 2 MB chặn ảnh hợp lệ dưới 5 MB.

## 5. Vấn đề và giới hạn còn biết

| Mã    | Nội dung                                                          | Tình trạng / tiêu chí xử lý                                                          |
| ----- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| KN-01 | Các suite API tương thích cũ có thể dùng giả lập dữ liệu lịch sử. | Không lấy kết quả tương thích cũ để khẳng định tất cả luồng UI mới đã đạt.           |
| KN-02 | Xác nhận chuyển khoản từ khách tự ghi nhận thanh toán.            | Giới hạn demo đã thống nhất; không mô tả là ngân hàng xác nhận.                      |
| KN-03 | Chưa có GPS, SMTP khôi phục mật khẩu, hóa đơn điện tử.            | Ngoài phạm vi demo; Admin đặt lại mật khẩu theo chức năng hiện có.                   |
| KN-04 | API/schema và một số test tương thích cũ còn tồn tại.             | Không đồng nhất chức năng API cũ với các chức năng được trình bày trên UI hiện hành. |

## 6. Cài đặt, chạy và nghiệm thu

- [README gốc](../README.md#5-cài-đặt-và-chạy-local): yêu cầu môi trường,
  database, `.env`, setup, tài khoản và web server.
- [Hướng dẫn kiểm thử](../Unit_Test/README.md): unit, API, trình duyệt, đọc kết
  quả và môi trường riêng.
- [Yêu cầu & Thiết kế](YeuCauVaThietKe.md): vai trò, use case, kiến trúc, dữ
  liệu và ma trận truy vết.
- [Kịch bản demo & Nghiệm thu](KichBanDemoVaNghiemThu.md): giao, nhận, thu hồi
  và tất toán.

Khi cập nhật bản đã có dữ liệu, giữ `.env`, database và các thư mục ảnh/giấy tờ;
sao lưu trước khi chạy setup. Triển khai thực tế dùng `deploy/deploy.sh` và
GitHub Actions, không chạy test tạo dữ liệu vào database VPS.

## 7. Kiểm tra triển khai bổ sung

Lần CI đầu của commit `013c6e8` chạy 22/27 bộ đạt; bước triển khai tự động bị
chặn. Đã sửa việc giao diện diễn giải giờ nhận xe theo múi giờ trình duyệt,
thống nhất lịch giao/thu hồi theo giờ Việt Nam và bỏ phụ thuộc server local cổng
8099 của bài đơn cũ. Bốn bài giao nhận được cấu hình trình duyệt UTC để kiểm tra
chênh lệch múi giờ. Kết quả GitHub Actions của bản sửa cần đối chiếu theo commit
triển khai; không coi kết quả CI đầu là thành công.

## 8. Đơn giá giờ thuê và lựa chọn giờ nhận/trả

- Bổ sung đủ 24 mốc giờ từ 00:00 đến 23:00 cho cả nhận và trả tại trang chi tiết
  xe; giữ chặn giao/nhận tận nơi 22:00–trước 05:00.
- Thuê tối thiểu một ngày 24 giờ. Phần giờ thuê thêm bằng giá ngày × số giờ tròn
  ÷ 24, làm tròn tiền đến đồng một lần. Áp dụng chung ô tô và xe máy.
- Phí 100.000đ/giờ chỉ tính cho trả trễ theo điều khoản đã lưu; tiền và điều
  khoản đơn cũ giữ nguyên. Cọc vẫn 30%.
- Ví dụ xe máy 150.000đ/ngày thuê 60 giờ: 300.000 + 75.000 = 375.000đ. Ô tô
  680.000đ/ngày thuê 26 giờ: 680.000 + 56.667 = 736.667đ.
- Bổ sung ca làm tròn tiền và giá xe máy, kiểm tra báo giá API cho hai loại xe
  và danh sách đầy đủ giờ trên trình duyệt.

## 9. Danh mục xe trên trang chủ

Trang chủ hiển thị toàn bộ danh mục công khai thay vì giới hạn tám xe đầu. Bộ
lọc Tất cả/Ô tô/Xe máy lọc trực tiếp danh mục và có trạng thái lựa chọn. Xe đang
thuê vẫn hiển thị với nhãn tương ứng; lịch trống và quyền đặt xe được backend
kiểm tra theo thời gian chọn. Xe tạm ngừng/cần kiểm tra hoặc bảo dưỡng tiếp tục
tuân theo quy tắc công khai hiện có.

## 10. Tinh gọn cơ sở dữ liệu

Schema hiện hành còn 15 bảng. Bỏ `reviews`, `contact_messages`,
`employee_activity_events`; loại bỏ truy vấn đánh giá/phiếu hỗ trợ và ghi nhật
ký riêng tương ứng. Giữ nguyên tài khoản, kho xe, các đơn hiện có, thanh toán và
toàn bộ luồng giao/thu hồi; trạng thái nhận việc vẫn nằm trong
`users.logistics_active`. API cũ của hai chức năng đã bỏ trả 404. Migration áp
dụng sau khi triển khai mã mới và sao lưu, không dùng CASCADE.

## 11. Chuẩn hóa cách trình bày mã nguồn

Đã ngắt dòng, thụt lề và thêm khoảng cách giữa các khối SQL, PHP, HTML/CSS,
JavaScript và Python; giữ nguyên cấu trúc thư mục và nghiệp vụ. `.editorconfig`
quy định thụt lề 4 dấu cách cho PHP/Python/SQL, 2 dấu cách cho phần còn lại. Đối
chiếu token/chuỗi SQL, cây cú pháp Python và cây cú pháp PHP chuẩn hóa không
đổi. Bộ kiểm thử local sau định dạng đạt 27/27 suite, gồm 130 phép kiểm tra đơn
vị. Đợt định dạng chưa được push hoặc triển khai VPS; dữ liệu local/VPS không bị
sửa.

## Giao xe sớm tối đa hai tiếng

Nhân viên được bắt đầu giao, gửi biên bản và khách xác nhận nhận xe từ thời điểm lịch hẹn trừ hai tiếng. Lịch và số tiền thuê gốc giữ nguyên. Thu hồi tận nơi theo lịch đã duyệt; tại cửa hàng, nhân viên được phân công có thể tiếp nhận sớm khi khách đến và đơn đang thuê. Giữ chặn xe chưa thu hồi, xe cần kiểm tra/bảo dưỡng, quyền người thực hiện và giờ cấm giao/nhận tận nơi.

## Chọn ngày và giờ trả xe sớm

Trong Chi tiết trạng thái của đơn đang thuê, khách thấy ngay phần chọn lịch trả xe với hai ô ngày và giờ riêng. Có thể chọn trả trước lịch thuê, gửi điều phối duyệt và sửa/rút khi đề nghị còn chờ. Lịch đã chọn hiển thị cùng địa chỉ để đối chiếu; sau khi duyệt, nhân viên nhận đúng lịch. Khoảng xử lý mặc định một giờ; khi sửa lịch đã có, giữ thời lượng xử lý cũ. Không tự thay đổi lịch thuê gốc hoặc tiền thuê đã chốt; vẫn kiểm tra thời điểm quá khứ và giờ phục vụ tận nơi ở backend.

## Nhân viên tiếp nhận xe trả sớm tại cửa hàng

Công việc thu hồi tại cửa hàng đã phân công được bắt đầu, lập biên bản và xác nhận trước giờ hẹn khi đơn đang thuê. Giữ nguyên kiểm tra quyền nhân viên, yêu cầu xử lý đề nghị đổi lịch còn chờ, tình trạng xe, ảnh và xác nhận của khách. Ghi nhận thời điểm trả thực tế để đối chiếu phí; lịch thuê và tiền thuê gốc không tự thay đổi. Công việc thu hồi tận nơi vẫn theo lịch đã duyệt và giờ phục vụ.
