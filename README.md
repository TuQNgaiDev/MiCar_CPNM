# MiCar

Website thuê xe tự lái với PHP thuần, PostgreSQL và giao diện HTML/CSS/JavaScript.

## Cấu trúc

```text
micar-web/
├── frontend/                 Thư mục phục vụ web
│   ├── *.html                Các trang và JavaScript riêng của từng trang
│   ├── api/index.php         Điểm vào API, gọi backend/router.php
│   ├── css/
│   │   ├── style.css         Giao diện khách và thành phần chung
│   │   └── admin.css         Giao diện quản trị và nhân viên
│   └── js/
│       ├── store.js          Gọi API, lưu phiên trong bộ nhớ, định dạng và thông báo
│       ├── components.js     Header, footer, thẻ xe và sidebar tài khoản
│       └── admin.js          Các mục quản trị và thao tác của nhân viên
├── backend/
│   ├── bootstrap.php         Cấu hình, PDO, session và hàm chung
│   ├── router.php            Điều hướng request và xử lý lỗi API
│   ├── app/                  Mã xử lý theo chức năng
│   │   ├── rules.php         Quy tắc nghiệp vụ thuần, kiểm thử độc lập
│   │   ├── auth.php          Tài khoản và hồ sơ
│   │   ├── vehicles.php      Danh mục, thêm xe và tính giá
│   │   ├── bookings.php      Đặt xe, phân công, giao nhận và thanh toán
│   │   ├── documents.php     Upload và xem giấy tờ có phân quyền
│   │   ├── admin.php         Quản trị website
│   │   └── support.php       Đánh giá và liên hệ
│   ├── database/             Schema, cấu hình ban đầu và chương trình setup
│   ├── tests/                Kiểm tra API, đồng thời và trình duyệt
│   ├── storage/              Ảnh giấy tờ và dữ liệu local, được loại khỏi Git
│   └── README.md             Cài đặt và vận hành backend
├── doct/                     Kế hoạch và báo cáo kiểm tra
├── .env.example              Mẫu cấu hình
└── .gitignore
```

## Chạy local

Cài PHP có `pdo_pgsql`, `fileinfo` và PostgreSQL. Sao chép `.env.example` thành `.env`, cấu hình database rồi chạy từ thư mục gốc.

```sh
php backend/database/setup.php
php -S 127.0.0.1:8000 -t frontend
```

Mở http://127.0.0.1:8000/. Xem [hướng dẫn backend](backend/README.md) để tạo database, tạo nhân sự và chạy kiểm thử.

## Tìm đúng chỗ để sửa

| Công việc | Vị trí |
|---|---|
| Sửa giao diện hoặc thao tác của một trang khách | Tệp HTML cùng tên trong frontend |
| Sửa menu, footer, thẻ xe hoặc logo chung | frontend/js/components.js và frontend/css/style.css |
| Sửa bảng và form quản trị | frontend/js/admin.js và frontend/css/admin.css |
| Sửa URL hoặc cách gọi API từ trình duyệt | frontend/js/store.js |
| Sửa điều hướng API | backend/router.php |
| Sửa quy tắc nghiệp vụ | Tệp chức năng tương ứng trong backend/app |
| Thêm trường database | backend/database/schema.sql |
| Sửa cấu hình địa điểm ban đầu | backend/database/content.json |

Dữ liệu đang vận hành nằm trong PostgreSQL. Admin thêm/sửa xe, khuyến mãi và nội dung website qua giao diện quản trị. content.json chỉ khởi tạo ba địa điểm và cấu hình ban đầu. Setup không nhập dữ liệu mẫu. Fixture được tách riêng trong backend/tests và chỉ dùng với database kiểm thử.

URL trang, tên action API và vị trí ảnh giấy tờ tiếp tục dùng đường dẫn hiện có.

## Hồ sơ môn Công nghệ phần mềm

- [Requirement & Design](doct/Requirement-Design.md): yêu cầu, use case, sơ đồ và liên kết yêu cầu với mã/test.
- [Unit Test và bằng chứng kiểm thử](doct/Unit-Test.md). Chạy nhanh: `php backend/tests/unit.php` (không cần database).
- [Release Notes và hướng dẫn chạy](doct/Release-Notes.md). Thông tin thành viên và tỷ lệ đóng góp để bổ sung sau theo yêu cầu.

## Website kiểm thử và triển khai

Website nhóm: https://micar.tuqngaidev.site . Merge/push vào main sẽ chạy kiểm thử rồi triển khai bằng GitHub Actions. Xem [quy trình nhóm, cấu hình tách riêng, rollback và cách gỡ](deploy/README.md). Dữ liệu trên VPS độc lập với local; cập nhật code không ghi đè database và ảnh.

## Module trọng tâm: giao và thu hồi xe (VR6)

Vào [Giao nhận xe](https://micar.tuqngaidev.site/logistics.html) để điều phối, lập biên bản và xác nhận; khách có thể đặt nhiều xe qua rent-multiple.html. Đặc tả, ma trận US01–US14 và hướng dẫn demo ở [VR6-Giao-nhan.md](doct/VR6-Giao-nhan.md). Schema bổ sung ở backend/database/logistics.sql; nghiệp vụ ở backend/app/logistics.php; giao diện ở frontend/js/logistics.js. Không thêm framework.

## Luồng demo tinh gọn hiện hành

Giữ tên MiCar. Khách xem **Đơn của tôi → Chi tiết trạng thái**, nhân sự dùng **Trang làm việc**. Xác nhận chuyển khoản demo tự xác nhận đơn; tác vụ nền tự phân công nhân viên trống sau 60 phút nếu Admin chưa chỉ định. Một nút gửi biên bản thay cho nhiều bước lưu/upload/xác nhận. Hướng dẫn đầy đủ tại [Luong-demo-tinh-gon.md](doct/Luong-demo-tinh-gon.md).
