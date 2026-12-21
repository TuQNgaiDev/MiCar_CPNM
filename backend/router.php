<?php
require __DIR__ . "/bootstrap.php";
require __DIR__ . "/app/auth.php";
require __DIR__ . "/app/rules.php";
require __DIR__ . "/app/vehicles.php";
require __DIR__ . "/app/content.php";
require __DIR__ . "/app/bookings.php";
require __DIR__ . "/app/support.php";
require __DIR__ . "/app/admin.php";
require __DIR__ . "/app/documents.php";
require __DIR__ . "/app/condition-photos.php";
require __DIR__ . "/app/logistics.php";
require __DIR__ . "/app/demo-flow.php";
try {
    $_SESSION["csrf"] ??= bin2hex(random_bytes(24));
    $action = $_GET["action"] ?? "bootstrap";
    if ($action === "logisticsPhoto") logisticsPhotoAction();
    if ($action === "conditionPhotos") conditionPhotosAction();
    if ($action === "vehiclePhoto") {
        uploadVehiclePhoto();
    }
    if ($action === "documents") {
        documentsAction();
    }
    if ($_SERVER["REQUEST_METHOD"] === "GET") {
        if ($action === "deliveryFlow") flowAction();
        if ($action === "logistics") logisticsAction();
        if ($action === "contacts") {
            supportAction($action, []);
        }
        if ($action === "bookingEvents") {
            bookingsAction($action, ["id" => $_GET["id"] ?? ""]);
        }
        if ($action === "adminData") {
            adminAction($action, []);
        }
        if ($action === "availability") {
            $start =
                ($_GET["pickup"] ?? "") .
                " " .
                ($_GET["pickupTime"] ?? "08:00") .
                "+07";
            $end =
                ($_GET["return"] ?? "") .
                " " .
                ($_GET["returnTime"] ?? "20:00") .
                "+07";
            if (
                !strtotime($start) ||
                !strtotime($end) ||
                strtotime($end) <= strtotime($start)
            ) {
                fail("Ngày giờ không hợp lệ.");
            }
            $ids = query(
                "SELECT DISTINCT car_id FROM bookings WHERE (status IN ('confirmed','ongoing') OR (status='pending' AND expires_at>now())) AND pickup_at<? AND return_at>?",
                [$end, $start],
            )->fetchAll(PDO::FETCH_COLUMN);
            respond(["ok" => true, "unavailable" => $ids]);
        }
        if ($action === "bootstrap") {
            expireBookings();
            $catalog = catalog();
            $catalog["vehicles"] = array_values(
                array_filter(
                    $catalog["vehicles"],
                    fn($car) => ($car["active"] ?? true) !== false && ($car["availabilityState"]??"READY")==="READY",
                ),
            );
            $catalog["promos"] = array_values(
                array_filter(
                    $catalog["promos"],
                    fn($promo) => ($promo["active"] ?? true) !== false,
                ),
            );
            $catalog["reviews"] = query(
                "SELECT r.car_id,r.rating,r.comment,r.created_at AS date,u.profile->>'fullName' AS author FROM reviews r JOIN users u ON u.id=r.user_id WHERE r.hidden=false ORDER BY r.created_at DESC",
            )->fetchAll(PDO::FETCH_ASSOC);
            respond([
                "ok" => true,
                "catalog" => $catalog,
                "user" => currentUser(),
                "csrf" => $_SESSION["csrf"],
            ]);
        }
        if ($action === "bookings" || $action === "staffBookings") {
            bookingsAction($action, []);
        }
        if (in_array($action, ["staffContacts", "staffUsers"], true)) {
            supportAction($action, []);
        }
        fail("Không tìm thấy API.", 404);
    }
    if ($_SERVER["REQUEST_METHOD"] !== "POST") {
        fail("Phương thức không hỗ trợ.", 405);
    }
    if (!hash_equals($_SESSION["csrf"], $_SERVER["HTTP_X_CSRF_TOKEN"] ?? "")) {
        fail("Phiên làm việc đã thay đổi, hãy tải lại trang.", 403);
    }
    if ((int) ($_SERVER["CONTENT_LENGTH"] ?? 0) > 1048576) {
        fail("Dữ liệu gửi quá lớn.", 413);
    }
    $data = json_decode(
        file_get_contents("php://input"),
        true,
        512,
        JSON_THROW_ON_ERROR,
    );
    if (!is_array($data) || (array_is_list($data) && $data !== [])) {
        fail("Dữ liệu không hợp lệ.");
    }
    foreach ($data as $field => $value) {
        if (
            !is_scalar($value) &&
            $value !== null &&
            !in_array($field, ["images", "site", "faqs", "items", "bookingIds"], true)
        ) {
            fail("Định dạng trường " . $field . " không hợp lệ.");
        }
    }
    if (in_array($action,["logistics","createRentalOrder"],true)) {
        if ($action === "logistics") logisticsAction($data);
        createRentalOrder($data,requireUser(),true);
    }
    if ($action === "deliveryFlow") flowAction($data);
    if (str_starts_with($action, "admin")) {
        adminAction($action, $data);
    }
    if ($action === "quote") {
        respond(["ok" => true, "quote" => quote($data)]);
    }
    if (
        in_array(
            $action,
            ["login", "register", "logout", "updateProfile", "changePassword"],
            true,
        )
    ) {
        authAction($action, $data);
    }
    if (
        in_array(
            $action,
            ["createBooking", "cancelBooking", "receiveBooking", "reportPayment", "staffUpdate"],
            true,
        )
    ) {
        bookingsAction($action, $data);
    }
    supportAction($action, $data);
} catch (DomainException $error) {
    if(db()->inTransaction())db()->rollBack();
    fail($error->getMessage(),422);
} catch (JsonException $error) {
    fail("Dữ liệu JSON không hợp lệ.", 400);
} catch (Throwable $error) {
    try {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
    } catch (Throwable $ignored) {
    }
    if ($error instanceof PDOException && $error->getCode() === "23505") {
        fail("Dữ liệu đã tồn tại hoặc thao tác đã được xử lý.", 409);
    }
    if ($error instanceof PDOException && str_contains($error->getMessage(),'VR6:')) {
        preg_match('/VR6: ([^\n]+)/u',$error->getMessage(),$match);
        fail($match[1]??'Quy tắc giao nhận chưa thỏa mãn.',409);
    }
    error_log((string) $error);
    fail("Không thể xử lý yêu cầu. Vui lòng thử lại.", 500);
}
