# Bộ kiểm thử MiCar

Tài liệu trình bày phạm vi bộ kiểm thử, môi trường, cách chạy và cách đọc kết
quả cho dự án **Công nghệ phần mềm**. Giới thiệu dự án và hướng dẫn chạy ứng
dụng nằm ở [README gốc](../README.md); yêu cầu/thiết kế nằm ở
[Tai_Lieu](../Tai_Lieu/YeuCauVaThietKe.md).

## 1. Phân loại và phạm vi

| Loại         | Công cụ                    | Mục tiêu                                                                               | Cần database/web server?                     |
| ------------ | -------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------- |
| Unit test    | PHP CLI, assertion tự viết | Kiểm tra độc lập các hàm quy tắc nghiệp vụ trong `rules.php` và `logistics-rules.php`. | Không                                        |
| API/tích hợp | Python, HTTP, `psql`       | Kiểm tra API, phân quyền, dữ liệu, transaction, chống gửi lặp và thao tác đồng thời.   | Có, môi trường riêng                         |
| Giao diện    | Node.js + Playwright       | Kiểm tra tương tác thật trên trình duyệt, thông báo lỗi, tiến độ, biên bản và bản in.  | Phần lớn có; một số bài dùng dữ liệu giả lập |

Tên thư mục `Unit_Test` là nơi tập hợp bộ kiểm thử theo yêu cầu bàn giao;
**không gọi tất cả script API/giao diện là unit test**. Bộ unit không dùng
PHPUnit. Các bài API có thể kiểm tra/chỉnh trực tiếp fixture trong database
riêng; không phải mọi ca đều là kiểm thử hộp đen thuần túy.

## 2. Danh mục file

### 2.1. Unit test

`DonViQuyTacNghiepVu.php`: 130 phép kiểm tra về giá, voucher, giữ chỗ 30%, hoàn
tiền, trạng thái, dữ liệu biên bản, tài khoản, tổng kết tiền, ngày thuê 24 giờ,
thời gian phục vụ, km và nhiên liệu. Có ca cho điều khoản cũ để bảo đảm tương
thích; không dùng ca cũ để thay quy tắc v2.

### 2.2. Chín bộ API chính — thứ tự trong bộ chạy tổng hợp

| Thứ tự | File                        | Nội dung                                                                                                                                                                    |
| ------ | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1      | `ApiNghiepVuGiaoNhanVR6.py` | 13 nhóm VR6 nền: toàn vẹn, quyền, ảnh/biên bản, xác nhận, nhận lại/về cửa hàng, đồng thời và ràng buộc database. Có fixture tương thích hợp đồng VR6 trước khi tinh gọn UI. |
| 2      | `ApiLuongGiaoNhan.py`       | 7 nhóm luồng tinh gọn: QR, phân công 59/60 phút, biên bản, nhận/trả, tất toán, hết hạn và thao tác lặp.                                                                     |
| 3      | `ApiPhanLoaiXe.py`          | 1 nhóm phân loại ô tô/xe máy, thêm/sửa và báo giá/đặt xe.                                                                                                                   |
| 4      | `ApiNgoaiLeGiaoNhan.py`     | 9 nhóm hủy/hoàn, sửa/rút đề nghị, đổi lịch, thất bại/thử lại, nhân viên bận và cạnh tranh thao tác.                                                                         |
| 5      | `ApiDatXeVaPhuPhi.py`       | 4 nhóm hết hạn, voucher, vượt km/giờ, vệ sinh/hư hỏng, khách xác nhận phí, thanh toán và điều khoản theo phiên bản.                                                         |
| 6      | `ApiDieuKienGiaoNhan.py`    | 4 nhóm thời điểm, xe quá hạn/lịch thu hồi dự kiến, địa chỉ trả, tình trạng sau trả và danh tính người tiếp nhận.                                                            |
| 7      | `ApiChucNangCoBan.py`       | 3 nhóm dữ liệu tài khoản, lỗi tiếng Việt/lịch trống, tổng tiền và quyền riêng tư.                                                                                           |
| 8      | `ApiChinhSachThueV2.py`     | 2 nhóm ô tô/xe máy: thuê 26 giờ, cấm giờ tận nơi, nhiên liệu, trả trễ và tất toán.                                                                                          |
| 9      | `ApiHopDongVaTaiAnh.py`     | 4 nhóm quy ước HTTP/JSON/CSRF và schema 15 bảng, quyền và biên ảnh 5 MiB, khoản cọc 30% và chứng cứ đã khóa.                                                                |

Chín bộ API chính có **47 nhóm kết quả**. Mỗi nhóm có thể chứa nhiều phép kiểm
tra; số nhóm không phải tỷ lệ bao phủ mã nguồn.

### 2.3. Giao diện hiện hành

| File                             | Nội dung / phụ thuộc                                                                                   |
| -------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `GiaoDienThaoTacTaiKhoan.cjs`    | Tài khoản, giấy tờ, vai trò, đặt lại mật khẩu, lỗi mạng và gửi lặp.                                    |
| `GiaoDienChucNangCoBan.cjs`      | Chuyển hướng vai trò, dữ liệu hồ sơ, lịch xe, tổng tiền và in PDF.                                     |
| `GiaoDienLuongGiaoNhan.cjs`      | Ba vai trò, gửi biên bản/ảnh, khách xác nhận, thu hồi và kết thúc. Cần fixture xe `vios-2023`.         |
| `GiaoDienNgoaiLeGiaoNhan.cjs`    | Hủy/đổi lịch, biên bản, trả xe, ngoại lệ và thu khoản còn lại.                                         |
| `GiaoDienDieuKienGiaoNhan.cjs`   | Nhãn phân công, giờ giao, địa chỉ theo hình thức, thu hồi và người tiếp nhận.                          |
| `GiaoDienChinhSachThueV2.cjs`    | Giá 26 giờ, giờ cấm, nhiên liệu 80→40, khách xác nhận, tất toán và bản in; chạy ở 390/1440 px.         |
| `GiaoDienDatXeVaPhuPhi.cjs`      | Ưu đãi, voucher, xác nhận lại giá, chính sách và phân trang.                                           |
| `GiaoDienPhanLoaiXe.cjs`         | Bộ lọc/nhãn xe máy; chạy `ApiPhanLoaiXe.py` trước để tạo file fixture `/tmp/micar-vehicle-types.json`. |
| `GiaoDienTienDoDonCu.cjs`        | Giả lập đơn cũ để kiểm tra tiến độ và ảnh; không ghi database.                                         |
| `GiaoDienTuongThichDuLieuCu.cjs` | Hoàn tất đơn cũ, dùng fixture lịch sử trong database riêng.                                            |
| `GiaoDienKhungTrang.cjs`         | Rà các trang và lỗi JavaScript.                                                                        |

Các file `ApiTichHopHeThong.py`, `ApiHoiQuyNghiepVu.py`, `ApiXuLyDongThoi.py`,
`ApiAnhTinhTrangXe.py`, `ApiNoiDungVaQuanLyXe.py`, `ApiThanhToanVaBienBan.py` là
bộ tích hợp/hồi quy bổ sung, có phần mô phỏng dữ liệu trước nâng cấp. Nhiều file
import `ApiTichHopHeThong`, nên chỉ import cũng có thể tạo dữ liệu. Bộ chạy tổng
hợp chạy lại cả sáu file trên trong môi trường sạch cho từng file. Một số nhóm
chung được chạy lại qua import, nên không cộng số dòng PASS thành số yêu cầu độc
lập.

### 2.4. Dữ liệu, helper và bài lịch sử

- `DuLieuKiemThu.json`: fixture xe, chỉ được test đọc; setup ứng dụng không nhập
  file này. Tên người là minh họa, thông tin xe/địa chỉ trình bày tự nhiên;
  email dùng `example.com`, định danh có hậu tố riêng để chạy lặp.
- `HoTroThietLapThoiGian.py`: điều chỉnh thời gian của đúng task fixture trên
  localhost:8098, database `micar`, PostgreSQL local cổng khác 5432. Chế độ
  `--historical` tạo điều khoản tương thích cũ cho test, không phải tính năng bỏ
  qua kiểm tra của ứng dụng.
- Sáu file `LichSuGiaoDienLuongThueXe.cjs`, `LichSuGiaoDienGiaoNhanVR6.cjs`,
  `LichSuGiaoDienThanhToan.cjs`, `LichSuGiaoDienXacNhanGia.cjs`,
  `LichSuGiaoDienAnhTinhTrangXe.cjs`, `LichSuGiaoDienLuuGiayTo.cjs` giữ để tham
  khảo lịch sử, in `SKIP` và không thực hiện luồng cũ.

## 3. Chạy nhanh unit test

Tại thư mục gốc dự án, cần PHP nhưng không cần `.env`, PostgreSQL hoặc server
web:

```sh
php Unit_Test/DonViQuyTacNghiepVu.php
```

Kết quả mong đợi:

```text
PASS UT-...
RESULT passed=136 failed=0
```

Số 136 là số phép kiểm tra tại thời điểm tài liệu này. Khi thêm test, số lượng
có thể thay đổi; phải xem `failed=0` và mã thoát, không chỉ so số lượng. Khi
lỗi, script trả mã thoát khác 0. Có thể chạy phần unit trên macOS/Linux/Windows
nếu PHP CLI được cài đúng.

### 3.1. Chạy tự động toàn bộ — khuyến nghị khi bàn giao

`ChayToanBo.py` tạo **bản sao mã nguồn, database và thư mục ảnh/giấy tờ riêng**
trong thư mục tạm. Mỗi suite bắt đầu từ database mới; các bài tạo phiên đăng
nhập riêng. Script không đọc `.env` gốc và không kết nối database vận hành; khi
xong sẽ dừng cluster và dọn thư mục tạm.

Cài các công cụ ở mục 4 và Playwright ở mục 6 trước. Không cần tự tạo database
hoặc chạy PHP thủ công theo mục 4–5 khi dùng cách tự động này. Cổng 8098 và
55441 phải trống; chỉ dừng đúng server test đang chiếm cổng, không dừng dịch vụ
dự án khác. Chạy bằng user thường trên macOS/Linux hoặc WSL:

```sh
export NODE_PATH=/tmp/micar-cnpm-browser/node_modules
python3 Unit_Test/ChayToanBo.py
```

Script chạy **1 bộ unit (130 phép kiểm tra), 15 suite API/tích hợp và 11 suite
trình duyệt**, tổng 27 suite. Có thể chọn phạm vi để tìm lỗi:

```sh
python3 Unit_Test/ChayToanBo.py --api-only
python3 Unit_Test/ChayToanBo.py --only GiaoDienDieuKienGiaoNhan ApiHopDongVaTaiAnh
```

Mỗi lần chạy ghi log và báo cáo JSON vào `Unit_Test/output/`; thư mục này được
bỏ qua trong Git. Kết quả tổng cuối có số suite đạt/lỗi; một suite lỗi làm lệnh
trả mã thoát khác 0. Cổng PostgreSQL tạm mặc định 55441, có thể đổi qua
`--pg-port`; script từ chối 5432 và 55439 để không chiếm database chính hoặc môi
trường test thủ công.

Các phần tiếp theo là cách chạy từng bài **thủ công**, phục vụ học và đối chiếu.
Khi chạy giao diện bằng runner, fixture cần thiết được chuẩn bị tự động, gồm cả
bài phân loại xe.

## 4. Chuẩn bị môi trường API/giao diện riêng

Các script tạo tài khoản, xe, đơn, ảnh và có chỉnh fixture qua SQL. **Không chạy
vào database local đang sử dụng hoặc VPS.** Các helper và một số bài hiện dùng
socket `/tmp` và lệnh Unix; hướng dẫn dưới áp dụng macOS/Linux, Windows nên dùng
WSL. Không khẳng định toàn bộ suite hỗ trợ Windows native.

Cần PHP 8.4 trở lên với `pdo_pgsql`, `mbstring`, `fileinfo`; Python 3;
PostgreSQL cùng `initdb`, `pg_ctl`, `createdb`, `dropdb`, `psql` trong PATH.
Node.js/npm chỉ cần cho trình duyệt. Nếu PostgreSQL được cài theo phiên bản
riêng, thêm thư mục `bin` đúng vào PATH trước.

### 4.1. Tạo PostgreSQL riêng (lần đầu)

Chạy bằng user thường, không dùng root; các cổng 55439/8098 phải trống. Nếu đã
có môi trường test đúng cấu hình này, dùng lại, không khởi tạo hoặc xóa dữ liệu
tùy tiện.

```sh
initdb -D /tmp/micar-cnpm-pg -A trust --encoding=UTF8
pg_ctl -D /tmp/micar-cnpm-pg -l /tmp/micar-cnpm-pg.log -o "-h 127.0.0.1 -p 55439 -k /tmp" start
createdb -h /tmp -p 55439 -U "$USER" micar
```

Cluster này chỉ nghe loopback/socket local, dùng trust cho môi trường test
riêng. User tạo cluster là superuser local: một số ca cần quyền này để mô phỏng
dữ liệu lịch sử và kiểm tra trigger. Không dùng cấu hình trust này cho VPS.

### 4.2. Terminal A — schema và PHP

Tại thư mục gốc, khai báo biến để không đọc nhầm kết nối chính từ `.env`:

```sh
export MICAR_DSN='pgsql:host=/tmp;port=55439;dbname=micar'
export MICAR_DB_USER="$USER"
export MICAR_DB_PASSWORD=''
export MICAR_ADMIN_EMAIL='admin@example.com'
export MICAR_ADMIN_PASSWORD='MicarLocal2026!'
php backend/database/setup.php
PHP_CLI_SERVER_WORKERS=4 php -d upload_max_filesize=6M -d post_max_size=16M -S 127.0.0.1:8098 -t frontend
```

Tài khoản/mật khẩu trên là ví dụ dành riêng cho database mới này. Nếu dùng
cluster đã có tài khoản, dùng mật khẩu đã tạo; setup không đặt lại mật khẩu tài
khoản đã tồn tại. Nhiều worker cần thiết cho ca gửi đồng thời.

### 4.3. Terminal B — biến cho test

Mở terminal khác tại thư mục gốc:

```sh
export MICAR_TEST_URL='http://127.0.0.1:8098'
export MICAR_TEST_PG_HOST='/tmp'
export MICAR_TEST_PG_PORT='55439'
export MICAR_TEST_DATABASE='micar'
export PGUSER="$USER"
export MICAR_TEST_ADMIN_EMAIL='admin@example.com'
export MICAR_TEST_ADMIN_PASSWORD='MicarLocal2026!'
```

Nếu các ví dụ thay user/password ở Terminal A, phải đổi biến test tương ứng.
`.env` không thay thế toàn bộ các biến `MICAR_TEST_*` hoặc biến `PGUSER` mà
`psql` cần.

## 5. Chạy API và đọc kết quả

Tại Terminal B, tạo xe fixture trước khi chạy các bài cần mã `vios-2023`. Lệnh
chỉ thêm khi chưa có, dành riêng cho database test ở mục 4:

```sh
python3 - <<'PY'
import json, os, subprocess
from pathlib import Path
value = json.loads(Path('Unit_Test/DuLieuKiemThu.json').read_text())
encoded = json.dumps(value).replace("'", "''")
statement = "INSERT INTO vehicles(id,data) VALUES('vios-2023','" + encoded + "'::jsonb) ON CONFLICT(id) DO NOTHING;"
subprocess.run(['psql', '-w', '-h', '/tmp', '-p', '55439', '-U', os.environ['PGUSER'], '-d', 'micar', '-v', 'ON_ERROR_STOP=1', '-c', statement], check=True)
PY
```

Sau đó chạy **tuần tự**, dừng khi có lỗi:

```sh
python3 Unit_Test/ApiNghiepVuGiaoNhanVR6.py &&
python3 Unit_Test/ApiLuongGiaoNhan.py &&
python3 Unit_Test/ApiPhanLoaiXe.py &&
python3 Unit_Test/ApiNgoaiLeGiaoNhan.py &&
python3 Unit_Test/ApiDatXeVaPhuPhi.py &&
python3 Unit_Test/ApiDieuKienGiaoNhan.py &&
python3 Unit_Test/ApiChucNangCoBan.py &&
python3 Unit_Test/ApiChinhSachThueV2.py &&
python3 Unit_Test/ApiHopDongVaTaiAnh.py
```

Mỗi nhóm thành công in `PASS`; assertion/HTTP/SQL lỗi làm script dừng với
traceback và mã thoát khác 0. API test so cả dữ liệu và tác dụng phụ, không chỉ
xem HTTP 200.

Các bài chạy trực tiếp có thể giữ dữ liệu sau khi kết thúc; một số dùng SĐT hoặc
mã xe cố định nên chạy lặp trên database cũ có thể bị trùng dữ liệu. Khi cần
chạy lại toàn bộ, ưu tiên `ChayToanBo.py` để tự tạo môi trường sạch cho từng
bài.

Không chạy song song các suite trên cùng database: ca tự phân công có thể gán cả
task fixture của bài khác. Chỉ các tình huống đồng thời được chính suite điều
phối mới được tính là kiểm thử cạnh tranh thao tác có kiểm soát.

## 6. Cài và chạy Playwright

Cài gói vào thư mục riêng ngoài repository để không thêm `node_modules` vào mã
bàn giao:

```sh
npm install --prefix /tmp/micar-cnpm-browser playwright@1.66.1
node /tmp/micar-cnpm-browser/node_modules/playwright/cli.js install chromium
export NODE_PATH=/tmp/micar-cnpm-browser/node_modules
```

Trên Linux có thể cần cài thư viện hệ thống cho Chromium theo thông báo của
Playwright. Các bài trình duyệt sử dụng biến môi trường tại Terminal B. Khi dùng
Chrome đã cài thay vì Chromium của Playwright, khai báo `MICAR_TEST_CHROME` là
đường dẫn executable phù hợp; không sao chép đường dẫn máy khác.

Hai bài hiện hành để kiểm tra chức năng nền và điều khoản mới:

```sh
node Unit_Test/GiaoDienChucNangCoBan.cjs &&
node Unit_Test/GiaoDienChinhSachThueV2.cjs
```

Kiểm tra luồng giao nhận ba vai trò (chuẩn bị fixture `vios-2023` như mục 5):

```sh
node Unit_Test/GiaoDienLuongGiaoNhan.cjs
```

Chạy từng bài khác theo bảng ở mục 2, không dùng glob chạy mọi file rồi coi
`SKIP` là đạt. Bài phân loại cần file `/tmp/micar-vehicle-types.json` do API
tương ứng tạo. Một số bài cũ dùng tài khoản mặc định nếu thiếu biến; nên luôn
khai báo tài khoản riêng theo mục 4.

`MICAR_TEST_TAILWIND` là tùy chọn trỏ tới một bản JavaScript Tailwind đã tải hợp
lệ để test phục vụ thay CDN. Nếu không khai báo thì cần Internet; biến này không
cung cấp ảnh hoặc dịch vụ QR ngoại tuyến.

## 7. Kết quả, bằng chứng và giới hạn

Kết quả cuối cùng của đợt nghiệm thu được lưu trong
[KetQuaKiemThu.json](KetQuaKiemThu.json) và
[NhatKyKiemThu.txt](NhatKyKiemThu.txt). Hai file này là minh chứng cố định của
đợt nghiệm thu ngày 22/12/2026. Khi chạy lại, runner tạo kết quả mới tại
`Unit_Test/output/KetQuaKiemThu.json` và các log cùng thư mục; không tự ghi đè
hai file minh chứng đã bàn giao.

| Phạm vi                   | Kết quả đã ghi nhận                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------- |
| `DonViQuyTacNghiepVu.php` | 130 phép kiểm tra đạt, 0 lỗi                                                                         |
| 15 suite API/tích hợp     | Mỗi suite đạt trên database riêng; bao gồm chín suite chính và sáu suite hồi quy                     |
| 11 suite giao diện        | Đều đạt; 10 bài dùng server/database test, một bài giả lập API để kiểm tra đơn cũ không ghi database |
| Sáu bài `LichSu*.cjs`     | Đã kiểm tra trả `SKIP`; không tính vào 27 suite đạt                                                  |

Môi trường đã thực chạy: PHP 8.5.10, PostgreSQL 18.6 (Homebrew), Python 3.14.6,
Playwright 1.66.1 và Google Chrome headless trên macOS. Cấu hình CI nhắm PHP
8.4/PostgreSQL 16; chưa lấy kết quả local làm chứng cứ đã chạy hai phiên bản
này.

Kết quả này không suy thành coverage 100%, kiểm toán bảo mật hoặc thử tải
production. Một số trường hợp đồng thời đã được test, nhưng không phải đo sức
chịu tải website. CI đã cấu hình cùng bộ chạy tổng hợp và lưu artifact, song kết
quả CI trên GitHub phải được xem theo từng lần push; kết quả local không thay
thế một lần CI đã chạy.

Ảnh/PDF được nhiều script ghi vào `/tmp`; cache Python và `Unit_Test/output/`
không đưa lên Git. Có thể tạo bằng chứng mới khi chạy lại:

```sh
mkdir -p Unit_Test/output
php Unit_Test/DonViQuyTacNghiepVu.php > Unit_Test/output/KetQuaDonVi.log
```

Ghi kèm ngày, commit/môi trường, lệnh chạy và mã thoát. Với Bash, `echo $?` ngay
sau lệnh lấy mã thoát. Không đính kèm ảnh/log có mật khẩu, giấy tờ hoặc dữ liệu
người dùng thật. Log cũ đã dọn không được xem là bằng chứng mới.

## 8. Dừng môi trường và xử lý lỗi

Dừng PHP bằng Ctrl+C tại Terminal A; nếu cluster ở mục 4 chỉ phục vụ test này,
dừng bằng:

```sh
pg_ctl -D /tmp/micar-cnpm-pg stop
```

Không tự xóa database hoặc cluster để sửa một ca thất bại. Test tạo dữ liệu và
có thể để lại fixture sau lỗi; khi cần môi trường sạch, tạo lại một môi trường
riêng theo quy trình, không dọn database vận hành.

| Lỗi                                          | Kiểm tra                                                                               |
| -------------------------------------------- | -------------------------------------------------------------------------------------- |
| `Connection refused` khi chạy thủ công       | PHP 8098 và PostgreSQL 55439 đang chạy; đúng host/socket.                              |
| Runner báo cổng đã được dùng                 | Runner cần cổng 8098 và 55441 trống; dừng đúng server test thủ công trước khi chạy.    |
| HTTP 401 khi trình duyệt đăng nhập admin     | Email/password ở biến test khớp tài khoản local; setup không ghi đè mật khẩu cũ.       |
| `psql`/`initdb`/`dropdb` không tìm thấy      | PATH chứa đầy đủ bộ công cụ PostgreSQL đúng phiên bản.                                 |
| Nhân viên không trống khi chạy nhiều suite   | Chạy tuần tự; không để bài tự phân công chạy song song.                                |
| `Cannot find module playwright`              | Cài đúng thư mục và export `NODE_PATH`.                                                |
| Chromium executable không có                 | Cài Chromium hoặc cấu hình `MICAR_TEST_CHROME` hợp lệ.                                 |
| Bị từ chối do thời gian hoặc dữ liệu lịch sử | Kiểm tra đúng suite/helper và điều khoản fixture; không bỏ kiểm tra trong mã ứng dụng. |

## 9. Quy ước đọc tài liệu

Một “suite” là một bộ kiểm thử được runner gọi; một “nhóm kết quả” là dòng
`PASS` do script API hoặc giao diện in ra, có thể gồm nhiều assertion. Giới hạn
ảnh hiển thị là 5 MB; mã kiểm tra theo 5 × 1024 × 1024 byte (5 MiB). Mỗi lần
dùng `--only` hoặc `--api-only`, báo cáo trong `output/` chỉ mô tả phạm vi đã
chọn và vẫn gồm bộ unit; không coi đó là kết quả chạy đủ 27 bộ.

`ApiHopDongVaTaiAnh.py` có thêm HTTP-04: kiểm tra đúng 15 bảng, tạo ba bảng cũ
trong fixture, chạy migration hai lần, kiểm tra user không đổi và các API đã bỏ
trả 404. Không dùng test này trên database vận hành.

Cập nhật giao xe sớm: bộ unit hiện có 136 phép kiểm tra, gồm biên giao sớm hai giờ, trước biên, nhận trả sớm tại cửa hàng và giữ lịch thu hồi tận nơi. Minh chứng toàn bộ cũ ghi 130 phép kiểm tra là của phiên bản trước thay đổi này; ca bổ sung được chạy lại và CI kiểm chứng theo commit triển khai.

Kiểm tra nhận trả sớm tại cửa hàng: `ApiDieuKienGiaoNhan.py` và `GiaoDienDieuKienGiaoNhan.cjs` thực hiện bắt đầu, lập biên bản và khách xác nhận trước lịch trả, giữ nguyên tiền thuê, không phát sinh phí trễ, chặn khách tự bắt đầu công việc. API vẫn kiểm tra chặn bắt đầu sớm khi thu hồi tận nơi.
