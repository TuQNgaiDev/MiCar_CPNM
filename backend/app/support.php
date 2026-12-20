<?php
function supportAction(string $action, array $data): void
{
    if ($action === "contacts") {
        $user = requireUser();
        $rows = query(
            "SELECT id,data,created_at FROM contact_messages WHERE user_id=? ORDER BY created_at DESC",
            [$user["id"]],
        )->fetchAll(PDO::FETCH_ASSOC);
        $tickets = array_map(function ($row) {
            $data = json_decode($row["data"], true);
            return [
                "id" => "HT-" . $row["id"],
                "topic" => $data["topic"],
                "message" => $data["message"],
                "status" => $data["status"] ?? "new",
                "reply" => $data["reply"] ?? "",
                "createdAt" => $row["created_at"],
            ];
        }, $rows);
        respond(["ok" => true, "tickets" => $tickets]);
    }
    if ($action === "contact") {
        required($data, ["name", "phone", "email", "topic", "message"]);
        if (
            !filter_var($data["email"], FILTER_VALIDATE_EMAIL) ||
            strlen($data["message"]) > 10000
        ) {
            fail("Thông tin liên hệ không hợp lệ.");
        }
        $safe = array_intersect_key(
            $data,
            array_flip(["name", "phone", "email", "topic", "message"]),
        );
        $id = query(
            "INSERT INTO contact_messages(data,user_id) VALUES(?::jsonb,?) RETURNING id",
            [json_encode($safe), currentUser()["id"] ?? null],
        )->fetchColumn();
        respond(
            [
                "ok" => true,
                "entry" => array_merge($safe, ["ticketId" => "HT-" . $id]),
            ],
            201,
        );
    }
    if ($action === "review") {
        $user = requireUser();
        required($data, ["carId", "comment", "rating"]);
        if (
            !filter_var($data["rating"], FILTER_VALIDATE_INT, [
                "options" => ["min_range" => 1, "max_range" => 5],
            ]) ||
            strlen($data["comment"]) > 5000
        ) {
            fail("Đánh giá không hợp lệ.");
        }
        $id = query(
            "SELECT b.id FROM bookings b WHERE user_id=? AND car_id=? AND status='completed' AND NOT EXISTS(SELECT 1 FROM reviews r WHERE r.booking_id=b.id) LIMIT 1",
            [$user["id"], $data["carId"]],
        )->fetchColumn();
        if (!$id) {
            fail("Bạn cần một chuyến đã hoàn thành chưa đánh giá.");
        }
        query(
            "INSERT INTO reviews(booking_id,user_id,car_id,rating,comment) VALUES(?,?,?,?,?)",
            [
                $id,
                $user["id"],
                $data["carId"],
                $data["rating"],
                trim($data["comment"]),
            ],
        );
        respond(["ok" => true]);
    }
    requireAdmin();
    if ($action === "staffContacts") {
        respond([
            "ok" => true,
            "messages" => query(
                "SELECT * FROM contact_messages ORDER BY created_at DESC",
            )->fetchAll(PDO::FETCH_ASSOC),
        ]);
    }
    if ($action === "staffUsers") {
        respond([
            "ok" => true,
            "users" => query(
                "SELECT id,email,phone,profile FROM users ORDER BY id",
            )->fetchAll(PDO::FETCH_ASSOC),
        ]);
    }
    if ($action === 'staffVerify') adminAction('adminVerify',array_merge($data,['status'=>'verified']));
    fail('Không tìm thấy chức năng.',404);
}
