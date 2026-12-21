# MiCar — rà soát khoảng cách bằng unslop

Ngày 22/12/2026. Áp dụng chế độ tinh chỉnh theo [unslop của Damir Sokolovsky (@heydamir)](https://heydamir.design/unslop), CC BY 4.0. Hướng dẫn gốc: /Users/vtusdanang/.codex/skills/unslop/SKILL.md. Không sao chép hoặc thay thế nhận diện hệ thống.

## Phạm vi và hướng thực hiện

Chỉ tinh chỉnh các thành phần nhỏ. Giữ nguyên cấu trúc trang, thứ tự nội dung, cột bố cục, sidebar, header, hero, logo, ảnh, font, cỡ/chữ đậm, bảng màu, đường viền, hiệu ứng và nghiệp vụ. Những quy tắc unslop về thay màu, typography, hình ảnh, bố cục và chuyển động không được áp dụng vì ngoài yêu cầu.

- Sản phẩm: thuê xe và theo dõi giao nhận cho khách, nhân viên, admin.
- Tính cách: rõ việc, điềm tĩnh, dễ thao tác.
- Bối cảnh: nhận diện MiCar và ngôn ngữ giao nhận hiện có.
- Điểm nhấn: ảnh xe và tiến độ đơn hiện tại.
- Chi tiết nhất quán: nhịp khoảng cách giữa nhãn, giá trị và thao tác trong một nhóm.

## Audit và sửa theo từng lượt

### 1. Khoảng cách — có thay đổi

| Vị trí | Điểm chưa đều | Tinh chỉnh |
|---|---|---|
| Form cửa sổ xe, ưu đãi, tài khoản | Gap 18px; nhãn 7px; nút 39/44px so với ô 42–44px | Hàng 16px, cột 20px, nhãn 8px; nút/ô đơn dòng 40px; căn đáy trường cùng hàng |
| Form nhận việc/phân quyền/mật khẩu | Kích thước điều khiển trong cùng cửa sổ không đồng nhất | Cùng chiều cao 40px, giữ nguyên nội dung và phân nhóm |
| Nút đóng cửa sổ admin | Vùng bấm 30px | Vùng bấm 40×40px; giữ ký hiệu, màu; cân lại padding nội bộ đầu cửa sổ |
| Ô thông tin hồ sơ | Gap 22px, một số margin 25px chồng với khoảng cách nhóm | Gap 16×20px; bỏ margin cuối lưới trong nhóm giấy tờ; liên kết ảnh cách nhóm 16/12px |
| Phản hồi rỗng | Span ảnh xe, lỗi hồ sơ, thông báo voucher/QR vẫn tạo khoảng hở | Chỉ ẩn khi rỗng, có nội dung vẫn hiển thị đầy đủ |
| Voucher đặt xe | Điều khiển cao khoảng 44.4px, khác ô bên trên và voucher chi tiết xe | Input và nút áp dụng 40px; giữ nút đặt xe chính 48px |
| Form và ô thông tin giao nhận | Gap 14px, margin 18px; ô 42px so với nút 40px | Gap 16×20px, nhãn 8px, margin nội bộ 16px, ô đơn dòng 40px |
| Nhóm nút giao nhận | Gap 10px; phần tử cuối có margin mặc định cộng vào padding | Gap 8px, bỏ margin cuối dư trong nhóm; giữ padding/width của panel |
| Sao chép voucher, đặt lại lọc | Nút chữ desktop chỉ cao khoảng 21px | Vùng bấm 32px desktop, 40px điện thoại; giữ màu và kiểu nút chữ |
| Chip bộ lọc | Gap 6px; cao khoảng 35px | Gap 8px, min-height 36px desktop / 40px điện thoại |
| Cửa sổ ảnh xe | Nút Đóng khoảng 29px, khác nút trước/sau | Cùng min-height 40px, giữ ảnh và cơ chế xem ảnh |

### 2–9. Màu, icon, nội dung, typography, bố cục, chi tiết, hình ảnh, chuyển động

Giữ nguyên theo giới hạn người dùng. Lượt chi tiết chỉ mở rộng vùng bấm/căn hàng đã liệt kê; không đổi bán kính, icon, màu, chữ, hình ảnh hoặc hiệu ứng. Không tạo hình, không dựng video và không thêm thành phần trang.

## Kiểm tra

- Hai lượt ảnh trước/sau: trang chủ, danh sách xe, chi tiết xe, cửa sổ ảnh, đặt xe, hồ sơ, đổi mật khẩu, đơn của tôi, cửa sổ ưu đãi, cửa sổ xe, cửa sổ tài khoản và chi tiết công việc.
- Mỗi trạng thái đo tại 390/768/1440px: 36 đối chiếu. Chiều rộng/vị trí ngang của khung trang, màu chữ/nền và font không đổi; không phát hiện tràn ngang; không có lỗi JavaScript ở lượt kiểm tra.
- Kiểm tra diff CSS không có thay đổi màu/font/border/cột bố cục/position/transform. HTML chỉ cập nhật mã phiên bản CSS để trình duyệt nhận bản mới.
- Chạy lại browser-account-actions (5 nhóm), browser-rental-polish (3 nhóm) và browser-flow-exceptions (5 nhóm). Các bài có ghi dữ liệu chạy tại local với PostgreSQL kiểm thử riêng; VPS chỉ kiểm tra đọc và mở/đóng cửa sổ.
- Ảnh/metrics đối chiếu local nằm ở /tmp/micar-unslop; kết quả tóm tắt trong doct/kiem-thu/unslop-spacing.log. Không đưa dữ liệu hay tài khoản thử nghiệm lên VPS.

Phạm vi kiểm chứng gồm các trạng thái và kích thước trên, không khẳng định mọi trình duyệt và mọi dữ liệu đều đã được kiểm tra.
