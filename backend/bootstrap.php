<?php
declare(strict_types=1);
$localConfig = dirname(__DIR__) . "/.env";
if (is_file($localConfig)) {
    $settings = parse_ini_file($localConfig, false, INI_SCANNER_RAW);
    if ($settings === false) {
        throw new RuntimeException("Không đọc được cấu hình .env.");
    }
    foreach ($settings as $key => $value) {
        if (str_starts_with($key, "MICAR_") && getenv($key) === false) {
            putenv($key . "=" . $value);
        }
    }
}
date_default_timezone_set("Asia/Ho_Chi_Minh");
session_start([
    "cookie_httponly" => true,
    "cookie_samesite" => "Lax",
    "cookie_secure" => !empty($_SERVER["HTTPS"]) && $_SERVER["HTTPS"] !== "off",
    "use_strict_mode" => true,
]);
function db(): PDO
{
    static $connection;
    return $connection ??= new PDO(
        getenv("MICAR_DSN") ?: "pgsql:host=/tmp;dbname=micar",
        getenv("MICAR_DB_USER") ?: null,
        getenv("MICAR_DB_PASSWORD") ?: null,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION],
    );
}

function query(string $sql, array $params = []): PDOStatement
{
    $statement = db()->prepare($sql);
    $statement->execute($params);
    return $statement;
}

function respond(array $data, int $status = 200): never
{
    http_response_code($status);
    header("Content-Type: application/json; charset=utf-8");
    header("Cache-Control: no-store");
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    exit();
}

function fail(string $message, int $status = 422): never
{
    respond(["ok" => false, "message" => $message], $status);
}

function currentUser(): ?array
{
    if (empty($_SESSION["uid"])) {
        return null;
    }
    $row = query("SELECT * FROM users WHERE id=?", [$_SESSION["uid"]])->fetch(PDO::FETCH_ASSOC);
    if (!$row) {
        return null;
    }
    if ((int) ($_SESSION["authVersion"] ?? 0) !== (int) $row["auth_version"]) {
        unset($_SESSION["uid"], $_SESSION["authVersion"]);
        return null;
    }
    return array_merge(json_decode($row["profile"], true), [
        "id" => (string) $row["id"],
        "email" => $row["email"],
        "phone" => $row["phone"],
        "role" => $row["role"],
    ]);
}

function requireUser(bool $staff = false): array
{
    $user = currentUser();
    if (!$user) {
        fail("Bạn cần đăng nhập.", 401);
    }
    if ($staff && !in_array($user["role"], ["admin", "staff"], true)) {
        fail("Bạn không có quyền thực hiện.", 403);
    }
    return $user;
}

function requireAdmin(): array
{
    $user = requireUser();
    if ($user["role"] !== "admin") {
        fail("Chỉ quản trị viên có quyền thực hiện.", 403);
    }
    return $user;
}

function fieldError(string $field, string $message): never
{
    respond(["ok" => false, "message" => $message, "errors" => [$field => $message]], 422);
}

function accountField(string $field, mixed $value): string
{
    try {
        return match ($field) {
            "fullName", "renterName" => accountName($value),
            "phone", "renterPhone" => accountPhone($value),
            "dob" => accountDob($value),
        };
    } catch (DomainException $error) {
        fieldError($field, $error->getMessage());
    }
}

function required(array $data, array $fields): void
{
    $labels = [
        "fullName" => "họ tên",
        "renterName" => "họ tên người thuê",
        "phone" => "số điện thoại",
        "renterPhone" => "số điện thoại người thuê",
        "email" => "email",
        "renterEmail" => "email liên hệ",
        "dob" => "ngày sinh",
        "deliveryAddress" => "địa chỉ giao xe",
        "pickupDate" => "ngày nhận xe",
        "returnDate" => "ngày trả xe",
        "pickupTime" => "giờ nhận xe",
        "returnTime" => "giờ trả xe",
        "password" => "mật khẩu",
        "identifier" => "email hoặc số điện thoại",
        "currentPassword" => "mật khẩu hiện tại",
        "newPassword" => "mật khẩu mới",
        "currentAdminPassword" => "mật khẩu Admin hiện tại",
        "carId" => "xe cần thuê",
        "id" => "mã đối tượng",
        "code" => "mã ưu đãi",
        "title" => "tên chương trình",
        "validUntil" => "hạn dùng",
        "name" => "tên xe",
        "brand" => "hãng xe",
        "bodyType" => "kiểu xe",
        "year" => "năm sản xuất",
        "seats" => "số chỗ",
        "transmission" => "hộp số",
        "fuel" => "nhiên liệu",
        "pricePerDay" => "giá thuê",
        "cityId" => "thành phố",
        "district" => "quận/huyện",
        "address" => "địa chỉ",
        "images" => "ảnh xe",
        "ownerName" => "đơn vị cho thuê",
        "reason" => "lý do",
    ];
    foreach ($fields as $field) {
        $value = $data[$field] ?? null;
        if (
            $value === null ||
            (is_array($value) ? count($value) === 0 : preg_match('/^\s*$/u', (string) $value))
        ) {
            fieldError(
                $field,
                isset($labels[$field])
                    ? "Vui lòng nhập " . $labels[$field] . "."
                    : "Vui lòng nhập đầy đủ thông tin bắt buộc.",
            );
        }
    }
}

function expireBookings(): void
{
    query(
        "WITH expired AS (UPDATE bookings SET status='expired' WHERE status='pending' AND expires_at<=now() RETURNING id) INSERT INTO booking_events(booking_id,action) SELECT id,'expired' FROM expired",
    );
}

function bookingView(array $row): array
{
    return array_merge(json_decode($row["data"], true), [
        "id" => $row["id"],
        "rentalOrderId" => $row["rental_order_id"] ?? null,
        "logisticsEnabled" => (bool) ($row["logistics_enabled"] ?? false),
        "userId" => (string) $row["user_id"],
        "status" => $row["status"],
        "expiresAt" => $row["expires_at"],
        "createdAt" => $row["created_at"],
        "vehicle" => isset($row["vehicle_data"]) ? json_decode($row["vehicle_data"], true) : null,
        "paymentStatus" => $row["payment_status"],
        "paymentInstructions" => [
            "bank" => "MB Bank",
            "bankBin" => "970422",
            "account" => "07999999991",
            "accountName" => "TRAN VAN TU",
            "content" => str_replace("-", "", $row["id"]),
        ],
        "deliveryStatus" => $row["delivery_status"],
        "cancelRequested" => (bool) $row["cancel_requested"],
        "assignedTo" => isset($row["assigned_to"]) ? (string) $row["assigned_to"] : null,
    ]);
}
