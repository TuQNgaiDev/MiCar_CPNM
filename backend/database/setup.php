<?php
if (PHP_SAPI !== "cli") {
    exit();
}
require __DIR__ . "/../bootstrap.php";
db()->beginTransaction();
db()->exec(file_get_contents(__DIR__ . "/schema.sql"));
db()->exec(file_get_contents(__DIR__ . "/logistics.sql"));
db()->commit();
$initialContent = json_decode(
    file_get_contents(__DIR__ . "/content.json"),
    true,
);
foreach ($initialContent as $key => $value) {
    query(
        "INSERT INTO site_content(key,data) VALUES(?,?::jsonb) ON CONFLICT(key) DO NOTHING",
        [$key, json_encode($value)],
    );
}
$email = getenv("MICAR_STAFF_EMAIL");
$password = getenv("MICAR_STAFF_PASSWORD");
if ($email && $password && strlen($password) >= 12) {
    query(
        "INSERT INTO users(email,phone,password_hash,role,profile) VALUES(?,?,?,'staff',?::jsonb) ON CONFLICT(email) DO NOTHING",
        [
            $email,
            null,
            password_hash($password, PASSWORD_DEFAULT),
            json_encode(["fullName" => "Nhân viên MiCar"]),
        ],
    );
}

$adminEmail = getenv("MICAR_ADMIN_EMAIL");
$adminPassword = getenv("MICAR_ADMIN_PASSWORD");
if ($adminEmail && $adminPassword && strlen($adminPassword) >= 12) {
    query(
        "INSERT INTO users(email,phone,password_hash,role,profile) VALUES(?,?,?,'admin',?::jsonb) ON CONFLICT(email) DO NOTHING",
        [
            $adminEmail,
            null,
            password_hash($adminPassword, PASSWORD_DEFAULT),
            json_encode(["fullName" => "Quản trị MiCar"]),
        ],
    );
}

echo "Database ready.\n";
