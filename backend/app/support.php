<?php
// Compatibility for account-management endpoints; support/reviews are retired.
function supportAction(string $action, array $data): void
{
    if (in_array($action, ["review", "contact", "contacts", "staffContacts"], true)) {
        fail("Chức năng này không còn được sử dụng.", 404);
    }
    requireAdmin();
    if ($action === "staffUsers") {
        respond([
            "ok" => true,
            "users" => query("SELECT id,email,phone,profile FROM users ORDER BY id")->fetchAll(
                PDO::FETCH_ASSOC,
            ),
        ]);
    }
    if ($action === "staffVerify") {
        adminAction("adminVerify", array_merge($data, ["status" => "verified"]));
    }
    fail("Không tìm thấy chức năng.", 404);
}
