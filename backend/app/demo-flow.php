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
    if(($info['feePolicy']['version'] ?? 1)>=2)assertServiceHours($mode,new DateTimeImmutable($start));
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
            $type === "PICKUP"
                ? $request["depot_address"] ?? ($vehicle["address"] ?? $address)
                : null,
            $request["contact_name"] ?? $info["renterName"],
            $request["contact_phone"] ?? $info["renterPhone"],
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
            "message" => "Đã ghi nhận tiền giữ chỗ và xác nhận đơn.",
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
    if (
        $task["type"] === "PICKUP" &&
        query(
            "SELECT id FROM logistics_return_requests WHERE booking_id=? AND status='PENDING' LIMIT 1",
            [$task["booking_id"]],
        )->fetchColumn()
    ) {
        fail("Hãy xử lý đề nghị đổi lịch trước khi phân công.", 409);
    }
    $b = query(
        "SELECT b.*,v.availability_state FROM bookings b JOIN vehicles v ON v.id=b.car_id WHERE b.id=?",
        [$task["booking_id"]],
    )->fetch(PDO::FETCH_ASSOC);
    if ($task["type"] === "DELIVERY" && $b["cancel_requested"]) {
        fail("Đơn đang chờ xử lý yêu cầu hủy.", 409);
    }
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
            "SELECT t.* FROM logistics_tasks t JOIN bookings b ON b.id=t.booking_id JOIN vehicles v ON v.id=b.car_id WHERE b.data->>'flowVersion'='2' AND t.status='PLANNED' AND t.type='DELIVERY' AND b.created_at<=now()-interval '60 minutes' AND b.status='confirmed' AND NOT b.cancel_requested AND b.dispatch_ready AND v.availability_state='READY' ORDER BY b.created_at,t.id",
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
function flowAssessReturn(array $task, array $b, array $user, array $data): void
{
    $info = json_decode($b["data"], true);
    if (empty($info["feePolicy"])) {
        return;
    }
    $receipt =
        $info["returnReceiptAt"] ??
        query("SELECT clock_timestamp()")->fetchColumn();
    $out = query(
        "SELECT i.odometer_km FROM logistics_tasks t JOIN logistics_inspections i ON i.task_id=t.id WHERE t.booking_id=? AND t.type='DELIVERY' AND t.status='COMPLETED' ORDER BY t.id DESC LIMIT 1",
        [$b["id"]],
    )->fetchColumn();
    $in = query(
        "SELECT odometer_km FROM logistics_inspections WHERE task_id=?",
        [$task["id"]],
    )->fetchColumn();
    if ($out === false || $in === false) {
        fail("Thiếu biên bản số km giao/nhận để đối chiếu phụ phí.", 409);
    }
    $fees = rentalSurcharges(
        (int) $info["days"],
        (float) $out,
        (float) $in,
        strtotime($b["return_at"]),
        strtotime($receipt),
        $info["feePolicy"],
    );
    if(($info['feePolicy']['version'] ?? 1)>=2){
        $fuelOut=query("SELECT i.fuel_percent FROM logistics_tasks t JOIN logistics_inspections i ON i.task_id=t.id WHERE t.booking_id=? AND t.type='DELIVERY' AND t.status='COMPLETED' ORDER BY t.id DESC LIMIT 1",[$b['id']])->fetchColumn();
        $fuelIn=query('SELECT fuel_percent FROM logistics_inspections WHERE task_id=?',[$task['id']])->fetchColumn();
        if($fuelOut===false || $fuelIn===false)fail('Thiếu mức nhiên liệu giao/nhận để đối chiếu.',409);
        $fuel=fuelSurcharge((int)$fuelOut,(int)$fuelIn,$info['feePolicy']);
        $fees=array_merge($fees,$fuel);$fees['total']+=$fuel['fuelFee'];
    }
    $dirty = filter_var(
        $data["dirty"] ?? false,
        FILTER_VALIDATE_BOOLEAN,
        FILTER_NULL_ON_FAILURE,
    );
    $damage = filter_var($data["damageFee"] ?? 0, FILTER_VALIDATE_INT);
    if (
        $dirty === null ||
        $damage === false ||
        $damage < 0 ||
        $damage > 100000000
    ) {
        fail("Kiểm tra phí vệ sinh và thiệt hại (từ 0 đến 100 triệu đồng).");
    }
    $reason = (string) query(
        "SELECT damage_note FROM logistics_inspections WHERE task_id=?",
        [$task["id"]],
    )->fetchColumn();
    if (
        $damage > 0 &&
        (mb_strlen(trim($reason)) < 5 ||
            in_array(
                mb_strtolower(trim($reason)),
                ["không có", "none", "khong co"],
                true,
            ))
    ) {
        fail(
            "Ghi rõ thiệt hại tính phí trong mục hư hỏng và đính kèm ảnh đối chiếu.",
        );
    }
    $fees["cleaningFee"] = $dirty
        ? (int) ($info["feePolicy"]["cleaningFee"] ?? 200000)
        : 0;
    $fees["damageFee"] = $damage;
    $fees["damageReason"] = $damage > 0 ? $reason : "";
    $fees["total"] += $fees["cleaningFee"] + $damage;
    $fees += [
        "taskId" => $task["id"],
        "receivedAt" => $receipt,
        "policy" => $info["feePolicy"],
    ];
    query("UPDATE bookings SET data=data || ?::jsonb WHERE id=?", [
        json_encode(["returnReceiptAt" => $receipt, "feeAssessment" => $fees]),
        $b["id"],
    ]);
    flowEvent($b["id"], "return_fees_assessed", $fees, $user["id"]);
}
function flowAssertTaskTime(array $task, array $b): void
{
    if((json_decode($b['data'],true)['feePolicy']['version'] ?? 1)>=2){
        assertServiceHours($task['mode'],new DateTimeImmutable($task['scheduled_start']));
        assertServiceHours($task['mode'],new DateTimeImmutable());
    }
    $scheduled=strtotime($task['scheduled_start']);
    if ($task['type']==='DELIVERY') $scheduled=max($scheduled,strtotime($b['pickup_at']));
    if ($scheduled>time()) fail('Chưa đến lịch '.($task['type']==='DELIVERY'?'giao xe':'nhận xe trả').': '.date('H:i d/m/Y',$scheduled).'.',409);
}
function flowComplete(array $task, array $b, array $user): void
{
    flowAssertTaskTime($task,$b);
    $now = query("SELECT clock_timestamp()")->fetchColumn();
    if ($task["type"] === "DELIVERY") {
        if (strtotime($b['pickup_at'])>time()) fail('Chưa đến giờ bàn giao xe theo đơn thuê.',409);
        assertVehicleRecovered($b['car_id'],$b['id']);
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
                true,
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
        ((int) ($info["feeAssessment"]["total"] ?? 0) === 0 ||
            !empty($info["surchargePaid"])) &&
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
function flowDepot(array $task, array $b, string $condition, array $user, bool $automatic = false): void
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
    $receiver = $automatic ? query("SELECT user_id,actor_name,confirmed_at FROM logistics_confirmations WHERE task_id=? AND role='EMPLOYEE'",[$task['id']])->fetch(PDO::FETCH_ASSOC) : null;
    flowEvent(
        $b["id"],
        "depot_received",
        ["condition" => $condition, 'automatic'=>$automatic, 'receivedBy'=>$receiver['user_id'] ?? $user['id'], 'receiverName'=>$receiver['actor_name'] ?? ($user['fullName'] ?? $user['email'] ?? ''), 'staffConfirmedAt'=>$receiver['confirmed_at'] ?? null, 'triggeredBy'=>$user['id']],
        $automatic ? null : $user["id"],
    );
    flowSettle($b, $automatic ? null : $user["id"]);
}
/** Cancellation stays available only before any delivery attempt starts. */
function flowBeforeDelivery(array $b): void
{
    if (
        !in_array($b["status"], ["pending", "confirmed"], true) ||
        query(
            "SELECT id FROM logistics_tasks WHERE booking_id=? AND type='DELIVERY' AND started_at IS NOT NULL LIMIT 1",
            [$b["id"]],
        )->fetchColumn()
    ) {
        fail(
            "Xe đã bắt đầu giao hoặc đơn đã kết thúc; không thể hủy đơn.",
            409,
        );
    }
}
function flowReason(array $data): string
{
    required($data, ["reason"]);
    $reason = trim($data["reason"]);
    if ($reason === "" || mb_strlen($reason) > 1000) {
        fail("Nhập lý do từ 1 đến 1000 ký tự.");
    }
    return $reason;
}
function flowRequestCancel(array $b, array $user, array $data): void
{
    if ((string) $b["user_id"] !== $user["id"]) {
        fail("Chỉ khách của đơn được yêu cầu hủy.", 403);
    }
    flowBeforeDelivery($b);
    if ($b["status"] === "pending" && strtotime($b["expires_at"]) <= time()) {
        fail("Đơn đã hết thời gian giữ chỗ.", 409);
    }
    $reason = flowReason($data);
    if ($b["cancel_requested"]) {
        return;
    }
    query(
        "UPDATE bookings SET status=?,cancel_requested=?,data=data || ?::jsonb WHERE id=?",
        [
            $b["status"] === "pending" ? "cancelled" : "confirmed",
            $b["status"] === "confirmed" ? "true" : "false",
            json_encode([
                "cancelReason" => $reason,
                "cancelResolution" => null,
                "cancelRequestedAt" => query(
                    "SELECT clock_timestamp()",
                )->fetchColumn(),
            ]),
            $b["id"],
        ],
    );
    flowEvent(
        $b["id"],
        $b["status"] === "pending" ? "order_cancelled" : "cancel_requested",
        ["reason" => $reason],
        $user["id"],
    );
}
function flowCancelDecision(array $b, array $user, array $data): void
{
    requireAdmin();
    flowBeforeDelivery($b);
    if (!$b["cancel_requested"]) {
        fail("Không có yêu cầu hủy đang chờ.", 409);
    }
    $currentInfo = json_decode($b["data"], true);
    if (
        isset($data["cancelRequestedAt"]) &&
        $data["cancelRequestedAt"] !==
            ($currentInfo["cancelRequestedAt"] ?? null)
    ) {
        fail("Yêu cầu hủy đã thay đổi; hãy tải lại trước khi xử lý.", 409);
    }
    $reason = flowReason($data);
    $decision = $data["decision"] ?? "";
    if (!in_array($decision, ["approve", "reject"], true)) {
        fail("Quyết định không hợp lệ.");
    }
    if ($decision === "reject") {
        query(
            "UPDATE bookings SET cancel_requested=false,data=data || ?::jsonb WHERE id=?",
            [json_encode(["cancelResolution" => $reason]), $b["id"]],
        );
        flowEvent(
            $b["id"],
            "cancel_rejected",
            ["reason" => $reason],
            $user["id"],
        );
        return;
    }
    $info = json_decode($b["data"], true);
    $paid = query(
        "SELECT COALESCE(sum(amount) FILTER(WHERE kind='deposit'),0) AS deposit,COALESCE(sum(amount) FILTER(WHERE kind='balance'),0) AS balance FROM payments WHERE booking_id=?",
        [$b["id"]],
    )->fetch(PDO::FETCH_ASSOC);
    $reference = min(
        time(),
        strtotime($info["cancelRequestedAt"] ?? "") ?: time(),
    );
    $refund = refundBreakdown(
        (int) $paid["deposit"],
        (int) $paid["balance"],
        strtotime($b["pickup_at"]) - $reference,
    );
    $refund += [
        "cancelResolution" => $reason,
        "cancellationEffectiveAt" => date(DATE_ATOM, $reference),
    ];
    query(
        "UPDATE bookings SET status='cancelled',cancel_requested=false,data=data || ?::jsonb WHERE id=?",
        [json_encode($refund), $b["id"]],
    );
    flowEvent(
        $b["id"],
        "order_cancelled",
        ["reason" => $reason, "refundAmount" => $refund["refundAmount"]],
        $user["id"],
    );
}
function flowRefund(array $b, array $user): void
{
    requireAdmin();
    $info = json_decode($b["data"], true);
    if (
        $b["status"] !== "cancelled" ||
        !in_array($b["payment_status"], ["paid", "refunded"], true)
    ) {
        fail("Đơn không có khoản hoàn cần ghi nhận.", 409);
    }
    if ($b["payment_status"] === "refunded") {
        return;
    }
    query(
        "INSERT INTO payments(booking_id,kind,amount,actor_id) VALUES(?,'refund',?,?)",
        [$b["id"], (int) ($info["refundAmount"] ?? 0), $user["id"]],
    );
    query("UPDATE bookings SET payment_status='refunded' WHERE id=?", [
        $b["id"],
    ]);
    flowEvent(
        $b["id"],
        "refund_recorded",
        ["amount" => (int) ($info["refundAmount"] ?? 0), "demo" => true],
        $user["id"],
    );
}
function flowChangeReturn(array $user, array $data, bool $withdraw): void
{
    $request = query("SELECT * FROM logistics_return_requests WHERE id=?", [
        $data["requestId"] ?? 0,
    ])->fetch(PDO::FETCH_ASSOC);
    if (!$request) {
        fail("Không tìm thấy đề nghị trả xe.", 404);
    }
    $b = logisticsBooking($request["booking_id"], $user);
    if ((string) $b["user_id"] !== $user["id"]) {
        fail("Chỉ chủ đơn được sửa/rút đề nghị.", 403);
    }
    if ($request["status"] !== "PENDING" || $b["status"] !== "ongoing") {
        fail("Đề nghị đã được xử lý; hãy gửi đề nghị đổi lịch mới.", 409);
    }
    if (
        query(
            "SELECT id FROM logistics_tasks WHERE booking_id=? AND type='PICKUP' AND status IN ('IN_PROGRESS','RECEIVED','COMPLETED') LIMIT 1",
            [$b["id"]],
        )->fetchColumn()
    ) {
        fail("Nhân viên đã bắt đầu nhận xe; không thể đổi lịch trên web.", 409);
    }
    if (
        isset($data["requestUpdatedAt"]) &&
        $data["requestUpdatedAt"] !== $request["updated_at"]
    ) {
        fail("Đề nghị đã được cập nhật ở phiên khác; hãy tải lại.", 409);
    }
    if ($withdraw) {
        query(
            "UPDATE logistics_return_requests SET status='WITHDRAWN',updated_at=clock_timestamp(),resolved_at=clock_timestamp(),resolution='Khách rút đề nghị' WHERE id=?",
            [$request["id"]],
        );
        flowEvent(
            $b["id"],
            "return_withdrawn",
            ["requestId" => $request["id"]],
            $user["id"],
        );
        return;
    }
    [$start, $end] = logisticsSchedule($data);
    assertServiceHours((string)($data['mode'] ?? ''),new DateTimeImmutable($start));
    $address = ($data['mode'] ?? '')==='AT_STORE' ? trim(json_decode($b['vehicle_data'],true)['address'] ?? '') : trim($data["address"] ?? "");
    $note = trim($data["note"] ?? "");
    if (
        strtotime($start) < time() ||
        !in_array($data["mode"] ?? "", ["AT_STORE", "AT_ADDRESS"], true) ||
        $address === "" ||
        mb_strlen($address) > 2000 ||
        mb_strlen($note) > 2000
    ) {
        fail(
            "Kiểm tra lịch, hình thức, địa chỉ và ghi chú (tối đa 2000 ký tự).",
        );
    }
    query(
        "UPDATE logistics_return_requests SET scheduled_start=?,scheduled_end=?,mode=?,address=?,note=?,updated_at=clock_timestamp() WHERE id=?",
        [$start, $end, $data["mode"], $address, $note, $request["id"]],
    );
    flowEvent(
        $b["id"],
        "return_updated",
        [
            "requestId" => $request["id"],
            "before" => $request,
            "after" => [
                "scheduled_start" => $start,
                "scheduled_end" => $end,
                "mode" => $data["mode"],
                "address" => $address,
                "note" => $note,
            ],
        ],
        $user["id"],
    );
}

function flowAction(array $data = []): never
{
    $user = requireUser();
    expireBookings();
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

        $paidByBooking=[];
        $ids=array_column($bundle['items'],'id');
        if($ids){
            $marks=implode(',',array_fill(0,count($ids),'?'));
            foreach(query("SELECT booking_id,kind,sum(amount) AS amount FROM payments WHERE booking_id IN ($marks) GROUP BY booking_id,kind",$ids)->fetchAll(PDO::FETCH_ASSOC) as $payment) $paidByBooking[$payment['booking_id']][$payment['kind']]=(int)$payment['amount'];
        }
        $recoveryWindows = vehicleRecoveryWindows();
        foreach ($bundle["items"] as &$item) {
            $item['financialSummary']=bookingFinancialSummary($item,$paidByBooking[$item['id']] ?? []);
            $window = $recoveryWindows[$item['carId']] ?? null;
            $item['needsRecoveryPlan'] = $item['status']==='ongoing' && empty($item['returnedAt']) && isset($recoveryWindows[$item['carId']]);
            $item['availabilityWarning'] = $item['status']==='confirmed' && $window ? recoveryWarning($window) : '';
            foreach ($item["tasks"] as &$t) {
                $t["availableEmployees"] =
                    $user["role"] === "admin" &&
                    in_array($t["status"], ["PLANNED", "ASSIGNED"], true)
                        ? flowAvailable($t)
                        : [];
            }
            unset($t);
            $item["events"] = query(
                "SELECT e.actor_id,e.action,e.created_at,e.data,u.profile->>'fullName' AS actor FROM booking_events e LEFT JOIN users u ON u.id=e.actor_id WHERE e.booking_id=? ORDER BY e.id",
                [$item["id"]],
            )->fetchAll(PDO::FETCH_ASSOC);
        }
        unset($item);
        respond($bundle);
    }
    $op = $data["operation"] ?? "";
    logisticsTransaction($user);
    if (in_array($op, ["requestCancel", "cancelDecision", "refund"], true)) {
        $b = logisticsBooking((string) ($data["bookingId"] ?? ""), $user);
        if ($op === "requestCancel") {
            flowRequestCancel($b, $user, $data);
        } elseif ($op === "cancelDecision") {
            flowCancelDecision($b, $user, $data);
        } else {
            flowRefund($b, $user);
        }
    } elseif (in_array($op, ["editReturn", "withdrawReturn"], true)) {
        flowChangeReturn($user, $data, $op === "withdrawReturn");
    } elseif ($op === 'recoveryEta') {
        requireAdmin();
        $b=logisticsBooking((string)($data['bookingId'] ?? ''),$user,true);
        $info=json_decode($b['data'],true);
        if ($b['status']!=='ongoing' || !empty($info['returnedAt']) || strtotime($b['return_at'])>=time()) fail('Chỉ cập nhật dự kiến cho xe đang quá hạn chưa về cửa hàng.',409);
        if (($data['expectedVersion'] ?? 'none')!==($info['recoveryExpectedUpdatedAt'] ?? 'none')) fail('Mốc thu hồi đã thay đổi. Tải lại trước khi cập nhật.',409);
        $value=(string)($data['recoveryExpectedAt'] ?? '');
        $at=DateTimeImmutable::createFromFormat('!Y-m-d\TH:i',$value);
        if (!$at || $at->format('Y-m-d\TH:i')!==$value || $at->getTimestamp()<=time()) fail('Chọn mốc dự kiến xe về cửa hàng trong tương lai.');
        $updated=query('SELECT clock_timestamp()')->fetchColumn();
        query('UPDATE bookings SET data=data || ?::jsonb WHERE id=?',[json_encode(['recoveryExpectedAt'=>$at->format(DATE_ATOM),'recoveryExpectedUpdatedAt'=>$updated,'recoveryExpectedBy'=>$user['id']]),$b['id']]);
        flowEvent($b['id'],'recovery_eta_updated',['previous'=>$info['recoveryExpectedAt'] ?? null,'expectedAt'=>$at->format(DATE_ATOM)],$user['id']);
    } elseif ($op === "balance") {
        $b = logisticsBooking((string) ($data["bookingId"] ?? ""), $user);
        if ($b["cancel_requested"]) {
            fail(
                "Đơn đang chờ xử lý yêu cầu hủy; chưa ghi nhận thêm tiền.",
                409,
            );
        }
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
        $extraDue =
            !empty($info["customerReturnedAt"]) && empty($info["surchargePaid"])
                ? (int) ($info["feeAssessment"]["total"] ?? 0)
                : 0;
        $amountDue =
            (empty($info["balancePaid"])
                ? max(0, $info["totalAmount"] - $info["depositAmount"])
                : 0) + $extraDue;
        if (
            $extraDue > 0 &&
            filter_var($data["expectedAmount"] ?? null, FILTER_VALIDATE_INT) !==
                $amountDue
        ) {
            fail(
                "Số tiền cần thu đã thay đổi hoặc có phụ phí mới. Tải lại và đối chiếu trước khi ghi nhận.",
                409,
            );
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
                    "balancePaidBy" => $user["id"],
                ]),
                $b["id"],
            ]);
            flowEvent($b["id"], "balance_received", [], $user["id"]);
        }
        if (
            !empty($info["customerReturnedAt"]) &&
            !empty($info["feeAssessment"]["total"]) &&
            empty($info["surchargePaid"])
        ) {
            query(
                "INSERT INTO payments(booking_id,kind,amount,actor_id) VALUES(?,'surcharge',?,?)",
                [$b["id"], (int) $info["feeAssessment"]["total"], $user["id"]],
            );
            query("UPDATE bookings SET data=data || ?::jsonb WHERE id=?", [
                json_encode([
                    "surchargePaid" => true,
                    "surchargePaidAt" => date(DATE_ATOM),
                    "surchargePaidBy" => $user["id"],
                ]),
                $b["id"],
            ]);
            flowEvent(
                $b["id"],
                "surcharge_received",
                ["amount" => (int) $info["feeAssessment"]["total"]],
                $user["id"],
            );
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
        if (
            isset($data["requestId"]) &&
            (($req ? (string) $req["id"] : "none") !==
                (string) $data["requestId"] ||
                ($req &&
                    isset($data["requestUpdatedAt"]) &&
                    $data["requestUpdatedAt"] !== $req["updated_at"]))
        ) {
            fail(
                "Đề nghị trả xe đã thay đổi; hãy tải lại trước khi duyệt.",
                409,
            );
        }
        if ($b["status"] !== "ongoing") {
            fail("Chỉ sắp xếp nhận trả cho xe đang thuê.", 409);
        }
        $old = query(
            "SELECT * FROM logistics_tasks WHERE booking_id=? AND type='PICKUP' AND status NOT IN ('FAILED','CANCELLED') ORDER BY id DESC LIMIT 1",
            [$b["id"]],
        )->fetch(PDO::FETCH_ASSOC);
        if ($old) {
            if (
                !$req ||
                !in_array($old["status"], ["PLANNED", "ASSIGNED"], true)
            ) {
                fail("Lịch nhận xe đã tồn tại hoặc nhân viên đã bắt đầu.", 409);
            }
            query(
                "UPDATE logistics_tasks SET status='CANCELLED',reason='Áp dụng đề nghị đổi lịch của khách' WHERE id=?",
                [$old["id"]],
            );
        }
        $plan =
            $req ?:
            (query(
                "SELECT * FROM logistics_tasks WHERE booking_id=? AND type='PICKUP' ORDER BY id DESC LIMIT 1",
                [$b["id"]],
            )->fetch(PDO::FETCH_ASSOC) ?:
            null);
        $task = flowPlan($b, "PICKUP", $plan);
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
            if ($task["type"] === "DELIVERY" && $b["cancel_requested"]) {
                fail("Đơn đang chờ xử lý yêu cầu hủy.", 409);
            }
            if (
                $task["type"] === "PICKUP" &&
                query(
                    "SELECT id FROM logistics_return_requests WHERE booking_id=? AND status='PENDING' LIMIT 1",
                    [$b["id"]],
                )->fetchColumn()
            ) {
                fail(
                    "Khách đang đề nghị đổi lịch trả; chờ điều phối xử lý.",
                    409,
                );
            }
            if (!$employee) {
                fail("Chỉ nhân viên được phân công bắt đầu công việc.", 403);
            }
            if ($task['status'] !== 'ASSIGNED') fail('Công việc chưa ở trạng thái có thể bắt đầu.',409);
            flowAssertTaskTime($task,$b);
            if ($task['type']==='DELIVERY') assertVehicleRecovered($b['car_id'],$b['id']);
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
            flowAssertTaskTime($task,$b);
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
            if ($task["type"] === "PICKUP") {
                flowAssessReturn($task, $b, $user, $data);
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
            $feeInfo = json_decode($b["data"], true);
            if (
                $task["type"] === "PICKUP" &&
                !empty($feeInfo["feePolicy"]) &&
                (string) ($feeInfo["feeAssessment"]["taskId"] ?? "") !==
                    (string) $task["id"]
            ) {
                fail("Biên bản chưa có đối chiếu phụ phí hợp lệ.", 409);
            }
            if (
                $task["type"] === "PICKUP" &&
                (int) ($feeInfo["feeAssessment"]["total"] ?? 0) > 0 &&
                filter_var(
                    $data["expectedFeeTotal"] ?? null,
                    FILTER_VALIDATE_INT,
                ) !== (int) $feeInfo["feeAssessment"]["total"]
            ) {
                fail(
                    "Biên bản có phụ phí. Vui lòng tải lại, xem và xác nhận đúng số tiền.",
                    409,
                );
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
            if (
                (string) query(
                    "SELECT id FROM logistics_tasks WHERE booking_id=? AND type=? ORDER BY id DESC LIMIT 1",
                    [$b["id"], $task["type"]],
                )->fetchColumn() !== (string) $task["id"]
            ) {
                fail(
                    "Chỉ lập lại lần thực hiện mới nhất để giữ đúng lịch đã duyệt.",
                    409,
                );
            }
            if (!in_array($task["status"], ["FAILED", "CANCELLED"], true)) {
                fail("Chỉ lập lại công việc đã thất bại/hủy.", 409);
            }
            if (
                query(
                    "SELECT id FROM logistics_tasks WHERE booking_id=? AND type=? AND status NOT IN ('FAILED','CANCELLED') LIMIT 1",
                    [$b["id"], $task["type"]],
                )->fetchColumn()
            ) {
                fail("Đã có công việc thay thế đang mở.", 409);
            }
            if (
                $task["type"] === "PICKUP" &&
                query(
                    "SELECT id FROM logistics_return_requests WHERE booking_id=? AND status='PENDING' LIMIT 1",
                    [$b["id"]],
                )->fetchColumn()
            ) {
                fail("Hãy xử lý đề nghị đổi lịch trả trước.", 409);
            }
            $new = flowPlan($b, $task["type"], $task);
            flowEvent(
                $b["id"],
                "task_retried",
                ["oldTaskId" => $task["id"], "taskId" => $new["id"]],
                $user["id"],
            );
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
