<?php
/** Private, append-only vehicle condition evidence attached to a booking. */
function conditionPhotosAction(): void
{
    $user = requireUser();
    $upload = $_SERVER["REQUEST_METHOD"] === "POST";
    if (!$upload && $_SERVER["REQUEST_METHOD"] !== "GET") {
        fail("Phương thức không hỗ trợ.", 405);
    }
    if ($upload && !hash_equals($_SESSION["csrf"], $_SERVER["HTTP_X_CSRF_TOKEN"] ?? "")) {
        fail("Phiên làm việc không hợp lệ.", 403);
    }
    if ($upload) {
        db()->beginTransaction();
    }
    $id = $upload ? $_POST["bookingId"] ?? "" : $_GET["bookingId"] ?? "";
    $row = query("SELECT * FROM bookings WHERE id=?" . ($upload ? " FOR UPDATE" : ""), [
        $id,
    ])->fetch(PDO::FETCH_ASSOC);
    $assigned = $row && (string) $row["assigned_to"] === $user["id"] && $user["role"] === "staff";
    $owner = $row && (string) $row["user_id"] === $user["id"];
    if (!$row || !($user["role"] === "admin" || $assigned || (!$upload && $owner))) {
        fail("Không có quyền truy cập ảnh của đơn này.", 403);
    }
    if ($upload && $row["logistics_enabled"]) {
        fail("Tải ảnh vào biên bản trong Trang làm việc.", 409);
    }
    $booking = bookingView($row);
    $photos = $booking["conditionPhotos"] ?? [];
    $directory = dirname(__DIR__) . "/storage/condition-photos";
    if (!$upload) {
        $photoId = $_GET["photoId"] ?? "";
        $photo = null;
        foreach ($photos as $item) {
            if ($item["id"] === $photoId) {
                $photo = $item;
            }
        }
        if (
            !$photo ||
            !preg_match('/^[a-f0-9]{32}$/', $photoId) ||
            !is_file($directory . "/" . $photoId)
        ) {
            fail("Không tìm thấy ảnh.", 404);
        }
        header("Content-Type: " . $photo["mime"]);
        header("Cache-Control: private, no-store");
        header("X-Content-Type-Options: nosniff");
        readfile($directory . "/" . $photoId);
        exit();
    }
    $stage = $_POST["stage"] ?? "";
    if (!in_array($stage, ["handover", "return"], true)) {
        fail("Mốc ảnh không hợp lệ.");
    }
    if (
        ($stage === "handover" && !in_array($row["status"], ["confirmed", "ongoing"], true)) ||
        ($stage === "return" && $row["status"] !== "ongoing")
    ) {
        fail(
            "Chỉ tải ảnh giao xe khi đơn đã xác nhận/đang thuê, ảnh nhận xe trả khi đang thuê.",
            409,
        );
    }
    if (count(array_filter($photos, fn($p) => $p["stage"] === $stage)) >= 10) {
        fail("Tối đa 10 ảnh mỗi mốc giao/nhận xe.", 409);
    }
    $note = trim((string) ($_POST["note"] ?? ""));
    if (mb_strlen($note) > 1000) {
        fail("Ghi chú tối đa 1000 ký tự.");
    }
    $file = $_FILES["photo"] ?? null;
    if (!$file || $file["error"] !== UPLOAD_ERR_OK || $file["size"] > 5 * 1024 * 1024) {
        fail("Chọn ảnh JPG/PNG/WebP tối đa 5 MB.");
    }
    $mime = new finfo(FILEINFO_MIME_TYPE)->file($file["tmp_name"]);
    if (
        !in_array($mime, ["image/jpeg", "image/png", "image/webp"], true) ||
        !getimagesize($file["tmp_name"])
    ) {
        fail("Ảnh không hợp lệ.");
    }
    if (!is_dir($directory) && !mkdir($directory, 0700, true)) {
        fail("Không tạo được thư mục ảnh.", 500);
    }
    $photoId = bin2hex(random_bytes(16));
    $path = $directory . "/" . $photoId;
    if (!move_uploaded_file($file["tmp_name"], $path)) {
        fail("Không thể lưu ảnh.", 500);
    }
    chmod($path, 0600);
    try {
        $photos[] = [
            "id" => $photoId,
            "stage" => $stage,
            "note" => $note,
            "mime" => $mime,
            "createdAt" => date(DATE_ATOM),
            "actorId" => $user["id"],
            "actorName" => $user["fullName"] ?? $user["email"],
        ];
        query("UPDATE bookings SET data=data || ?::jsonb WHERE id=?", [
            json_encode(["conditionPhotos" => $photos]),
            $id,
        ]);
        query(
            "INSERT INTO booking_events(booking_id,actor_id,action,data) VALUES(?,?,?,?::jsonb)",
            [
                $id,
                $user["id"],
                "condition_photo",
                json_encode(["stage" => $stage, "photoId" => $photoId, "note" => $note]),
            ],
        );
        db()->commit();
    } catch (Throwable $error) {
        if (is_file($path)) {
            unlink($path);
        }
        throw $error;
    }
    respond(["ok" => true, "photos" => $photos]);
}
