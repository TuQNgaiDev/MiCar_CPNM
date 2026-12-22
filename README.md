# MiCar — Hệ thống thuê, giao và thu hồi xe

Dự án cuối kỳ học phần **Công nghệ phần mềm** thuộc đề bài xây dựng mô-đun
thương mại điện tử. Nhóm tập trung vào **luồng giao nhận và thu hồi xe cho
thuê**: từ đặt xe, phân công nhân viên, lập biên bản đến đối chiếu tình trạng xe
và tất toán đơn.

- **Website của nhóm:** [micar.tuqngaidev.site](https://micar.tuqngaidev.site)
- **Mã nguồn:**
  [TuQNgaiDev/MiCar_CPNM](https://github.com/TuQNgaiDev/MiCar_CPNM)
- [**Báo cáo cuối kỳ Công nghệ phần mềm – Nhóm 04 (Word)**](Tai_Lieu/Nhom04_BaoCao_CNPM.docx)
- **Tài liệu yêu cầu và thiết kế:**
  [Tai_Lieu/YeuCauVaThietKe.md](Tai_Lieu/YeuCauVaThietKe.md)
- **Bộ kiểm thử và hướng dẫn chạy:** [Unit_Test/README.md](Unit_Test/README.md)
- **Release Notes và phân công nhóm:**
  [Tai_Lieu/GhiChuPhienBan.md](Tai_Lieu/GhiChuPhienBan.md)

## 1. Thành viên và phân công

| STT | Họ và tên          | Mã sinh viên | Đóng góp | Công việc                                                                                                                                                                                                                                                                   |
| --- | ------------------ | ------------ | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Trần Văn Tú        | 3120224169   | 30%      | Phân tích yêu cầu và luồng nghiệp vụ; thiết kế kiến trúc, cơ sở dữ liệu; xây dựng backend/API và phân quyền; tích hợp frontend–backend, hoàn thiện dashboard và luồng giao nhận; xây dựng kiểm thử tự động, sửa lỗi; thiết lập CI/CD, triển khai VPS và biên soạn tài liệu. |
| 2   | Lê Trung Hậu       | 3120224052   | 26%      | Thiết kế giao diện; hỗ trợ kiểm thử.                                                                                                                                                                                                                                        |
| 3   | Lê Dương Hoàng Hải | 3120224042   | 22%      | Kiểm thử chức năng và luồng nghiệp vụ.                                                                                                                                                                                                                                      |
| 4   | Phan Văn Hợp       | 3120224064   | 22%      | Kiểm thử chức năng và luồng nghiệp vụ.                                                                                                                                                                                                                                      |

Phân công và tỷ lệ đóng góp do nhóm thống nhất; tổng tỷ lệ là 100%.

## 2. Phạm vi và chức năng

| Vai trò    | Chức năng chính                                                                                                                                                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Khách thuê | Đăng ký/đăng nhập, cập nhật hồ sơ, tìm ô tô/xe máy theo lịch, xem báo giá và nhập voucher, đặt xe, hiển thị VietQR và xác nhận chuyển khoản, theo dõi tiến độ, xem/xác nhận hoặc yêu cầu kiểm tra lại biên bản, đề nghị trả xe, xem tổng kết đơn. |
| Nhân viên  | Xem công việc được phân công, bắt đầu giao/thu hồi đúng điều kiện, nhập km/nhiên liệu/tình trạng/phụ kiện/hư hỏng, tải ảnh, gửi biên bản, ghi nhận khoản tiền đã thu và tình trạng xe khi về cửa hàng.                                            |
| Admin      | Quản lý xe, tài khoản, ưu đãi và đơn; phân công nhân viên, xử lý đề nghị trả/hủy, ghi nhận lịch thu hồi dự kiến, theo dõi ngoại lệ và giải phóng xe sau kiểm tra/bảo dưỡng.                                                                       |

Khách thao tác tại **Đơn của tôi → Chi tiết trạng thái**. Admin và nhân viên làm
việc trong **dashboard `manage.html`**; các đường dẫn giao nhận cũ được giữ để
chuyển hướng.

Tiến độ hiển thị: **Đã xác nhận → Đang phân công → Đang giao → Đã nhận xe → Đang
thuê → Đã trả xe → Hoàn thành đơn**. Khi đã gán nhân viên, nhãn thể hiện **Đã
phân công**. Một số mốc có thể được ghi liên tiếp từ cùng một thao tác xác nhận,
không yêu cầu thêm nút bấm.

Địa điểm được sắp xếp: **Hà Nội → Đà Nẵng → TP. Hồ Chí Minh**. Thuê xe nhóm
không thuộc luồng giao diện hiện hành; một số API/schema cũ còn được giữ để
tương thích và kiểm thử hồi quy.

### Giới hạn cần biết

- VietQR và nút xác nhận của khách được dùng cho demo; ứng dụng ghi nhận khoản
  giữ chỗ sau thao tác này, **không có đối soát ngân hàng tự động**.
- Chưa có GPS, email khôi phục mật khẩu hoặc hóa đơn điện tử. Admin hỗ trợ đặt
  lại mật khẩu; bản in là tổng kết đơn/biên bản.
- Khoản giữ chỗ/cọc là **30% tổng tiền đơn**, phần còn lại được thu khi giao
  hoặc thu hồi xe theo nghiệp vụ.

## 3. Công nghệ và kiến trúc

| Thành phần    | Công nghệ                                                                |
| ------------- | ------------------------------------------------------------------------ |
| Giao diện     | HTML, CSS, JavaScript; Tailwind qua CDN tại các trang sử dụng            |
| Backend       | PHP thuần, session, PDO PostgreSQL                                       |
| Cơ sở dữ liệu | PostgreSQL; 15 bảng, kết hợp dữ liệu quan hệ và JSONB                    |
| Kiểm thử      | PHP CLI cho unit test, Python cho API/tích hợp, Playwright cho giao diện |
| Triển khai    | Nginx, PHP-FPM, cron, GitHub Actions                                     |

```mermaid
flowchart LR
    Browser[Trình duyệt] --> Frontend[frontend: HTML/CSS/JS]
    Frontend --> API[frontend/api/index.php]
    API --> Router[backend/router.php]
    Router --> Business[backend/app: nghiệp vụ và phân quyền]
    Business --> DB[(PostgreSQL)]
    Business --> Files[Ảnh và giấy tờ]
    Cron[backend/dispatch.php] --> Business
```

## 4. Cấu trúc mã nguồn

```text
MiCar_CNPM/
├── frontend/                 Web root: các trang, dashboard, CSS, JavaScript
│   ├── api/index.php         Điểm vào API
│   └── uploads/              Ảnh công khai; tạo khi sử dụng, không đưa lên Git
├── backend/
│   ├── app/                  Xử lý nghiệp vụ theo chức năng
│   ├── database/             Schema SQL, cấu hình ban đầu, setup.php
│   ├── bootstrap.php         Cấu hình, session, PDO và hàm dùng chung
│   ├── router.php            Điều hướng API
│   ├── dispatch.php          Hết hạn giữ chỗ và tự phân công
│   └── storage/              Dữ liệu riêng; không đưa lên Git
├── Unit_Test/                Unit, API, trình duyệt, dữ liệu và helper
├── Tai_Lieu/                 Báo cáo nhóm, yêu cầu và thiết kế, kịch bản nghiệm thu, Release Notes
├── deploy/                   Script triển khai, cấu hình Nginx/PHP-FPM/cron
├── .github/workflows/        Quy trình kiểm thử và triển khai
├── .env.example              Mẫu cấu hình database
└── README.md                 Giới thiệu và hướng dẫn chạy dự án
```

`frontend/` là thư mục public duy nhất. Không cấu hình web server phục vụ toàn
bộ thư mục gốc của repository.

## 5. Cài đặt và chạy local

### 5.1. Điều kiện

- Git; PHP **8.4 trở lên** cùng các extension `pdo_pgsql`, `mbstring`,
  `fileinfo`.
- PostgreSQL đang chạy; cấu hình CI sử dụng PostgreSQL 16. Cần công cụ `psql`
  nếu làm theo lệnh bên dưới.
- Trình duyệt hiện đại. Kết nối Internet để tải tài nguyên CDN và ảnh VietQR.
- Python/Node.js/Playwright chỉ cần khi chạy bộ kiểm thử, không cần để phục vụ
  ứng dụng PHP.

Kiểm tra PHP bằng `php -v` và `php -m`. Có thể dùng PHP CLI hoặc cấu hình
Nginx/Apache riêng, nhưng web root phải là `frontend/`.

### 5.2. Lấy mã nguồn và tạo database

Nếu đã có thư mục mã nguồn bàn giao, mở terminal tại thư mục gốc và bỏ qua hai
lệnh `git clone`/`cd` bên dưới. Các lệnh còn lại áp dụng cho cả mã tải từ GitHub
và mã nhận trực tiếp.

```sh
git clone https://github.com/TuQNgaiDev/MiCar_CPNM.git MiCar_CNPM
cd MiCar_CNPM
psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -c "CREATE DATABASE micar;"
```

Lệnh tạo database chỉ chạy lần đầu; nếu database đã tồn tại thì dùng lại và kiểm
tra kết nối. Có thể tạo `micar` trong pgAdmin thay cho lệnh SQL. Nếu PostgreSQL
dùng user/port khác, thay giá trị tương ứng.

### 5.3. Cấu hình môi trường

Sao chép `.env.example` thành `.env` (`cp .env.example .env` trên macOS/Linux;
`Copy-Item .env.example .env` trong PowerShell). Chỉnh theo PostgreSQL trên máy:

```dotenv
MICAR_DSN="pgsql:host=127.0.0.1;port=5432;dbname=micar"
MICAR_DB_USER="postgres"
MICAR_DB_PASSWORD="MAT_KHAU_POSTGRES_TREN_MAY"
```

`.env` không đưa lên Git. Những giá trị trên là hướng dẫn, không phải tài khoản
của VPS.

### 5.4. Khởi tạo schema và tài khoản quản trị

Để tạo admin ban đầu, thêm hai dòng sau vào `.env`, thay bằng email và mật khẩu
tự chọn (mật khẩu tạo qua CLI ít nhất 12 ký tự):

```dotenv
MICAR_ADMIN_EMAIL="admin@example.com"
MICAR_ADMIN_PASSWORD="THAY_BANG_MAT_KHAU_RIENG"
```

Sau đó chạy:

```sh
php backend/database/setup.php
php -d upload_max_filesize=6M -d post_max_size=16M -S 127.0.0.1:8000 -t frontend
```

Kết quả setup thành công hiển thị `Database ready.`. Setup tạo/bổ sung schema và
cấu hình ban đầu, không nhập xe hoặc đơn mẫu. Tài khoản đã tồn tại không bị đổi
mật khẩu bởi setup. Sau lần tạo đầu có thể bỏ hai dòng khởi tạo admin khỏi
`.env`. Nhân viên mới có thể được admin phân quyền qua dashboard; CLI cũng hỗ
trợ `MICAR_STAFF_EMAIL`/`MICAR_STAFF_PASSWORD` theo cùng cách.

Mở **http://127.0.0.1:8000**. Đăng nhập admin để thêm xe, ảnh, ưu đãi; đăng ký
tài khoản khách để thực hiện luồng đặt xe. Admin/nhân viên đăng nhập mặc định
vào dashboard. Frontend và API được phục vụ cùng một cổng; không cần chạy Live
Server riêng.

### 5.5. Tác vụ tự phân công

Mở terminal khác tại thư mục gốc và chạy `php backend/dispatch.php` để xử lý một
lượt. Khi vận hành cần lập lịch mỗi phút. Ví dụ cron trên macOS/Linux, thay
đường dẫn PHP và dự án thực tế:

```cron
* * * * * cd /duong/dan/MiCar_CNPM && /duong/dan/php backend/dispatch.php
```

Tự phân công sau 60 phút chỉ thực hiện khi có nhân viên phù hợp/trống lịch;
không phải cam kết luôn có nhân viên nhận ngay sau mốc này. Trên Windows có thể
dùng Task Scheduler để gọi cùng lệnh PHP.

### 5.6. Lỗi cài đặt thường gặp

| Biểu hiện                    | Cách kiểm tra                                                                      |
| ---------------------------- | ---------------------------------------------------------------------------------- |
| `could not find driver`      | Bật/cài `pdo_pgsql` cho đúng bản PHP CLI đang chạy.                                |
| Không kết nối được database  | Kiểm tra PostgreSQL, tên database, user, mật khẩu và port trong `.env`.            |
| Trang tải được nhưng API 404 | Chạy PHP tại thư mục gốc với `-t frontend`, truy cập đúng cổng PHP.                |
| Dashboard chưa có xe         | Setup không tạo dữ liệu mẫu; admin cần thêm xe qua giao diện.                      |
| Upload không lưu được        | Kiểm tra quyền ghi `backend/storage/`, `frontend/uploads/` và giới hạn upload PHP. |
| Chưa tự phân công            | Kiểm tra lịch tác vụ nền, mốc 60 phút và lịch/độ sẵn sàng của nhân viên.           |

## 6. Kiểm thử và minh chứng học phần

Chạy unit test không cần database:

```sh
php Unit_Test/DonViQuyTacNghiepVu.php
```

Các bài API/trình duyệt tạo dữ liệu trong môi trường riêng. Xem
[hướng dẫn kiểm thử](Unit_Test/README.md) để chuẩn bị công cụ và chạy; không
chạy vào database vận hành.

Đợt nghiệm thu ngày 22/12/2026 ghi nhận **27/27 bộ kiểm thử đạt**, gồm một bộ
unit với 130 phép kiểm tra, 15 bộ API/tích hợp và 11 bộ giao diện. Sáu bài giao
diện lịch sử trả `SKIP`, không tính vào số đạt. Xem
[báo cáo kết quả](Unit_Test/KetQuaKiemThu.json) và
[nhật ký](Unit_Test/NhatKyKiemThu.txt).

Môi trường local của đợt nghiệm thu: PHP 8.5.10, PostgreSQL 18.6, Python 3.14.6
và Playwright 1.66.1/Chrome trên macOS. CI được cấu hình PHP 8.4/PostgreSQL 16;
cấu hình mới chưa chạy trên GitHub. Kết quả này chưa phải phép đo độ bao phủ mã
nguồn, kiểm toán bảo mật hoặc kiểm tra tải sản xuất.

| Yêu cầu giảng viên                              | Thành phần bàn giao                                                                            |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Requirement & Design                            | [Yêu cầu và thiết kế](Tai_Lieu/YeuCauVaThietKe.md)                                             |
| Source Code                                     | `frontend/`, `backend/`, cấu hình và script trong repository                                   |
| Unit Test                                       | [Mã và hướng dẫn kiểm thử](Unit_Test/README.md)                                                |
| Release Notes: công việc, % đóng góp, cách chạy | [Ghi chú phiên bản](Tai_Lieu/GhiChuPhienBan.md), bảng nhóm và hướng dẫn local trong README này |

[Kịch bản demo và nghiệm thu](Tai_Lieu/KichBanDemoVaNghiemThu.md) tập trung vào
giao nhận, thu hồi, đối chiếu và tất toán. Lớp học phần và thông tin giảng viên
chưa được cung cấp nên chưa ghi trong tài liệu.

Có thể chạy bộ nghiệm thu tự động bằng `python3 Unit_Test/ChayToanBo.py` sau khi
chuẩn bị công cụ theo README kiểm thử.

## 7. Triển khai của nhóm

Nhánh `main` được cấu hình GitHub Actions để kiểm tra cú pháp PHP/JS, chạy toàn
bộ unit, API/hồi quy và Playwright trên môi trường tạm, lưu artifact kết quả rồi
triển khai nếu đạt. Cấu hình mới phải được xác nhận qua lần chạy GitHub Actions
sau khi push; không lấy kết quả local thay cho kết quả CI. Website triển khai
không tự cập nhật từ các thay đổi chỉ nằm trên máy local.

MiCar có thư mục release, database, PHP-FPM và cron riêng trên VPS dùng chung.
`.env`, session, ảnh và bản sao lưu được giữ ngoài release; script triển khai
sao lưu database trước cập nhật. Cấu hình mẫu nằm trong `deploy/`. Không đưa
khóa SSH, tài khoản thật hoặc dump database vào repository.

## 8. Nâng cấp database cũ từ 18 xuống 15 bảng

Cài mới chỉ cần chạy setup như mục 5. Với database đã có từ bản cũ: sao lưu
database, triển khai mã mới không còn dùng đánh giá/phiếu hỗ trợ, sau đó chạy
`backend/database/giam-con-15-bang.sql` bằng `psql`/pgAdmin trên đúng database
cần nâng cấp. Migration chỉ bỏ `reviews`, `contact_messages`,
`employee_activity_events` và không dùng CASCADE. User, kho xe và 15 bảng còn
lại được giữ nguyên. Setup không tự thực hiện thao tác xóa này. Danh sách và
nhiệm vụ của 15 bảng nằm trong
[Yêu cầu & Thiết kế](Tai_Lieu/YeuCauVaThietKe.md#10-cơ-sở-dữ-liệu-hiện-hành-15-bảng).
