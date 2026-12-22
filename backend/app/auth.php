<?php
function authAction(string $action, array $data): void
{
    if ($action === "logout") {
        session_regenerate_id(true);
        $_SESSION = [];
        respond(["ok" => true]);
    }
    if ($action === "login") {
        required($data, ["identifier", "password"]);
        if (!is_string($data["identifier"]) || !is_string($data["password"])) {
            fieldError("identifier", "Email hoặc số điện thoại đăng nhập không hợp lệ.");
        }
        $identifier = strtolower(preg_replace("/\s+/", "", trim($data["identifier"])));
        if (!str_contains($identifier, "@")) {
            $identifier = accountField("phone", $identifier);
        }
        $row = query("SELECT * FROM users WHERE email=? OR phone=?", [
            $identifier,
            $identifier,
        ])->fetch(PDO::FETCH_ASSOC);
        if (!$row || !password_verify($data["password"], $row["password_hash"])) {
            fail("Email/số điện thoại hoặc mật khẩu không đúng.", 401);
        }
        session_regenerate_id(true);
        $_SESSION["uid"] = $row["id"];
        $_SESSION["authVersion"] = (int) $row["auth_version"];
        respond(["ok" => true, "user" => currentUser()]);
    }
    if ($action === "register") {
        required($data, ["email", "phone", "fullName", "password"]);
        if (
            !is_string($data["email"]) ||
            !filter_var(trim($data["email"]), FILTER_VALIDATE_EMAIL)
        ) {
            fieldError("email", "Email không hợp lệ.");
        }
        $email = strtolower(trim($data["email"]));
        $phone = accountField("phone", $data["phone"]);
        $fullName = accountField("fullName", $data["fullName"]);
        if (!is_string($data["password"]) || strlen($data["password"]) < 8) {
            fieldError("password", "Mật khẩu cần ít nhất 8 ký tự.");
        }
        if (query("SELECT id FROM users WHERE phone=?", [$phone])->fetchColumn()) {
            fieldError("phone", "Số điện thoại đã được sử dụng.");
        }
        if (query("SELECT id FROM users WHERE email=?", [$email])->fetchColumn()) {
            fieldError("email", "Email đã được sử dụng.");
        }
        $profile = [
            "fullName" => $fullName,
            "gender" => "Khác",
            "dob" => "",
            "address" => "",
            "cccd" => "",
            "licenseNumber" => "",
            "licenseClass" => "B2",
            "licenseDate" => "",
            "licenseVerified" => false,
            "joined" => date("m/Y"),
        ];
        $id = query(
            "INSERT INTO users(email,phone,password_hash,profile) VALUES(?,?,?,?::jsonb) RETURNING id",
            [
                $email,
                $phone,
                password_hash($data["password"], PASSWORD_DEFAULT),
                json_encode($profile),
            ],
        )->fetchColumn();
        session_regenerate_id(true);
        $_SESSION["uid"] = $id;
        $_SESSION["authVersion"] = 1;
        respond(["ok" => true, "user" => currentUser()], 201);
    }
    $user = requireUser();
    if ($action === "changePassword") {
        $hash = query("SELECT password_hash FROM users WHERE id=?", [$user["id"]])->fetchColumn();
        if (
            !password_verify($data["currentPassword"] ?? "", $hash) ||
            strlen($data["newPassword"] ?? "") < 8
        ) {
            fail("Mật khẩu hiện tại sai hoặc mật khẩu mới dưới 8 ký tự.");
        }
        $_SESSION["authVersion"] = (int) query(
            "UPDATE users SET password_hash=?,auth_version=auth_version+1 WHERE id=? RETURNING auth_version",
            [password_hash($data["newPassword"], PASSWORD_DEFAULT), $user["id"]],
        )->fetchColumn();
        session_regenerate_id(true);
    } elseif ($action === "updateProfile") {
        $patch = array_intersect_key(
            $data,
            array_flip([
                "fullName",
                "gender",
                "dob",
                "address",
                "cccd",
                "licenseNumber",
                "licenseClass",
                "licenseDate",
            ]),
        );
        foreach (["fullName", "dob"] as $field) {
            if (array_key_exists($field, $patch)) {
                $patch[$field] = accountField($field, $patch[$field]);
            }
        }
        foreach (["cccd", "licenseNumber", "licenseClass", "licenseDate"] as $field) {
            if (isset($patch[$field]) && $patch[$field] !== ($user[$field] ?? "")) {
                $patch["licenseVerified"] = false;
                $patch["verificationStatus"] = "pending";
            }
        }
        if (isset($data["phone"])) {
            $phone = accountField("phone", $data["phone"]);
            if (
                query("SELECT id FROM users WHERE phone=? AND id<>?", [
                    $phone,
                    $user["id"],
                ])->fetchColumn()
            ) {
                fieldError("phone", "Số điện thoại đã được sử dụng.");
            }
            query("UPDATE users SET profile=profile || ?::jsonb,phone=? WHERE id=?", [
                json_encode($patch),
                $phone,
                $user["id"],
            ]);
        } else {
            query("UPDATE users SET profile=profile || ?::jsonb WHERE id=?", [
                json_encode($patch),
                $user["id"],
            ]);
        }
    } else {
        fail("Không tìm thấy chức năng.", 404);
    }
    respond(["ok" => true, "user" => currentUser()]);
}
