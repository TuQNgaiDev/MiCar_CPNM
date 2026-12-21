<?php
/** Simplified, explicitly simulated payment workflow. Physical evidence remains real app data. */
function simpleFlow(array $booking): bool
{
    return (int) (json_decode($booking["data"], true)["flowVersion"] ?? 0) ===
        2;
}
function flowEvent(
    string $bookingId,
    string $action,
    array $data = [],
    ?string $actor = null,
): void {
    query(
        "INSERT INTO booking_events(booking_id,actor_id,action,data) VALUES(?,?,?,?::jsonb)",
        [$bookingId, $actor, $action, json_encode($data)],
    );
}
function flowPlan(array $b, string $type, ?array $request = null): array
{
    $vehicle = json_decode(
        query("SELECT data FROM vehicles WHERE id=?", [
            $b["car_id"],
        ])->fetchColumn(),
        true,
    );
    $info = json_decode($b["data"], true);
    $start =
        $request["scheduled_start"] ??
        ($type === "DELIVERY" ? $b["pickup_at"] : $b["return_at"]);
    $end =
        $request["scheduled_end"] ?? date(DATE_ATOM, strtotime($start) + 3600);
    $mode =
        $request["mode"] ??
        (($info["deliveryMode"] ?? "pickup") === "delivery"
            ? "AT_ADDRESS"
            : "AT_STORE");
    $address =
        $request["address"] ??
        ($mode === "AT_ADDRESS"
            ? $info["deliveryAddress"] ?? ""
            : $vehicle["address"] ?? "");
    if (trim($address) === "") {
        throw new DomainException(
            "Đơn thiếu địa chỉ giao/nhận. Cần kiểm tra thông tin đơn.",
        );
    }
    $attempt = (int) query(
        "SELECT COALESCE(max(attempt_no),0)+1 FROM logistics_tasks WHERE booking_id=? AND type=?",
        [$b["id"], $type],
    )->fetchColumn();
    return query(
        "INSERT INTO logistics_tasks(booking_id,type,attempt_no,mode,address,depot_address,contact_name,contact_phone,scheduled_start,scheduled_end) VALUES(?,?,?,?,?,?,?,?,?,?) RETURNING *",
        [
            $b["id"],
            $type,
            $attempt,
            $mode,
            $address,
            $type === "PICKUP" ? $vehicle["address"] ?? $address : null,
            $info["renterName"],
            $info["renterPhone"],
            $start,
            $end,
        ],
    )->fetch(PDO::FETCH_ASSOC);
}
function flowPayment(array $b, array $user): never
{
    if (
        in_array($b["status"], ["confirmed", "ongoing", "completed"], true) &&
        $b["payment_status"] === "paid"
    ) {
        db()->commit();
        respond([
            "ok" => true,
            "message" => "Đơn đã được xác nhận trong chế độ demo.",
        ]);
    }
    if ($b["status"] !== "pending" || strtotime($b["expires_at"]) <= time()) {
        fail("Đơn đã hết thời gian giữ chỗ. Hãy tạo đơn mới.", 409);
    }
    $info = json_decode($b["data"], true);
    query(
        "INSERT INTO payments(booking_id,kind,amount,actor_id) VALUES(?,'deposit',?,?)",
        [$b["id"], $info["depositAmount"], $user["id"]],
    );
    query(
        "UPDATE bookings SET status='confirmed',payment_status='paid',dispatch_ready=true,data=data || ?::jsonb WHERE id=?",
        [
            json_encode([
                "paymentReportedAt" => date(DATE_ATOM),
                "demoPayment" => true,
                "confirmedAt" => date(DATE_ATOM),
            ]),
            $b["id"],
        ],
    );
    if (
        !query("SELECT order_id FROM logistics_contracts WHERE order_id=?", [
            $b["rental_order_id"],
        ])->fetchColumn()
    ) {
        query(
            "INSERT INTO logistics_contracts(order_id,reference,status,signer_id,signed_at) VALUES(?,?,'SIGNED',?,clock_timestamp())",
            [
                $b["rental_order_id"],
                "DEMO-" . $b["rental_order_id"],
                $b["user_id"],
            ],
        );
    }
    $b["status"] = "confirmed";
    flowPlan($b, "DELIVERY");
    flowEvent(
        $b["id"],
        "demo_confirmed",
        ["notice" => "Mô phỏng khoản giữ chỗ, không xác minh tiền ngân hàng."],
        $user["id"],
    );
    db()->commit();
    respond([
        "ok" => true,
        "message" => "Demo: đã xác nhận đơn. Đơn đang chờ phân công nhân viên.",
        "confirmed" => true,
    ]);
}
function flowAvailable(array $task): array
{
    return query(
        "SELECT u.id,u.profile->>'fullName' AS name,u.email FROM users u WHERE u.role='staff' AND u.logistics_active AND u.id<>(SELECT user_id FROM bookings WHERE id=?) AND NOT EXISTS(SELECT 1 FROM logistics_tasks t WHERE t.employee_id=u.id AND t.id<>? AND t.status IN ('ASSIGNED','IN_PROGRESS','RECEIVED') AND (t.scheduled_start<? AND t.scheduled_end>? OR t.status IN ('IN_PROGRESS','RECEIVED'))) ORDER BY (SELECT count(*) FROM logistics_tasks h WHERE h.employee_id=u.id),u.id",
        [
            $task["booking_id"],
            $task["id"],
            $task["scheduled_end"],
            $task["scheduled_start"],
        ],
    )->fetchAll(PDO::FETCH_ASSOC);
}
function flowAssign(
    array $task,
    string $employee,
    ?string $actor,
    bool $auto = false,
): void {
    if (!in_array($task["status"], ["PLANNED", "ASSIGNED"], true)) {
        fail("Chỉ đổi nhân viên trước khi bắt đầu.", 409);
    }
    if (
        !in_array(
            $employee,
            array_map(fn($e) => (string) $e["id"], flowAvailable($task)),
            true,
        )
    ) {
        fail("Nhân viên không trống hoặc đã tạm ngừng hoạt động.", 409);
    }
    $b = query(
        "SELECT b.*,v.availability_state FROM bookings b JOIN vehicles v ON v.id=b.car_id WHERE b.id=?",
        [$task["booking_id"]],
    )->fetch(PDO::FETCH_ASSOC);
    if (
        $task["type"] === "DELIVERY" &&
        ($b["availability_state"] !== "READY" || !$b["dispatch_ready"])
    ) {
        fail("Xe chưa sẵn sàng để giao.", 409);
    }
    query(
        "UPDATE logistics_tasks SET employee_id=?,status='ASSIGNED' WHERE id=?",
        [$employee, $task["id"]],
    );
    if ($task["type"] === "DELIVERY") {
        query("UPDATE bookings SET assigned_to=? WHERE id=?", [
            $employee,
            $b["id"],
        ]);
    }
    flowEvent(
        $b["id"],
        $auto ? "auto_assigned" : "assigned_delivery",
        [
            "taskId" => $task["id"],
            "employeeId" => $employee,
            "type" => $task["type"],
        ],
        $actor,
    );
}
function flowAutoAssign(): int
{
    $count = 0;
    db()->beginTransaction();
    query("SELECT pg_advisory_xact_lock(7246001)");
    try {
        $tasks = query(
            "SELECT t.* FROM logistics_tasks t JOIN bookings b ON b.id=t.booking_id JOIN vehicles v ON v.id=b.car_id WHERE b.data->>'flowVersion'='2' AND t.status='PLANNED' AND t.type='DELIVERY' AND b.created_at<=now()-interval '60 minutes' AND b.status='confirmed' AND b.dispatch_ready AND v.availability_state='READY' ORDER BY b.created_at,t.id",
        )->fetchAll(PDO::FETCH_ASSOC);
        foreach ($tasks as $t) {
            $people = flowAvailable($t);
            if (!$people) {
                continue;
            }
            flowAssign($t, (string) $people[0]["id"], null, true);
            $count++;
        }
        db()->commit();
        return $count;
    } catch (Throwable $e) {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
        throw $e;
    }
}
function flowComplete(array $task, array $b, array $user): void
{
    $now = query("SELECT clock_timestamp()")->fetchColumn();
    if ($task["type"] === "DELIVERY") {
        query(
            "UPDATE logistics_tasks SET status='COMPLETED',handover_at=?,completed_at=? WHERE id=?",
            [$now, $now, $task["id"]],
        );
        query(
            "UPDATE bookings SET status='ongoing',delivery_status='delivered',data=data || ?::jsonb WHERE id=?",
            [json_encode(["receivedAt" => $now]), $b["id"]],
        );
        flowEvent(
            $b["id"],
            "customer_received",
            ["taskId" => $task["id"]],
            $user["id"],
        );
    } else {
        query(
            "UPDATE logistics_tasks SET status='RECEIVED',handover_at=? WHERE id=?",
            [$now, $task["id"]],
        );
        query("UPDATE bookings SET data=data || ?::jsonb WHERE id=?", [
            json_encode(["customerReturnedAt" => $now]),
            $b["id"],
        ]);
        flowEvent(
            $b["id"],
            "customer_returned",
            ["taskId" => $task["id"]],
            $user["id"],
        );
        if ($task["mode"] === "AT_STORE") {
            flowDepot(
                $task,
                $b,
                $task["receipt_condition"] ?? "NEEDS_INSPECTION",
                $user,
            );
        }
    }
}
function flowSettle(array $b, ?string $actor): void
{
    $current = query("SELECT * FROM bookings WHERE id=?", [$b["id"]])->fetch(
        PDO::FETCH_ASSOC,
    );
    $info = json_decode($current["data"], true);
    if (
        $current["status"] === "ongoing" &&
        !empty($info["balancePaid"]) &&
        query(
            "SELECT id FROM logistics_tasks WHERE booking_id=? AND type='PICKUP' AND status='COMPLETED'",
            [$b["id"]],
        )->fetchColumn()
    ) {
        query(
            "UPDATE bookings SET status='completed',data=data || ?::jsonb WHERE id=?",
            [
                json_encode([
                    "settledAt" => date(DATE_ATOM),
                    "settledBy" => $actor,
                ]),
                $b["id"],
            ],
        );
        flowEvent($b["id"], "order_completed", [], $actor);
    }
}
function flowDepot(array $task, array $b, string $condition, array $user): void
{
    if (
        !in_array(
            $condition,
            ["READY", "NEEDS_INSPECTION", "NEEDS_MAINTENANCE"],
            true,
        )
    ) {
        fail("Chọn tình trạng xe khi về cửa hàng.");
    }
    query(
        "UPDATE logistics_tasks SET status='COMPLETED',completed_at=clock_timestamp(),depot_condition=? WHERE id=?",
        [$condition, $task["id"]],
    );
    query(
        "UPDATE bookings SET dispatch_ready=?,data=data || ?::jsonb WHERE id=?",
        [
            $condition === "READY" ? "true" : "false",
            json_encode([
                "returnedAt" => date(DATE_ATOM),
                "depotCondition" => $condition,
            ]),
            $b["id"],
        ],
    );
    query("UPDATE vehicles SET availability_state=? WHERE id=?", [
        $condition,
        $b["car_id"],
    ]);
    flowEvent(
        $b["id"],
        "depot_received",
        ["condition" => $condition],
        $user["id"],
    );
    flowSettle($b, $user["id"]);
}
function flowAction(array $data = []): never
{
    $user = requireUser();
    if ($_SERVER["REQUEST_METHOD"] === "GET") {
        flowAutoAssign();
        $bundle = logisticsBundle($user);
        // Retain older records as read-only history without inventing inspection evidence.
        $known = array_column($bundle["items"], "id");
        $historic = query(
            "SELECT b.*,v.data AS vehicle_data FROM bookings b JOIN vehicles v ON v.id=b.car_id WHERE NOT b.logistics_enabled AND (?='admin' OR b.user_id=? OR b.assigned_to=?) ORDER BY b.created_at DESC",
            [$user["role"], $user["id"], $user["id"]],
        )->fetchAll(PDO::FETCH_ASSOC);
        foreach ($historic as $row) {
            $item = bookingView($row);
            $item["tasks"] = [];
            $item["returnRequests"] = [];
            $item["historic"] = true;
            $bundle["items"][] = $item;
        }

        foreach ($bundle["items"] as &$item) {
            foreach ($item["tasks"] as &$t) {
                $t["availableEmployees"] =
                    $user["role"] === "admin" &&
                    in_array($t["status"], ["PLANNED", "ASSIGNED"], true)
                        ? flowAvailable($t)
                        : [];
            }
            unset($t);
            $item["events"] = query(
                "SELECT action,created_at,data FROM booking_events WHERE booking_id=? ORDER BY id",
                [$item["id"]],
            )->fetchAll(PDO::FETCH_ASSOC);
        }
        unset($item);
        respond($bundle);
    }
    $op = $data["operation"] ?? "";
    logisticsTransaction($user);
    if ($op === "balance") {
        $b = logisticsBooking((string) ($data["bookingId"] ?? ""), $user);
        $info = json_decode($b["data"], true);
        $assigned = query(
            "SELECT id FROM logistics_tasks WHERE booking_id=? AND employee_id=? AND status IN ('IN_PROGRESS','RECEIVED','COMPLETED') LIMIT 1",
            [$b["id"], $user["id"]],
        )->fetchColumn();
        if (
            (!$assigned ||
                !in_array($user["role"], ["staff", "admin"], true)) &&
            $user["role"] !== "admin"
        ) {
            fail("Chỉ nhân viên phụ trách ghi nhận thu tiền.", 403);
        }
        if (
            !in_array($b["status"], ["confirmed", "ongoing", "completed"], true)
        ) {
            fail("Đơn không thể thu khoản còn lại.", 409);
        }
        if (empty($info["balancePaid"])) {
            query(
                "INSERT INTO payments(booking_id,kind,amount,actor_id) VALUES(?,'balance',?,?)",
                [
                    $b["id"],
                    max(0, $info["totalAmount"] - $info["depositAmount"]),
                    $user["id"],
                ],
            );
            query("UPDATE bookings SET data=data || ?::jsonb WHERE id=?", [
                json_encode([
                    "balancePaid" => true,
                    "balancePaidAt" => date(DATE_ATOM),
                ]),
                $b["id"],
            ]);
            flowEvent($b["id"], "balance_received", [], $user["id"]);
        }
        flowSettle($b, $user["id"]);
    } elseif ($op === "planReturn") {
        requireAdmin();
        $b = logisticsBooking((string) ($data["bookingId"] ?? ""), $user, true);
        $req =
            query(
                "SELECT * FROM logistics_return_requests WHERE booking_id=? AND status='PENDING' ORDER BY id LIMIT 1",
                [$b["id"]],
            )->fetch(PDO::FETCH_ASSOC) ?:
            null;
        $task = flowPlan($b, "PICKUP", $req);
        if (!empty($data["employeeId"])) {
            flowAssign($task, (string) $data["employeeId"], $user["id"]);
        }
        if ($req) {
            query(
                "UPDATE logistics_return_requests SET status='APPROVED',task_id=?,resolved_at=clock_timestamp(),resolution='Đã sắp xếp nhận xe' WHERE id=?",
                [$task["id"], $req["id"]],
            );
        }
        flowEvent(
            $b["id"],
            "return_planned",
            ["taskId" => $task["id"]],
            $user["id"],
        );
    } else {
        [$task, $b] = logisticsTask((string) ($data["taskId"] ?? ""), $user);
        $employee =
            (string) $task["employee_id"] === $user["id"] &&
            in_array($user["role"], ["staff", "admin"], true);
        $owner = (string) $b["user_id"] === $user["id"];
        if ($op === "assign") {
            requireAdmin();
            flowAssign(
                $task,
                (string) ($data["employeeId"] ?? ""),
                $user["id"],
            );
        } elseif ($op === "start") {
            if (!$employee) {
                fail("Chỉ nhân viên được phân công bắt đầu công việc.", 403);
            }
            query(
                "UPDATE logistics_tasks SET status='IN_PROGRESS',started_at=clock_timestamp() WHERE id=?",
                [$task["id"]],
            );
            if ($task["type"] === "DELIVERY") {
                query("UPDATE bookings SET data=data || ?::jsonb WHERE id=?", [
                    json_encode(["deliveryStartedAt" => date(DATE_ATOM)]),
                    $b["id"],
                ]);
            }
            flowEvent(
                $b["id"],
                $task["type"] === "DELIVERY"
                    ? "delivery_started"
                    : "pickup_started",
                ["taskId" => $task["id"]],
                $user["id"],
            );
        } elseif ($op === "submit") {
            if (!$employee) {
                fail("Chỉ nhân viên phụ trách gửi biên bản.", 403);
            }
            if ($task["status"] !== "IN_PROGRESS") {
                fail("Công việc chưa ở bước bàn giao.", 409);
            }
            if (
                query(
                    "SELECT task_id FROM logistics_confirmations WHERE task_id=? AND role='EMPLOYEE'",
                    [$task["id"]],
                )->fetchColumn()
            ) {
                db()->commit();
                respond(["ok" => true]);
            }
            if ($task["type"] === "PICKUP" && $task["mode"] === "AT_STORE") {
                $condition = $data["condition"] ?? "";
                if (
                    !in_array(
                        $condition,
                        ["READY", "NEEDS_INSPECTION", "NEEDS_MAINTENANCE"],
                        true,
                    )
                ) {
                    fail("Chọn tình trạng xe khi nhận tại cửa hàng.");
                }
                query(
                    "UPDATE logistics_tasks SET receipt_condition=? WHERE id=?",
                    [$condition, $task["id"]],
                );
            }
            if (
                !query(
                    "SELECT task_id FROM logistics_confirmations WHERE task_id=? AND role='EMPLOYEE'",
                    [$task["id"]],
                )->fetchColumn()
            ) {
                query(
                    "INSERT INTO logistics_confirmations(task_id,role,user_id,actor_name) VALUES(?,'EMPLOYEE',?,?)",
                    [
                        $task["id"],
                        $user["id"],
                        $user["fullName"] ?? $user["email"],
                    ],
                );
            }
            flowEvent(
                $b["id"],
                "report_submitted",
                ["taskId" => $task["id"], "type" => $task["type"]],
                $user["id"],
            );
        } elseif ($op === "customerConfirm") {
            if (!$owner) {
                fail("Chỉ khách của đơn được xác nhận biên bản.", 403);
            }
            if (in_array($task["status"], ["COMPLETED", "RECEIVED"], true)) {
                db()->commit();
                respond(["ok" => true]);
            }
            if (
                !query(
                    "SELECT task_id FROM logistics_confirmations WHERE task_id=? AND role='EMPLOYEE'",
                    [$task["id"]],
                )->fetchColumn()
            ) {
                fail("Nhân viên chưa gửi biên bản.", 409);
            }
            query(
                "INSERT INTO logistics_confirmations(task_id,role,user_id,actor_name) VALUES(?,'CUSTOMER',?,?)",
                [$task["id"], $user["id"], $user["fullName"] ?? $user["email"]],
            );
            flowComplete($task, $b, $user);
        } elseif ($op === "review") {
            if (!$owner) {
                fail("Chỉ khách của đơn được yêu cầu kiểm tra lại.", 403);
            }
            required($data, ["reason"]);
            if (mb_strlen($data["reason"]) > 1000) {
                fail("Lý do tối đa 1000 ký tự.");
            }
            if (
                $task["status"] !== "IN_PROGRESS" ||
                !query(
                    "SELECT role FROM logistics_confirmations WHERE task_id=? AND role='EMPLOYEE'",
                    [$task["id"]],
                )->fetchColumn()
            ) {
                fail("Không có biên bản đang chờ kiểm tra.", 409);
            }
            query(
                "UPDATE logistics_tasks SET status='FAILED',reason=? WHERE id=?",
                [
                    "Khách yêu cầu kiểm tra lại: " . trim($data["reason"]),
                    $task["id"],
                ],
            );
            $attempt = (int) query(
                "SELECT max(attempt_no)+1 FROM logistics_tasks WHERE booking_id=? AND type=?",
                [$b["id"], $task["type"]],
            )->fetchColumn();
            $new = query(
                "INSERT INTO logistics_tasks(booking_id,type,attempt_no,mode,address,depot_address,contact_name,contact_phone,scheduled_start,scheduled_end,employee_id,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,'ASSIGNED') RETURNING id",
                [
                    $b["id"],
                    $task["type"],
                    $attempt,
                    $task["mode"],
                    $task["address"],
                    $task["depot_address"],
                    $task["contact_name"],
                    $task["contact_phone"],
                    $task["scheduled_start"],
                    $task["scheduled_end"],
                    $task["employee_id"],
                ],
            )->fetchColumn();
            query(
                "UPDATE logistics_tasks SET status='IN_PROGRESS',started_at=clock_timestamp() WHERE id=?",
                [$new],
            );
            // New editable revision keeps old evidence immutable. Copy the inspection, not confirmations/photos.
            query(
                "INSERT INTO logistics_inspections(task_id,odometer_km,fuel_percent,condition_note,accessories_note,damage_note) SELECT ?,odometer_km,fuel_percent,condition_note,accessories_note,damage_note FROM logistics_inspections WHERE task_id=?",
                [$new, $task["id"]],
            );
            flowEvent(
                $b["id"],
                "report_review",
                [
                    "oldTaskId" => $task["id"],
                    "taskId" => $new,
                    "reason" => trim($data["reason"]),
                ],
                $user["id"],
            );
        } elseif ($op === "depot") {
            if (!$employee) {
                fail("Chỉ nhân viên phụ trách xác nhận xe về.", 403);
            }
            if ($task["status"] !== "RECEIVED") {
                fail("Chưa nhận xe từ khách.", 409);
            }
            flowDepot($task, $b, (string) ($data["condition"] ?? ""), $user);
        } elseif ($op === "retry") {
            requireAdmin();
            if (!in_array($task["status"], ["FAILED", "CANCELLED"], true)) {
                fail("Chỉ lập lại công việc đã thất bại/hủy.", 409);
            }
            flowPlan($b, $task["type"]);
        } elseif ($op === "failed") {
            if (!$employee) {
                fail("Chỉ nhân viên phụ trách báo thất bại.", 403);
            }
            required($data, ["reason"]);
            query(
                "UPDATE logistics_tasks SET status='FAILED',reason=? WHERE id=?",
                [trim($data["reason"]), $task["id"]],
            );
            if ($task["type"] === "DELIVERY") {
                query(
                    "UPDATE bookings SET data=data || '{\"deliveryStartedAt\":null}'::jsonb WHERE id=?",
                    [$b["id"]],
                );
            }
            flowEvent(
                $b["id"],
                "delivery_failed",
                ["reason" => trim($data["reason"]), "taskId" => $task["id"]],
                $user["id"],
            );
        } else {
            fail("Thao tác không hợp lệ.", 404);
        }
    }
    db()->commit();
    respond(["ok" => true]);
}
