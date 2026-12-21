<?php
function adminAction(string $action, array $data): void
{
    requireAdmin();
    if ($action === "adminResetPassword") {
        $admin = requireAdmin();
        required($data, ["id", "currentAdminPassword", "newPassword"]);
        if ((string) $data["id"] === $admin["id"]) {
            fail("Hãy dùng chức năng đổi mật khẩu trong hồ sơ của bạn.");
        }
        $hash = query("SELECT password_hash FROM users WHERE id=?", [
            $admin["id"],
        ])->fetchColumn();
        if (!password_verify($data["currentAdminPassword"], $hash)) {
            fail("Mật khẩu quản trị viên không đúng.", 403);
        }
        if (strlen($data["newPassword"]) < 8) {
            fail("Mật khẩu mới cần ít nhất 8 ký tự.");
        }
        $changed = query(
            "UPDATE users SET password_hash=?,auth_version=auth_version+1 WHERE id=? RETURNING id",
            [
                password_hash($data["newPassword"], PASSWORD_DEFAULT),
                $data["id"],
            ],
        )->fetchColumn();
        if (!$changed) {
            fail("Không tìm thấy tài khoản.", 404);
        }
        respond(["ok" => true]);
    }
    if ($action === "adminRole") {
        $admin = requireAdmin();
        logisticsTransaction($admin);
        required($data, ["id", "role"]);
        if (!in_array($data["role"], ["admin", "staff", "customer"], true)) {
            fail("Vai trò không hợp lệ.");
        }
        if ((string) $data["id"] === $admin["id"]) {
            fail(
                "Bạn cần dùng quản trị viên khác để thay đổi quyền của chính mình.",
            );
        }
        if(!in_array($data['role'],['staff','admin'],true) && query("SELECT id FROM logistics_tasks WHERE employee_id=? AND status IN ('ASSIGNED','IN_PROGRESS','RECEIVED') LIMIT 1",[$data['id']])->fetchColumn())fail('Nhân viên còn công việc giao nhận đang mở.',409);
        $target = query("UPDATE users SET role=? WHERE id=? RETURNING id", [
            $data["role"],
            $data["id"],
        ])->fetchColumn();
        if (!$target) {
            fail("Không tìm thấy tài khoản.", 404);
        }
        db()->commit();
        respond(["ok" => true]);
    }
    if ($action === "adminContent") {
        saveSiteContent($data);
    }
    if ($action === "adminSaveVehicle") {
        createVehicle($data, true);
    }
    if ($action === "adminCreateVehicle") {
        createVehicle($data);
    }
    if ($action === "adminData") {
        expireBookings();
        $catalog = catalog();
        respond([
            "ok" => true,
            "bookings" => array_map(
                "bookingView",
                query(
                    "SELECT * FROM bookings ORDER BY created_at DESC",
                )->fetchAll(PDO::FETCH_ASSOC),
            ),
            "users" => array_map(function (array $row): array {
                $directory = dirname(__DIR__) . "/storage/documents/";
                $row["hasIdentityDocument"] = is_file($directory . $row["id"] . "-identity");
                $row["hasLicenseDocument"] = is_file($directory . $row["id"] . "-license");
                return $row;
            }, query(
                "SELECT id,email,phone,role,profile,logistics_active FROM users ORDER BY id",
            )->fetchAll(PDO::FETCH_ASSOC)),
            "contacts" => query(
                "SELECT * FROM contact_messages ORDER BY created_at DESC",
            )->fetchAll(PDO::FETCH_ASSOC),
            "reviews" => query(
                "SELECT r.*,u.profile->>'fullName' AS author FROM reviews r JOIN users u ON u.id=r.user_id ORDER BY r.created_at DESC",
            )->fetchAll(PDO::FETCH_ASSOC),
            "vehicles" => $catalog["vehicles"],
            "content" => siteContent(),
            "promotions" => $catalog["promos"],
            "payments" => query(
                "SELECT kind,amount,created_at FROM payments ORDER BY created_at DESC",
            )->fetchAll(PDO::FETCH_ASSOC),
        ]);
    }
    if ($action === "adminVehicle") {
        required($data, ["id", "name", "pricePerDay"]);
        $raw = query("SELECT data FROM vehicles WHERE id=?", [
            $data["id"],
        ])->fetchColumn();
        if (!$raw) {
            fail("Không tìm thấy xe.", 404);
        }
        if (
            !is_numeric($data["pricePerDay"]) ||
            $data["pricePerDay"] < 0 ||
            !is_numeric($data["deliveryFee"] ?? 0) ||
            ($data["deliveryFee"] ?? 0) < 0
        ) {
            fail("Giá xe và phí giao phải là số không âm.");
        }
        $car = json_decode($raw, true);
        foreach (
            ["name", "address", "pricePerDay", "deliveryFee", "active"]
            as $key
        ) {
            if (array_key_exists($key, $data)) {
                $car[$key] = $data[$key];
            }
        }
        $car["pricePerDay"] = (int) $car["pricePerDay"];
        $car["deliveryFee"] = (int) $car["deliveryFee"];
        query("UPDATE vehicles SET data=?::jsonb WHERE id=?", [
            json_encode($car),
            $data["id"],
        ]);
    } elseif ($action === "adminContact") {
        if (
            !in_array(
                $data["status"] ?? "",
                ["new", "processing", "done"],
                true,
            )
        ) {
            fail("Trạng thái không hợp lệ.");
        }
        query(
            "UPDATE contact_messages SET data=data || ?::jsonb,handled=? WHERE id=?",
            [
                json_encode([
                    "status" => $data["status"],
                    "note" => trim($data["note"] ?? ""),
                    "reply" => trim($data["reply"] ?? ""),
                ]),
                $data["status"] === "done" ? "true" : "false",
                $data["id"] ?? 0,
            ],
        );
    } elseif ($action === "adminReview") {
        query("UPDATE reviews SET hidden=? WHERE id=?", [
            !empty($data["hidden"]) ? "true" : "false",
            $data["id"] ?? 0,
        ]);
    } elseif ($action === "adminVerify") {
        $profile=query('SELECT profile FROM users WHERE id=?',[$data['id']??0])->fetchColumn();
        if(!$profile)fail('Không tìm thấy tài khoản.',404);
        if(($data['status']??'')==='verified') {
            $directory=dirname(__DIR__).'/storage/documents/';
            $error=verificationError(json_decode($profile,true),is_file($directory.$data['id'].'-identity'),is_file($directory.$data['id'].'-license'));
            if($error)fail($error);
        }

        if (!in_array($data["status"] ?? "", ["verified", "rejected"], true)) {
            fail("Trạng thái không hợp lệ.");
        }
        query("UPDATE users SET profile=profile || ?::jsonb WHERE id=?", [
            json_encode([
                "licenseVerified" => $data["status"] === "verified",
                "verificationStatus" => $data["status"],
                "verificationNote" => trim($data["note"] ?? ""),
            ]),
            $data["id"] ?? 0,
        ]);
    } elseif ($action === "adminPromotion") {
        required($data, ["code", "title", "validUntil"]);
        if (
            isset($data["desc"]) &&
            (!is_string($data["desc"]) ||
                preg_match_all("/./us", $data["desc"]) > 2000)
        ) {
            fail("Mô tả mã giảm giá tối đa 2.000 ký tự.");
        }
        $date = DateTimeImmutable::createFromFormat(
            "!d/m/Y",
            $data["validUntil"],
        );
        if (!$date || $date->format("d/m/Y") !== $data["validUntil"]) {
            fail("Hạn dùng cần theo định dạng ngày/tháng/năm.");
        }
        foreach (
            ["discountPercent", "discountFixed", "maxDiscount", "minDays"]
            as $field
        ) {
            if (
                isset($data[$field]) &&
                (!is_numeric($data[$field]) || $data[$field] < 0)
            ) {
                fail("Thông số giảm giá không hợp lệ.");
            }
        }
        if (($data["discountPercent"] ?? 0) > 100) {
            fail("Phần trăm giảm tối đa 100.");
        }
        $percent = (float) ($data["discountPercent"] ?? 0);
        $fixed = (float) ($data["discountFixed"] ?? 0);
        if ($percent > 0 && $fixed > 0) {
            fail("Chọn giảm phần trăm hoặc giảm số tiền cố định.");
        }
        if (
            ($data["active"] ?? true) !== false &&
            $percent <= 0 &&
            $fixed <= 0
        ) {
            fail("Nhập mức giảm trước khi bật mã khuyến mãi.");
        }
        $safe = array_intersect_key(
            $data,
            array_flip([
                "code",
                "title",
                "desc",
                "validUntil",
                "discountPercent",
                "discountFixed",
                "maxDiscount",
                "minDays",
                "active",
            ]),
        );
        if (isset($safe["desc"])) {
            $safe["desc"] = trim($safe["desc"]);
        }
        $safe["code"] = strtoupper(trim($safe["code"]));
        foreach (
            ["discountPercent", "discountFixed", "maxDiscount", "minDays"]
            as $field
        ) {
            if (isset($safe[$field])) {
                $safe[$field] = (int) $safe[$field];
            }
        }
        query(
            "INSERT INTO promotions(code,data) VALUES(?,?::jsonb) ON CONFLICT(code) DO UPDATE SET data=EXCLUDED.data",
            [$safe["code"], json_encode($safe)],
        );
    } else {
        fail("Không tìm thấy chức năng.", 404);
    }
    respond(["ok" => true]);
}
