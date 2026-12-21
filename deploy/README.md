# Triển khai MiCar trên VPS dùng chung

Website: https://micar.tuqngaidev.site — repository TuQNgaiDev/MiCar_CPNM, nhánh main.

## Nhóm làm việc

Mỗi người tạo nhánh, sửa và kiểm tra local, push lên GitHub rồi mở Pull Request vào main. Sau khi review và merge, workflow `.github/workflows/deploy.yml` chạy PHP lint, 52 unit test và kiểm tra cú pháp JS. Nếu đạt thì chuyển đúng mã commit sang VPS qua SSH. Có thể chạy lại bằng workflow_dispatch trong tab Actions. Hiện quy trình review là quy ước nhóm, chưa bật luật bắt buộc Pull Request.

Pipeline chưa chạy các integration/E2E cần database test. Trước khi merge thay đổi nghiệp vụ, chạy các bài trong doct/Unit-Test.md ở môi trường kiểm thử riêng.

## Cấu trúc độc lập

- User SSH/PHP: micar, không sudo; khóa Actions chỉ được gọi `/usr/local/bin/micar-deploy`, không shell hay forwarding.
- Mã từng bản: `/var/www/MiCar_CNPM/releases/`; `current` là symlink đổi nguyên tử sau kiểm thử/setup.
- `.env`, session, ảnh, giấy tờ, dump trước deploy: `/var/www/MiCar_CNPM/shared/`. Cập nhật code không ghi đè dữ liệu này.
- PostgreSQL: database/role micar_test, quyền riêng; không sao chép dữ liệu local hoặc SieuSubMxh.
- PHP riêng: micar-php.service, cấu hình /etc/micar/php-fpm.conf, socket /run/micar/php.sock, tối đa 4 worker.
- Nginx: sites-available/micar, log micar-access.log/micar-error.log; PHP log /var/log/micar/.
- GitHub secrets: MICAR_DEPLOY_KEY, MICAR_KNOWN_HOSTS; không nằm trong repository.

Server dùng chung Nginx/PostgreSQL và tài nguyên VPS. Quyền database thông thường và tiến trình được tách, không phải máy ảo/container riêng. Không dừng hay gỡ dịch vụ chung khi gỡ MiCar.

## Cập nhật database và quay lại bản trước

Mỗi deployment tạo pg_dump riêng trước khi chạy setup.php. Các thay đổi schema phải tương thích với bản trước và không xóa dữ liệu đang dùng. Setup chỉ xử lý schema được viết trong mã; không tự suy migration từ sửa giao diện.

Sau đổi current, pipeline kiểm tra API bootstrap qua đúng Host. Nếu lỗi thì tự trả current về bản trước; **không tự rollback schema/database**. Sau khi website chạy nhưng có lỗi chức năng, người quản lý có thể revert commit trên GitHub rồi push main. Với thay đổi dữ liệu phá hủy phải có kế hoạch khôi phục riêng, không phục hồi dump đè các giao dịch mới.

Bản code và dump được giữ để xử lý sự cố; quản trị viên cần định kỳ kiểm tra dung lượng, lưu bản sao ngoài VPS rồi dọn bản cũ. Ảnh và giấy tờ cần sao lưu cùng database. Không đưa giấy tờ thật lên môi trường test.

## Kiểm tra vận hành

```sh
systemctl status micar-php
nginx -t
curl --fail 'https://micar.tuqngaidev.site/api/index.php?action=bootstrap'
cat /var/www/MiCar_CNPM/current/REVISION
```

Các lệnh quản trị thực hiện bằng tài khoản quản trị VPS. Tài khoản web ban đầu tạo riêng bằng mật khẩu ngẫu nhiên, không dùng mật khẩu local trong bản public.

## Gỡ MiCar khi kết thúc

Sao lưu database, shared và ghi lại các tài nguyên trước khi xóa. Tắt workflow/xóa hai secrets trên GitHub và thu hồi khóa trong /home/micar/.ssh/authorized_keys. Sau đó:

1. Xóa riêng symlink /etc/nginx/sites-enabled/micar, kiểm tra nginx -t rồi reload Nginx.
2. Dừng/disable micar-php.service, xóa unit này, /etc/micar và /usr/local/bin/micar-deploy; systemctl daemon-reload.
3. Sau khi xác nhận bản sao lưu, xóa riêng database micar_test rồi role micar_test bằng tài khoản PostgreSQL quản trị.
4. Xóa /var/www/MiCar_CNPM, /var/log/micar và log Nginx micar-*; xóa user micar sau khi tiến trình đã dừng. Xóa riêng /etc/ssh/sshd_config.d/90-micar.conf, kiểm tra sshd -t rồi reload SSH.
5. Dùng certbot để xóa riêng chứng chỉ micar.tuqngaidev.site nếu không dùng nữa; xóa riêng bản ghi DNS micar.

Không xóa database, user, code, chứng chỉ của SieuSubMxh; không uninstall Nginx/PHP/PostgreSQL.

## Bằng chứng triển khai ban đầu — 20/12/2026

GitHub Actions run 50646450326 thành công ở lần chạy 2. Lần đầu tài khoản SSH bị khóa và đã được sửa bằng cách chỉ cho micar xác thực khóa công khai. HTTPS được cấp bằng Certbot, có lịch gia hạn tự động. Đăng nhập Admin/Nhân viên trên website thật đạt; trang chủ không tràn ngang ở 390px và 1440px. API bootstrap trả ok; website tuqngaidev.site trả HTTP 200 và các dịch vụ SieuSubMxh vẫn active sau triển khai. Các kiểm tra này không thay thế kiểm thử hồi quy khi nhóm bổ sung tính năng.

Frontend assets được thêm query phiên bản theo nội dung JS/CSS khi đóng gói. HTML được yêu cầu kiểm tra lại cache để các trang tải đúng phiên bản asset sau cập nhật.

## Nâng cấp VR6 21/12/2026

setup.php áp dụng cả schema.sql và logistics.sql trong một transaction. Thêm bảng/cột/trigger/view, không xóa dữ liệu hay tạo biên bản hồi tố. Pipeline kiểm tra VR6 trên PostgreSQL 16 riêng trước khi chuyển release. Các giao dịch giao nhận ngắn được tuần tự hóa bằng advisory lock để bảo vệ lịch và chứng cứ. Ảnh VR6 nằm trong shared/storage/logistics-photos và tiếp tục tồn tại qua release.

Trước khi rollback về code trước VR6, không phục vụ tiếp các đơn mới bằng quy trình cũ: bản cũ không hiểu biên bản và xác nhận VR6. Dừng nhận thao tác giao nhận, kiểm tra tương thích schema rồi ưu tiên sửa tiến lên. Chỉ phục hồi DB từ dump khi có kế hoạch bảo toàn giao dịch mới; không tự động rollback schema.

## Tác vụ tự phân công demo

Cài một lần `/etc/cron.d/micar-dispatch` theo deploy/micar-dispatch.cron, root sở hữu, mode 644. Cron chạy PHP bằng user micar mỗi phút và chỉ đụng dữ liệu MiCar; đường dẫn current theo release mới. Dùng flock -n chống chạy chồng; advisory lock trong DB tuần tự hóa phân công với thao tác Admin. Xem /var/log/micar/dispatch.log; lần không phân công không ghi dòng để tránh log dư. Không cần mở website để cron chạy.

Khi gỡ MiCar: xóa riêng /etc/cron.d/micar-dispatch trước khi xóa code/user/database. Không thay cron/scheduler của SieuSubMxh. Bản demo xác nhận khoản giữ chỗ/hợp đồng mô phỏng, không dùng như xác minh giao dịch thật.
