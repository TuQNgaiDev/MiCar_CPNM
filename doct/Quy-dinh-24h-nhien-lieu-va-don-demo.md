# Quy định mới và dọn đơn demo — 22/12/2026

## Đã chốt

- Khách xác nhận đã chuyển khoản được hệ thống ghi nhận đã nhận tiền giữ chỗ và xác nhận đơn. Không tích hợp đối soát ngân hàng tự động; Admin vẫn hỗ trợ đặt lại mật khẩu.
- Ngày thuê bằng 24 giờ. Tối thiểu 1 ngày; phần thời gian sau đủ ngày lấy giờ tròn, 100.000đ/giờ, bỏ phút lẻ. Thuê 26 giờ = 1 ngày theo giá xe + 200.000đ; 50 giờ = 2 ngày + 200.000đ. Thuê dưới 24 giờ tính tối thiểu 1 ngày.
- Trả trễ cũng tách đủ 24 giờ thành ngày theo đơn giá xe đã lưu, rồi tính giờ tròn còn lại. Không còn miễn 2 giờ cho đơn mới. Giá xe thay đổi về sau không sửa giá đã chốt trong đơn.
- Nhiên liệu hụt so với biên bản giao >30 điểm phần trăm: tính toàn bộ phần hụt. Ô tô 20.000đ/điểm %, xe máy 10.000đ/điểm %. Giao 80%, nhận 40%: ô tô 800.000đ, xe máy 400.000đ. Hụt đúng 30 điểm % miễn. Không phí khi mức trả cao hơn mức giao.
- Không giao hoặc nhận tận nơi từ 22:00 đến trước 05:00, theo giờ Việt Nam. 05:00 được phép, 22:00 không được phép. Áp dụng lúc đặt và đề nghị/duyệt lịch trả, bắt đầu/gửi biên bản; giao nhận tại cửa hàng không giới hạn này.
- Giữ nguyên phí vệ sinh 200.000đ nếu bẩn, phí thiệt hại có mô tả/ảnh và khách xác nhận; km theo hạn mức đã chốt. Phụ phí phiên bản 2 không hồi tố đơn cũ.

## Dữ liệu VPS

Theo yêu cầu cuối cùng: sao lưu database trước khi xóa, giữ nguyên local. Giữ users, vehicles, promotions, site_content, ảnh xe và giấy tờ user. Xóa đơn, thanh toán, yêu cầu trả, biên bản/ảnh giao nhận, lịch sử, đánh giá/liên hệ demo và lịch sử nhận việc cũ. Không tự thay tình trạng/giá/thông tin xe hay user.

Sao lưu trước khi dọn: `/var/www/MiCar_CNPM/shared/backups/before-demo-reset-20261222-022500.dump`; ảnh biên bản: cùng tên `-evidence.tar.gz`. Có kiểm tra pg_restore --list. Ngoài ra quy trình triển khai tự động vẫn sao lưu trước mỗi release. Thực tế dọn sẽ kiểm tra hash dữ liệu user/xe/ưu đãi/cấu hình và ảnh/giấy tờ được giữ, đồng thời kiểm tra bảng đơn/biên bản/thanh toán về 0.

## Kiểm chứng

128 unit test; policy_v2.py và browser-policy-v2.cjs kiểm tra quy tắc mới; các bộ hồi quy giữ tương thích v1. Kiểm tra ghi dữ liệu chỉ trên PostgreSQL local riêng. VPS chỉ kiểm tra đọc sau triển khai và không tạo lại đơn thử sau khi dọn.
