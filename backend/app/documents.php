<?php
function documentsAction(): void
{
    $user = requireUser();
    if (!in_array($_SERVER["REQUEST_METHOD"], ["GET", "POST"], true)) {
        fail("Phương thức không hỗ trợ.", 405);
    }
    $directory = dirname(__DIR__) . "/storage/documents";
    if ($_SERVER["REQUEST_METHOD"] === "GET") {
        $owner = (string) ($_GET["userId"] ?? $user["id"]);
        if (
            $owner !== $user["id"] &&
            !in_array($user["role"], ["admin", "staff"], true)
        ) {
            fail("Không có quyền xem giấy tờ.", 403);
        }
        if ($user["role"] === "staff" && $owner !== $user["id"]) {
            $assigned = query(
                "SELECT id FROM bookings WHERE user_id=? AND assigned_to=? AND status IN ('pending','confirmed','ongoing') LIMIT 1",
                [$owner, $user["id"]],
            )->fetchColumn();
            if (!$assigned) {
                fail(
                    "Bạn chỉ được xem giấy tờ của chuyến đang phụ trách.",
                    403,
                );
            }
        }
        $kind = $_GET["kind"] ?? "";
        if (
            !in_array($kind, ["license", "identity"], true) ||
            !ctype_digit($owner)
        ) {
            fail("Giấy tờ không hợp lệ.");
        }
        $path = $directory . "/" . $owner . "-" . $kind;
        if (!is_file($path)) {
            fail("Chưa có ảnh giấy tờ.", 404);
        }
        header("Content-Type: " . new finfo(FILEINFO_MIME_TYPE)->file($path));
        header("Cache-Control: no-store");
        header("X-Content-Type-Options: nosniff");
        readfile($path);
        exit();
    }
    if (!hash_equals($_SESSION["csrf"], $_SERVER["HTTP_X_CSRF_TOKEN"] ?? "")) {
        fail("Phiên làm việc không hợp lệ.", 403);
    }
    $kind = $_POST["kind"] ?? "";
    $file = $_FILES["document"] ?? null;
    if (
        !in_array($kind, ["license", "identity"], true) ||
        !$file ||
        $file["error"] !== UPLOAD_ERR_OK ||
        $file["size"] > 5 * 1024 * 1024
    ) {
        fail("Chọn ảnh JPG/PNG tối đa 5 MB.");
    }
    $mime = new finfo(FILEINFO_MIME_TYPE)->file($file["tmp_name"]);
    if (
        !in_array($mime, ["image/jpeg", "image/png"], true) ||
        !getimagesize($file["tmp_name"])
    ) {
        fail("Ảnh không hợp lệ.");
    }
    if (!is_dir($directory)) {
        mkdir($directory, 0700, true);
    }
    $path = $directory . "/" . $user["id"] . "-" . $kind;
    if (!move_uploaded_file($file["tmp_name"], $path)) {
        fail("Không thể lưu ảnh.", 500);
    }
    chmod($path, 0600);
    query(
        "UPDATE users SET profile=profile || '{\"licenseVerified\":false,\"verificationStatus\":\"pending\"}'::jsonb WHERE id=?",
        [$user["id"]],
    );
    respond(["ok" => true]);
}
