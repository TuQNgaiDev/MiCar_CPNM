# Hướng dẫn cài đặt và chạy MiCar

Tài liệu này hướng dẫn chạy website MiCar trên máy cá nhân, từ lúc chưa cài gì đến lúc chạy hết một vòng demo thuê xe. Phần chính viết cho Windows; Linux và macOS ở mục 10.

Cập nhật 21/12/2026 theo nhánh main, commit e8ed758. Các bước dưới đây đã được làm lại trên Windows 11 với PHP 8.4.29 và PostgreSQL 18.

## 1. MiCar gồm những gì

| Thành phần | Vị trí | Ghi chú |
|---|---|---|
| Giao diện | `frontend/*.html`, `frontend/js`, `frontend/css` | HTML, CSS, JavaScript thuần. Không cần npm hay build |
| API | `frontend/api/index.php` → `backend/router.php` | PHP thuần, chạy cùng server với giao diện |
| Nghiệp vụ | `backend/app/*.php` | Luồng demo giao nhận ở `demo-flow.php` |
| Tự phân công | `backend/dispatch.php` | Sau 60 phút đơn chưa có nhân viên thì tự chọn người trống |
| Database | `backend/database/schema.sql`, `logistics.sql` | PostgreSQL, tạo bảng bằng `setup.php` |
| Cấu hình | `.env` ở thư mục gốc | Thông tin kết nối database, không đưa lên Git |

Giao diện tải Tailwind CSS, ảnh trang chủ và mã QR từ Internet. Máy chạy cần có mạng, nếu không trang sẽ mất định dạng và không hiện mã QR.

## 2. Phần mềm cần có

| Phần mềm | Phiên bản | Dùng để |
|---|---|---|
| PHP | 8.4 trở lên, bật `pdo_pgsql`, `mbstring`, `fileinfo` | Chạy web và API |
| PostgreSQL | 16 hoặc 18 (CI của nhóm dùng 16, máy kiểm thử dùng 18) | Lưu dữ liệu |
| Git | Bản bất kỳ | Tải mã nguồn |
| Trình duyệt | Chrome, Edge hoặc Firefox bản mới | Dùng web |
| Python 3 | Đã chạy với 3.13 | Chỉ khi chạy kiểm thử tích hợp (mục 9) |

PHP 8.2 và 8.3 không chạy được: mã dùng cú pháp `new finfo(...)->file(...)` chỉ có từ PHP 8.4. Nếu máy có XAMPP, kiểm phiên bản PHP của nó bằng `C:\xampp\php\php.exe -v`; bản XAMPP trên máy kiểm thử là 8.2 nên không dùng được.

## 3. Lấy mã nguồn

```powershell
git clone https://github.com/TuQNgaiDev/MiCar_CPNM.git
cd MiCar_CPNM
```

Mọi lệnh ở các mục sau chạy trong thư mục `MiCar_CPNM` này. Nếu đã clone từ trước, chuyển về nhánh main rồi lấy bản mới:

```powershell
git switch main
git pull
git log --oneline -1
```

Dòng cuối cho biết bạn đang chạy commit nào. Tài liệu này viết theo `e8ed758`; nếu commit mới hơn thì giao diện có thể khác đôi chút.

## 4. Cài PHP 8.4 trên Windows

1. Vào https://windows.php.net/download/ , mục PHP 8.4, tải gói **VS17 x64 Thread Safe** dạng Zip.
2. Giải nén vào một thư mục không có dấu cách, ví dụ `C:\php84`.
3. Trong `C:\php84`, sao chép `php.ini-development` thành `php.ini`.
4. Mở `php.ini` bằng Notepad. Tìm từng dòng dưới đây, bỏ dấu `;` ở đầu (nếu có) và sửa giá trị cho giống:

   ```ini
   extension_dir = "ext"
   extension=fileinfo
   extension=mbstring
   extension=openssl
   extension=pdo_pgsql
   upload_max_filesize = 8M
   post_max_size = 10M
   date.timezone = Asia/Ho_Chi_Minh
   ```

   Ảnh xe và ảnh biên bản được phép tới 5 MB mỗi ảnh. Bản `php.ini-development` để `upload_max_filesize = 2M`, nên phải tăng lên thì mới tải được ảnh lớn.

5. Thêm `C:\php84` vào Path: Start → gõ "environment" → Edit the system environment variables → Environment Variables → chọn Path → Edit → New → `C:\php84` → OK. Đóng hết cửa sổ PowerShell rồi mở lại.
6. Kiểm tra:

   ```powershell
   php -v
   php -m
   where.exe php
   ```

   - `php -v` phải ra `PHP 8.4.x`.
   - `php -m` phải có `fileinfo`, `mbstring`, `pdo_pgsql`.
   - Dòng đầu của `where.exe php` phải là `C:\php84\php.exe`. Nếu máy có XAMPP, dòng đầu có thể là `C:\xampp\php\php.exe`; khi đó đưa `C:\php84` lên đầu danh sách Path.

## 5. Cài PostgreSQL và tạo database

1. Tải bộ cài PostgreSQL cho Windows ở https://www.postgresql.org/download/windows/ (bản của EDB).
2. Khi cài, giữ cổng `5432`, đặt mật khẩu cho tài khoản `postgres` và ghi lại. Có thể bỏ chọn Stack Builder.
3. Tạo database tên `micar`:
   - Bằng pgAdmin (cài kèm): chuột phải Databases → Create → Database → Database: `micar` → Save.
   - Hoặc bằng dòng lệnh (đổi số `18` nếu cài bản khác, lệnh sẽ hỏi mật khẩu `postgres`):

     ```powershell
     & "C:\Program Files\PostgreSQL\18\bin\createdb.exe" -U postgres micar
     ```

4. Kiểm tra dịch vụ đang chạy:

   ```powershell
   Get-Service postgresql*
   ```

   Cột Status phải là `Running`. Nếu là `Stopped`, mở PowerShell bằng quyền Administrator rồi chạy `Start-Service postgresql-x64-18`.

## 6. Cấu hình và tạo bảng

### 6.1. File `.env`

```powershell
Copy-Item .env.example .env
notepad .env
```

Sửa cho đúng máy của mình:

```ini
MICAR_DSN="pgsql:host=127.0.0.1;port=5432;dbname=micar"
MICAR_DB_USER="postgres"
MICAR_DB_PASSWORD="mật khẩu postgres đã đặt ở mục 5"
```

`.env` đã nằm trong `.gitignore`. Không commit file này và không gửi lên nhóm chat.

### 6.2. Tạo bảng và tài khoản quản trị

Setup không tạo sẵn tài khoản nào. Để có tài khoản Admin và Nhân viên, đặt biến môi trường trong cửa sổ PowerShell rồi chạy setup:

```powershell
$env:MICAR_ADMIN_EMAIL = "admin@micar.local"
$env:MICAR_ADMIN_PASSWORD = "mat-khau-it-nhat-12-ky-tu"
$env:MICAR_STAFF_EMAIL = "nhanvien@micar.local"
$env:MICAR_STAFF_PASSWORD = "mat-khau-khac-12-ky-tu"
php backend/database/setup.php
```

Chạy đúng sẽ in `Database ready.`

- Mật khẩu phải có **ít nhất 12 ký tự**. Nếu ngắn hơn, setup vẫn in `Database ready.` nhưng **bỏ qua** tài khoản đó mà không báo gì, sau đó sẽ không đăng nhập được.
- Setup chạy lại nhiều lần được. Bảng và dữ liệu cũ được giữ; email đã có sẽ không bị tạo lại hay đổi mật khẩu.
- Sau mỗi lần `git pull`, chạy lại `php backend/database/setup.php` để cập nhật bảng mới (nếu có).
- Biến `$env:` chỉ sống trong cửa sổ PowerShell hiện tại, đóng cửa sổ là mất.
- Biến môi trường được ưu tiên hơn `.env`: nếu trong cửa sổ đang có `$env:MICAR_DSN` (ví dụ còn lại từ mục 9.2) thì setup và web sẽ dùng giá trị đó, sửa `.env` không có tác dụng. Khi nghi ngờ, mở cửa sổ PowerShell mới.
- Email đã có trong database thì setup giữ nguyên mật khẩu cũ. Muốn đổi mật khẩu, đăng nhập rồi đổi trong trang hồ sơ, hoặc nhờ Admin đặt lại trong mục **Tài khoản**.
- Muốn thêm nhân viên khác thì chạy lại setup với email mới, hoặc để người đó tự đăng ký rồi Admin đổi vai trò trong mục **Tài khoản**.

## 7. Chạy website

```powershell
php -S 127.0.0.1:8000 -t frontend
```

Để nguyên cửa sổ này trong lúc dùng web, nhấn `Ctrl+C` để dừng.

| Trang | Địa chỉ |
|---|---|
| Trang khách | http://127.0.0.1:8000/ |
| Đăng nhập, đăng ký | http://127.0.0.1:8000/login.html , `register.html` |
| Dashboard Admin và Nhân viên | http://127.0.0.1:8000/manage.html |
| Kiểm tra API | http://127.0.0.1:8000/api/index.php?action=bootstrap |

Trang kiểm tra API phải trả về JSON bắt đầu bằng `{"ok":true`. Các link cũ `staff.html`, `logistics.html` chỉ còn để chuyển hướng.

Đăng nhập từ trang chủ thì sau đó được đưa về trang chủ; mở `manage.html` để vào dashboard. Nếu mở `manage.html` khi chưa đăng nhập và bấm nút **Đăng nhập** ở đó, hệ thống đưa thẳng về dashboard. Admin thấy ba mục **Đơn thuê**, **Xe cho thuê**, **Tài khoản**. Nhân viên chỉ thấy **Công việc**.

## 8. Chạy thử một vòng demo

Database mới chỉ có ba địa điểm (Hà Nội, Đà Nẵng, TP. Hồ Chí Minh), chưa có xe. Nên dùng hai trình duyệt khác nhau (hoặc một cửa sổ thường và một cửa sổ ẩn danh) để vừa làm khách vừa làm nhân sự mà không phải đăng xuất liên tục.

1. **Admin thêm xe.** Đăng nhập Admin → `manage.html` → **Xe cho thuê** → **+ Thêm xe**. Điền tên, mã xe (ví dụ `vios-2023`), hãng, chủ xe, quận, địa chỉ, giá ngày và các phụ phí. Bấm **Tải ảnh xe từ thiết bị** để chọn ảnh, thấy dòng "Đã tải 1 ảnh. Lưu xe để áp dụng." thì bấm lưu.
2. **Khách đặt xe.** Cửa sổ khác → **Đăng ký** → chọn xe → chọn ngày giờ → **CHỌN THUÊ** → đồng ý điều khoản → đặt. Đơn được giữ 15 phút.
3. **Khách xác nhận QR demo.** Trang hiện mã QR và nút **Xác nhận đã chuyển khoản (demo)**. Bấm nút này, đơn chuyển sang Đã xác nhận và mở trang **Chi tiết trạng thái**. Đây là thanh toán mô phỏng: **không chuyển tiền thật** vào tài khoản trên mã QR.
4. **Admin phân công.** **Đơn thuê** → **Xem và phân công** → chọn nhân viên → **Chỉ định nhân viên**. Lịch và địa chỉ lấy từ đơn, không phải nhập lại.
5. **Nhân viên giao xe.** Đăng nhập Nhân viên → `manage.html` → mở công việc → **Bắt đầu giao xe** → điền số km, nhiên liệu, tình trạng, phụ kiện, hư hỏng, chọn ít nhất một ảnh → **Gửi biên bản cho khách xác nhận**.
6. **Khách nhận xe.** **Đơn của tôi** → **Chi tiết trạng thái** → xem biên bản → **Xác nhận nhận xe**. Thanh tiến độ chuyển tới **Đang thuê**.
7. **Trả xe và kết thúc.** Khách đề nghị trả xe ở cùng trang trạng thái; Admin phân công nhận trả; nhân viên lập biên bản trả; khách xác nhận. Nếu trả tại cửa hàng, bước xe về cửa hàng được ghi nhận luôn. Nếu nhân viên nhận xe tận nơi, nhân viên phải bấm thêm **Xác nhận xe đã về cửa hàng** khi đưa xe về; thiếu bước này đơn không hoàn thành. Nhân viên bấm **Đã thu khoản còn lại** khi đã thu tiền. Đơn tự hoàn thành khi xe đã về cửa hàng và đã thu đủ. Chi tiết từng bước ở `doct/Luong-demo-tinh-gon.md`, mục 3.

Tự phân công: đơn chưa có nhân viên sau 60 phút **kể từ lúc tạo đơn** sẽ được gán cho một nhân viên đang hoạt động, không trùng lịch và không phải chính khách. Không có ai phù hợp thì đơn tiếp tục chờ. Khi chạy local, mỗi lần trang trạng thái hoặc dashboard tải tiến độ, hệ thống tự thử phân công. Muốn chạy tay thì dùng `php backend/dispatch.php`. Trên VPS việc này do cron chạy mỗi phút (`deploy/micar-dispatch.cron`), máy cá nhân không cần cài cron.

## 9. Chạy kiểm thử

### 9.1. Unit test

Không cần database:

```powershell
php backend/tests/unit.php
```

Dòng cuối phải là `RESULT passed=75 failed=0`.

### 9.2. Kiểm thử luồng demo (demo_flow.py)

Bài này tạo dữ liệu thử và tự kiểm tra rằng nó không chạy trên cổng 5432, nên cần một PostgreSQL **riêng** ở cổng khác (mặc định 55439) và web chạy ở cổng 8098. Trên Windows làm như sau, mỗi khối lệnh một cửa sổ PowerShell.

Cửa sổ 1, tạo một PostgreSQL thử trong thư mục tạm (chỉ làm một lần):

```powershell
$pg = "C:\Program Files\PostgreSQL\18\bin"
& "$pg\initdb.exe" -D "$env:TEMP\micar-pgtest" -U micar -A trust -E UTF8 --locale=C
& "$pg\pg_ctl.exe" -D "$env:TEMP\micar-pgtest" -o "-p 55439 -c listen_addresses=127.0.0.1" -l "$env:TEMP\micar-pgtest.log" start
& "$pg\createdb.exe" -h 127.0.0.1 -p 55439 -U micar micar_test
$env:MICAR_DSN = "pgsql:host=127.0.0.1;port=55439;dbname=micar_test"
$env:MICAR_DB_USER = "micar"
php backend/database/setup.php
php -S 127.0.0.1:8098 -t frontend
```

Cửa sổ 2, chạy kiểm thử:

```powershell
$env:Path = "C:\Program Files\PostgreSQL\18\bin;" + $env:Path
$env:MICAR_TEST_PG_HOST = "127.0.0.1"
$env:MICAR_TEST_DATABASE = "micar_test"
$env:PGUSER = "micar"
$env:PYTHONUTF8 = "1"
python backend/tests/demo_flow.py
```

Trước khi chạy, kiểm hai điều: cổng 8098 phải là web của cửa sổ 1 (không có MiCar nào khác đang chạy ở 8098), và web đó phải trỏ đúng database `micar_test` mà script kiểm tra. Nếu dùng cổng PostgreSQL khác 55439 thì đặt thêm `$env:MICAR_TEST_PG_PORT` ở cửa sổ 2 cho khớp với `MICAR_DSN` ở cửa sổ 1. Script từ chối chạy nếu cổng là 5432 hoặc URL không phải `http://127.0.0.1:8098`.

Kết quả đúng là 7 dòng `PASS FLOW-01` … `PASS FLOW-07`. Thiếu `PYTHONUTF8=1` thì Python trên Windows báo `UnicodeDecodeError` khi đọc tệp tiếng Việt.

Dọn sau khi xong: `Ctrl+C` ở cửa sổ 1, rồi

```powershell
& "C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe" -D "$env:TEMP\micar-pgtest" stop
Remove-Item -Recurse "$env:TEMP\micar-pgtest"
```

Các bài cũ (`integration.py`, `vr6.py`, `concurrency.py`…) và các bài trình duyệt `browser-*.cjs` (cần Node.js và Playwright) xem ở `backend/README.md`, mục Kiểm thử tách biệt, và `doct/Unit-Test.md`. Không chạy bất kỳ bài nào trong số này trên database `micar` đang dùng.

## 10. Chạy trên Linux hoặc macOS

Ubuntu/Debian:

```sh
sudo apt install php8.4-cli php8.4-pgsql php8.4-mbstring postgresql
sudo -u postgres createdb micar
sudo -u postgres psql -c "ALTER USER postgres PASSWORD 'mat-khau-postgres'"
```

Lệnh cuối đặt mật khẩu cho `postgres` để PHP đăng nhập qua `127.0.0.1`; ghi mật khẩu này vào `MICAR_DB_PASSWORD`. Tên gói PHP tùy bản phân phối; nếu kho mặc định chưa có PHP 8.4, nhiều người dùng kho `ppa:ondrej/php` trên Ubuntu.

macOS dùng Homebrew:

```sh
brew install php postgresql@18
brew services start postgresql@18
createdb micar
```

Nếu báo không tìm thấy `createdb`, thêm thư mục `bin` của `postgresql@18` vào PATH theo hướng dẫn Homebrew in ra sau khi cài.

Sau đó làm như mục 6 và 7, chỉ đổi cú pháp lệnh:

```sh
cp .env.example .env
export MICAR_ADMIN_EMAIL=admin@micar.local MICAR_ADMIN_PASSWORD='mat-khau-it-nhat-12-ky-tu'
export MICAR_STAFF_EMAIL=nhanvien@micar.local MICAR_STAFF_PASSWORD='mat-khau-khac-12-ky-tu'
php backend/database/setup.php
php -S 127.0.0.1:8000 -t frontend
```

Trên macOS cài bằng Homebrew, tài khoản PostgreSQL thường là tên người dùng máy; sửa `MICAR_DB_USER` (và mật khẩu nếu có) cho khớp. Kiểm thử tích hợp trên Linux/macOS làm theo `backend/README.md`.

## 11. Lỗi thường gặp

| Thông báo hoặc hiện tượng | Nguyên nhân | Cách xử lý |
|---|---|---|
| `Parse error: syntax error, unexpected token "->" in backend/app/vehicles.php on line 324` | Đang dùng PHP dưới 8.4 | Cài PHP 8.4 (mục 4), kiểm bằng `php -v` và `where.exe php` |
| `PDOException: could not find driver` | Chưa bật `pdo_pgsql` | Bỏ `;` ở `extension=pdo_pgsql` và `extension_dir = "ext"` trong `php.ini` |
| `connection to server at "127.0.0.1", port 5432 failed: Connection refused` | PostgreSQL chưa chạy hoặc sai cổng | `Get-Service postgresql*`, kiểm cổng trong `MICAR_DSN` |
| `password authentication failed for user "postgres"` | Sai mật khẩu trong `.env` | Sửa `MICAR_DB_PASSWORD` |
| `FATAL: database "micar" does not exist` | Chưa tạo database | Làm lại mục 5, bước 3 |
| Đăng nhập Admin báo sai mật khẩu | Lúc setup mật khẩu dưới 12 ký tự nên tài khoản không được tạo | Đặt mật khẩu dài hơn rồi chạy lại setup |
| Vào `manage.html` thấy "Vui lòng đăng nhập bằng tài khoản admin hoặc nhân viên" | Đang đăng nhập bằng tài khoản khách, hoặc phiên đã hết | Đăng xuất, đăng nhập lại bằng tài khoản Admin/Nhân viên |
| Tải ảnh báo lỗi dù ảnh dưới 5 MB | `upload_max_filesize` còn 2M | Sửa `php.ini` như mục 4, tắt rồi chạy lại `php -S` |
| Tải ảnh báo lỗi dù đã tăng `upload_max_filesize` | Tài khoản chạy PHP không có quyền ghi vào thư mục dự án | Để dự án trong thư mục của mình (ví dụ `D:\` hoặc `Documents`), không để trong `C:\Program Files` |
| Trang mất định dạng, không có mã QR | Máy không có Internet | Kết nối mạng rồi tải lại trang |
| Sửa code nhưng trang không đổi | Còn một cửa sổ `php -S` cũ cùng cổng. Trên máy kiểm thử Windows, chạy `php -S` lần hai trùng cổng không báo lỗi | Đóng các cửa sổ `php -S` cũ, hoặc chạy ở cổng khác như `127.0.0.1:8080` |

## 12. Dừng và dọn

- Dừng web: `Ctrl+C` trong cửa sổ đang chạy `php -S`.
- Làm lại từ đầu: xóa database `micar` trong pgAdmin, tạo lại, chạy lại mục 6.2.
- Ảnh người dùng tải lên không lên Git: ảnh xe ở `frontend/uploads/vehicles/`, ảnh biên bản ở `backend/storage/logistics-photos/` và `backend/storage/condition-photos/`, giấy tờ ở `backend/storage/documents/`. Khi làm lại từ đầu thì xóa các thư mục này. Không xóa cả `backend/storage/` vì trong đó có thể có `backups/` chứa bản sao lưu database.

Triển khai lên VPS của nhóm làm theo `deploy/README.md`, không theo tài liệu này.
