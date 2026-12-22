# MiCar — Kịch bản demo và nghiệm thu

## 1. Mục đích và chuẩn bị

Tập trung vào luồng giao xe, thu hồi, đối chiếu và tất toán. Người đánh giá dùng
ba phiên trình duyệt riêng: **Admin**, **Nhân viên**, **Khách thuê**. Không ghi
mật khẩu thật vào tài liệu hoặc ảnh minh chứng.

Chuẩn bị một xe đang mở cho thuê, lịch trống, nhân viên hoạt động và không trùng
lịch. Ưu tiên đơn mới để dùng điều khoản hiện hành; không đổi hồ sơ/giá của đơn
cũ phục vụ trình diễn. Cài đặt theo [README gốc](../README.md); tự động kiểm tra
theo [README kiểm thử](../Unit_Test/README.md).

Muốn demo giao ngay thì chọn thời gian hợp lệ, tại cửa hàng nếu ngoài giờ
giao/nhận tận nơi. Không tắt kiểm tra thời gian của ứng dụng. Helper
`HoTroThietLapThoiGian.py` chỉ dùng cho fixture trong môi trường kiểm thử riêng,
không chạy trên VPS.

**Khoản giữ chỗ/cọc:** 30% tổng tiền đơn theo mức đã thống nhất. Đối chiếu số
tiền trong báo giá, QR và tổng kết; không coi nút xác nhận của khách là đối soát
ngân hàng.

## 2. Luồng thành công

| Bước | Vai trò / thao tác                                                                               | Kết quả cần quan sát                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| 1    | Khách chọn xe, lịch, hình thức nhận; xem giá, nhập voucher nếu có                                | Giá và lịch phù hợp; trường bắt buộc được kiểm tra.                                                        |
| 2    | Khách tạo đơn, xem QR, xác nhận đã chuyển khoản                                                  | Đơn được xác nhận theo cơ chế demo; không tạo nhiều khoản giữ chỗ khi bấm lặp. Chưa có đối soát ngân hàng. |
| 3    | Admin mở dashboard, phân công nhân viên                                                          | Lịch/địa chỉ lấy từ đơn; nhãn đã phân công; nhân viên thấy công việc tương ứng.                            |
| 4    | Nhân viên bắt đầu đúng lịch, nhập km/nhiên liệu/tình trạng/phụ kiện/hư hỏng và ảnh, gửi biên bản | Biên bản chờ khách; thao tác gửi ghi nhận phía nhân viên.                                                  |
| 5    | Khách mở Chi tiết trạng thái, xem ảnh và xác nhận nhận xe                                        | Giao xe thành công, tiến độ phản ánh đã nhận/đang thuê; khách khác không đọc được biên bản.                |
| 6    | Khách chọn ngày, giờ trả xe (có thể trả sớm) và hình thức                                                     | Ngày, giờ hiển thị ngay trong chi tiết đơn đang thuê; lịch được gửi điều phối duyệt, giữ nguyên tiền thuê. Tại cửa hàng dùng địa chỉ cửa hàng; tận nơi dùng địa chỉ khách.                        |
| 7    | Admin xử lý và phân công thu hồi; nhân viên thực hiện đúng lịch                                  | Khách thấy tiến độ; nhân viên nhận đúng địa chỉ, không bị gán trùng lịch.                                  |
| 8    | Nhân viên đối chiếu số km, nhiên liệu, ảnh; chọn rõ tình trạng sau trả; gửi biên bản/phí         | Có đối chiếu giao–trả; phí đúng điều khoản; xe cần kiểm tra/bảo dưỡng chưa mở cho thuê lại.                |
| 9    | Khách xác nhận biên bản trả; nhân viên ghi nhận khoản đã thu, xe về cửa hàng theo điều kiện      | Lịch sử phân biệt khách trả và người tiếp nhận; chỉ hoàn thành khi đủ điều kiện vật lý và tài chính.       |
| 10   | Mở/in tổng kết đơn                                                                               | Có tiền thuê, giữ chỗ, phụ phí được xác nhận, đã thu, còn lại và biên bản/ảnh theo quyền.                  |

## 3. Tình huống ngoại lệ cần trình bày

| Mã    | Tình huống                                                    | Kết quả mong đợi                                                                                                                          |
| ----- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| AT-01 | Tạo hai đơn trùng lịch trên một xe                            | Đơn xung đột bị chặn; lịch nối tiếp đúng biên được xét đúng.                                                                              |
| AT-02 | Đơn chờ quá 15 phút rồi xác nhận QR                           | Không khôi phục giữ chỗ quá hạn; tiến độ cập nhật hết hạn.                                                                                |
| AT-03 | Nhân viên bắt đầu trước lịch hoặc giao/nhận tận nơi lúc 23:00 | Bị chặn; trả sớm phải qua đề nghị/lịch hợp lệ.                                                                                            |
| AT-04 | Không phân công đến sau 60 phút                               | Tác vụ nền chỉ gán nhân viên phù hợp; không có người trống thì tiếp tục chờ. Dùng suite tự động để chứng minh biên 59/60 phút.            |
| AT-05 | Khách yêu cầu kiểm tra lại biên bản                           | Có phản hồi, phiên bản cũ được giữ, không tự chuyển thành công.                                                                           |
| AT-06 | Xe quá hạn chưa thu hồi                                       | Chặn đặt tiếp nếu chưa có lịch dự kiến; khi có lịch vẫn chặn giao đơn kế tiếp cho đến khi xe thực sự sẵn sàng; hiển thị đơn bị ảnh hưởng. |
| AT-07 | Xe trả có tình trạng cần kiểm tra/bảo dưỡng                   | Nhân viên phải chọn rõ; không mặc định mở cho thuê; admin xử lý sẵn sàng sau đó.                                                          |
| AT-08 | Bấm ghi nhận tiền hoặc xác nhận hai lần                       | Chỉ một khoản thu/tác vụ tương ứng; tổng tiền và lịch sử không bị nhân đôi.                                                               |
| AT-09 | Mất mạng lúc làm mới hoặc rời form đang nhập                  | Có thông báo thử lại/cảnh báo mất nội dung theo chức năng; không coi lỗi mạng là thành công.                                              |
| AT-10 | Người khác mở URL đơn/ảnh riêng                               | Bị từ chối, không lộ thông tin chủ đơn.                                                                                                   |

## 4. Ví dụ đối chiếu tiền

| Trường hợp                                                | Kết quả theo điều khoản v2                                                                                      |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Thuê 26 giờ, giá ngày 680.000đ, chưa có phí giao/giảm giá | 680.000 + round(680.000 × 2 ÷ 24) = 736.667đ. Giữ chỗ 30% = 221.000đ; còn lại 515.667đ trước phụ phí phát sinh. |
| Thuê 1 ngày, đi 512 km                                    | Vượt 12 km, thu 12 × 20.000 = 240.000đ.                                                                         |
| Trả trễ 2 giờ 10 phút                                     | Tính 2 giờ × 100.000 = 200.000đ; v2 không miễn 2 giờ.                                                           |
| Ô tô nhiên liệu 80% → 40%                                 | Hụt 40 điểm %, thu 40 × 20.000 = 800.000đ.                                                                      |
| Xe máy nhiên liệu 80% → 40%                               | Hụt 40 điểm %, thu 40 × 10.000 = 400.000đ.                                                                      |
| Hụt đúng 30 điểm %                                        | Chưa tính phụ phí nhiên liệu.                                                                                   |
| Xe bẩn                                                    | 200.000đ vệ sinh nếu được ghi nhận theo biên bản.                                                               |
| Có vết xước mới                                           | Ghi mô tả, ảnh, số tiền đánh giá; không tự áp giá cố định.                                                      |

## 5. Ghi nhận nghiệm thu

Sau mỗi lần demo ghi: ngày/môi trường, phiên bản hoặc commit, mã tình huống, kết
quả mong đợi/thực tế, đạt/không đạt và bằng chứng. Chỉ dùng ảnh/log thực chạy;
không khôi phục log cũ rồi ghi là kết quả hiện tại. Lỗi còn mở được đưa vào
[Release Notes](GhiChuPhienBan.md).

Tài liệu này là kịch bản cho buổi trình diễn trực tiếp. Các kết quả tự động ở
mục 6 không thay thế việc ghi nhận kết quả thực tế của từng lần demo.

## 6. Liên kết kết quả tự động

Các nhóm tình huống trên có kiểm thử liên quan đã đạt trong đợt nghiệm thu; xem
ma trận FR tại
[Yêu cầu & Thiết kế](YeuCauVaThietKe.md#9-ma-trận-nghiệm-thu-đã-thực-hiện) và
[kết quả thực chạy](../Unit_Test/KetQuaKiemThu.json). Đây là minh chứng tự động
tại local, không ghi nhận một buổi demo trực tiếp với giảng viên đã diễn ra.
