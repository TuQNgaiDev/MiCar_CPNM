<?php
function bookingsAction(string $action, array $data): void
{
    $user = requireUser(str_starts_with($action, "staff"));
    expireBookings();
    if ($action === "bookingEvents") {
        $booking = query(
            "SELECT user_id,assigned_to FROM bookings WHERE id=?",
            [$data["id"] ?? ""],
        )->fetch(PDO::FETCH_ASSOC);
        if (
            !$booking ||
            !(
                $user["role"] === "admin" ||
                (string) $booking["user_id"] === $user["id"] ||
                ($user["role"] === "staff" &&
                    (string) $booking["assigned_to"] === $user["id"])
            )
        ) {
            fail("Không tìm thấy đơn.", 404);
        }
        $events = query(
            "SELECT e.action,e.created_at,e.data,u.profile->>'fullName' AS actor FROM booking_events e LEFT JOIN users u ON u.id=e.actor_id WHERE e.booking_id=? ORDER BY e.created_at,e.id",
            [$data["id"]],
        )->fetchAll(PDO::FETCH_ASSOC);
        respond(["ok" => true, "events" => $events]);
    }
    if ($action === "bookings") {
        $rows = query(
            "SELECT b.*,v.data AS vehicle_data FROM bookings b JOIN vehicles v ON v.id=b.car_id WHERE b.user_id=? ORDER BY b.created_at DESC",
            [$user["id"]],
        )->fetchAll(PDO::FETCH_ASSOC);
        respond(["ok" => true, "bookings" => array_map("bookingView", $rows)]);
    }
    if ($action === "createBooking") {
        $price = quote($data);
        required($data, ["renterName", "renterPhone", "renterEmail"]);
        if (!filter_var($data["renterEmail"], FILTER_VALIDATE_EMAIL)) {
            fail("Email không hợp lệ.");
        }
        if ($price["deliveryMode"] === "delivery") {
            required($data, ["deliveryAddress"]);
        }
        if (
            !in_array(
                $data["paymentMethod"] ?? "",
                ["VietQR", "MoMo", "VNPAY", "Thẻ ATM nội địa"],
                true,
            )
        ) {
            fail("Phương thức thanh toán không hợp lệ.");
        }
        db()->beginTransaction();
        query("SELECT id FROM vehicles WHERE id=? FOR UPDATE", [
            $price["carId"],
        ]);
        $price = quote($data);
        if(!quoteMatches($price,$data)) {
            db()->rollBack();
            respond(['ok'=>false,'code'=>'QUOTE_CHANGED','quote'=>$price,'message'=>'Báo giá đã thay đổi. Hãy kiểm tra số tiền mới và xác nhận lại.'],409);
        }
        $start = $price["pickupDate"] . " " . $price["pickupTime"] . "+07";
        $end = $price["returnDate"] . " " . $price["returnTime"] . "+07";
        $busy = query(
            "SELECT id FROM bookings WHERE car_id=? AND (status IN ('confirmed','ongoing') OR (status='pending' AND expires_at>now())) AND pickup_at<? AND return_at>? LIMIT 1",
            [$price["carId"], $end, $start],
        )->fetchColumn();
        if ($busy) {
            db()->rollBack();
            fail("Xe đã được giữ hoặc đặt trong thời gian này.", 409);
        }
        $safe = array_intersect_key(
            $data,
            array_flip([
                "renterName",
                "renterPhone",
                "renterEmail",
                "renterCccd",
                "renterGplx",
                "deliveryAddress",
                "paymentMethod",
                "note",
            ]),
        );
        $payload = array_merge($safe, $price);
        $id = "MC-" . date("ymd") . "-" . bin2hex(random_bytes(5));
        $row = query(
            "INSERT INTO bookings(id,user_id,car_id,pickup_at,return_at,data) VALUES(?,?,?,?,?,?::jsonb) RETURNING *",
            [
                $id,
                $user["id"],
                $price["carId"],
                $start,
                $end,
                json_encode($payload),
            ],
        )->fetch(PDO::FETCH_ASSOC);
        query(
            "INSERT INTO booking_events(booking_id,actor_id,action) VALUES(?,?,?)",
            [$id, $user["id"], "created"],
        );
        db()->commit();
        respond(["ok" => true, "booking" => bookingView($row)], 201);
    }
    if ($action === "staffBookings") {
        $rows =
            $user["role"] === "admin"
                ? query(
                    "SELECT * FROM bookings ORDER BY created_at DESC",
                )->fetchAll(PDO::FETCH_ASSOC)
                : query(
                    "SELECT * FROM bookings WHERE assigned_to=? OR (assigned_to IS NULL AND status='pending') ORDER BY created_at DESC",
                    [$user["id"]],
                )->fetchAll(PDO::FETCH_ASSOC);
        respond(["ok" => true, "bookings" => array_map("bookingView", $rows)]);
    }
    db()->beginTransaction();
    $row = query("SELECT * FROM bookings WHERE id=? FOR UPDATE", [
        $data["id"] ?? "",
    ])->fetch(PDO::FETCH_ASSOC);
    if (
        !$row ||
        (in_array($action, ["cancelBooking", "receiveBooking", "reportPayment"], true) &&
            (string) $row["user_id"] !== $user["id"])
    ) {
        db()->rollBack();
        fail("Không tìm thấy đơn.", 404);
    }
    $status = $row["status"];
    if ($action === "reportPayment") {
        if ($status !== 'pending' || strtotime($row['expires_at']) <= time()) {
            db()->rollBack(); fail('Đơn không còn thời gian giữ chỗ. Nếu đã chuyển tiền, hãy liên hệ hỗ trợ để đối soát.',409);
        }
        $booking=bookingView($row);
        if (empty($booking['paymentReportedAt'])) {
            query('UPDATE bookings SET data=data || ?::jsonb WHERE id=?',[json_encode(['paymentReportedAt'=>date(DATE_ATOM)]),$row['id']]);
            query('INSERT INTO booking_events(booking_id,actor_id,action) VALUES(?,?,?)',[$row['id'],$user['id'],'payment_reported']);
        }
        db()->commit();respond(['ok'=>true,'message'=>'Đã thông báo. Chờ nhân viên kiểm tra tiền vào; lịch giữ xe vẫn hết hạn sau 15 phút.']);
    }
    if ($action === "receiveBooking") {
        if ($status !== "ongoing") {
            db()->rollBack();
            fail(
                "Nhân viên cần bàn giao xe trước khi bạn xác nhận nhận xe.",
                409,
            );
        }
        $booking = bookingView($row);
        if (empty($booking["receivedAt"])) {
            query("UPDATE bookings SET data=data || ?::jsonb WHERE id=?", [
                json_encode(["receivedAt" => date(DATE_ATOM)]),
                $row["id"],
            ]);
            query(
                "INSERT INTO booking_events(booking_id,actor_id,action) VALUES(?,?,?)",
                [$row["id"], $user["id"], "customer_received"],
            );
        }
        db()->commit();
        respond(["ok" => true]);
    }
    if ($action === "cancelBooking") {
        if ($status === "pending") {
            query(
                "UPDATE bookings SET status='cancelled',data=data || ?::jsonb WHERE id=?",
                [
                    json_encode([
                        "cancelReason" => trim($data["reason"] ?? ""),
                        "cancelResolution" => null,
                        "cancelRequestedAt" => date(DATE_ATOM),
                    ]),
                    $row["id"],
                ],
            );
        } elseif ($status === "confirmed") {
            query(
                "UPDATE bookings SET cancel_requested=true,data=data || ?::jsonb WHERE id=?",
                [
                    json_encode([
                        "cancelReason" => trim($data["reason"] ?? ""),
                        "cancelResolution" => null,
                        "cancelRequestedAt" => date(DATE_ATOM),
                    ]),
                    $row["id"],
                ],
            );
        } else {
            db()->rollBack();
            fail("Đơn này không thể hủy.");
        }
    } elseif ($action === "staffUpdate") {
        $operation = $data["operation"] ?? "";
        if ($user["role"] === "staff") {
            if (
                !in_array(
                    $operation,
                    [
                        "accept",
                        "confirm",
                        "start",
                        "complete",
                        "delivery",
                        "balance",
                    ],
                    true,
                )
            ) {
                db()->rollBack();
                fail("Chức năng này cần quản trị viên xử lý.", 403);
            }
            if (
                $operation !== "accept" &&
                (string) $row["assigned_to"] !== $user["id"]
            ) {
                db()->rollBack();
                fail("Bạn cần tiếp nhận đơn này trước.", 403);
            }
        }
        if ($operation === "assign" && $user["role"] === "admin") {
            if (!in_array($status, ["pending", "confirmed", "ongoing"], true)) {
                db()->rollBack();
                fail("Chỉ phân công đơn đang xử lý.", 409);
            }
            $worker = query(
                "SELECT id FROM users WHERE id=? AND role='staff'",
                [$data["staffId"] ?? 0],
            )->fetchColumn();
            if (!$worker) {
                db()->rollBack();
                fail("Nhân viên không hợp lệ.");
            }
            query("UPDATE bookings SET assigned_to=? WHERE id=?", [
                $worker,
                $row["id"],
            ]);
            query(
                "INSERT INTO booking_events(booking_id,actor_id,action) VALUES(?,?,?)",
                [$row["id"], $user["id"], "assigned:" . $worker],
            );
            db()->commit();
            respond(["ok" => true]);
        }
        if ($operation === "accept") {
            if ($status !== "pending" || $row["assigned_to"] !== null) {
                db()->rollBack();
                fail("Đơn đã được tiếp nhận hoặc hết hiệu lực.", 409);
            }
            query("UPDATE bookings SET assigned_to=? WHERE id=?", [
                $user["id"],
                $row["id"],
            ]);
            query(
                "INSERT INTO booking_events(booking_id,actor_id,action) VALUES(?,?,?)",
                [$row["id"], $user["id"], "accepted"],
            );
            db()->commit();
            respond(["ok" => true]);
        }
        if ($operation === "rejectCancel" && $user["role"] === "admin") {
            if ($status !== "confirmed" || !$row["cancel_requested"]) {
                db()->rollBack();
                fail("Đơn không có yêu cầu hủy đang chờ.", 409);
            }
            required($data, ["reason"]);
            query(
                "UPDATE bookings SET cancel_requested=false,data=data || ?::jsonb WHERE id=?",
                [
                    json_encode(["cancelResolution" => trim($data["reason"])]),
                    $row["id"],
                ],
            );
            query(
                "INSERT INTO booking_events(booking_id,actor_id,action,data) VALUES(?,?,?,?::jsonb)",
                [$row["id"], $user["id"], "cancel_rejected",json_encode(["reason"=>$data["reason"]])],
            );
            db()->commit();
            respond(["ok" => true]);
        }
        if ($operation === "balance") {
            $booking = bookingView($row);
            if (
                !in_array($status, ["confirmed", "ongoing"], true) ||
                !empty($booking["balancePaid"])
            ) {
                db()->rollBack();
                fail("Đơn không thể ghi nhận thanh toán còn lại.", 409);
            }
            $amount = max(
                0,
                $booking["totalAmount"] - $booking["depositAmount"],
            );
            query(
                "INSERT INTO payments(booking_id,kind,amount,actor_id) VALUES(?,'balance',?,?)",
                [$row["id"], $amount, $user["id"]],
            );
            query("UPDATE bookings SET data=data || ?::jsonb WHERE id=?", [
                json_encode([
                    "balancePaid" => true,
                    "balancePaidAt" => date(DATE_ATOM),
                ]),
                $row["id"],
            ]);
            query(
                "INSERT INTO booking_events(booking_id,actor_id,action) VALUES(?,?,?)",
                [$row["id"], $user["id"], "balance_received"],
            );
            db()->commit();
            respond(["ok" => true]);
        }
        $transitions = [
            "confirm" => ["pending", "confirmed"],
            "start" => ["confirmed", "ongoing"],
            "complete" => ["ongoing", "completed"],
        ];
        if (
            isset($transitions[$operation]) &&
            $status === $transitions[$operation][0]
        ) {
            $transitionError=rentalTransitionError($operation,bookingView($row),$row['delivery_status']);
            if($transitionError){db()->rollBack();fail($transitionError,409);}
            if (
                $operation === "confirm" &&
                !holdIsActive((int)strtotime($row["expires_at"]),time())
            ) {
                db()->rollBack();
                fail("Đơn đã hết thời gian giữ chỗ.", 409);
            }
            query("UPDATE bookings SET status=? WHERE id=?", [
                $transitions[$operation][1],
                $row["id"],
            ]);
            if($operation==='complete')query('UPDATE bookings SET data=data || ?::jsonb WHERE id=?',[json_encode(['returnedAt'=>date(DATE_ATOM),'returnedBy'=>$user['id']]),$row['id']]);
            if ($operation === "confirm") {
                $booking = bookingView($row);
                query(
                    "INSERT INTO payments(booking_id,kind,amount,actor_id) VALUES(?,'deposit',?,?)",
                    [$row["id"], $booking["depositAmount"], $user["id"]],
                );
                query("UPDATE bookings SET payment_status='paid' WHERE id=?", [
                    $row["id"],
                ]);
            }
        } elseif (
            $operation === "cancel" &&
            in_array($status, ["pending", "confirmed"], true)
        ) {
            $booking = bookingView($row);
            $received=query("SELECT COALESCE(sum(amount) FILTER(WHERE kind='deposit'),0) AS deposit,COALESCE(sum(amount) FILTER(WHERE kind='balance'),0) AS balance FROM payments WHERE booking_id=?",[$row['id']])->fetch(PDO::FETCH_ASSOC);
            $reference=time();
            if($row['cancel_requested']) {
                $requestedAt=$booking['cancelRequestedAt']??query("SELECT created_at FROM booking_events WHERE booking_id=? AND action='cancelBooking:cancel' ORDER BY id DESC LIMIT 1",[$row['id']])->fetchColumn();
                if($requestedAt && strtotime($requestedAt)!==false && strtotime($requestedAt)<=$reference)$reference=strtotime($requestedAt);
            }
            $refundData=refundBreakdown((int)$received['deposit'],(int)$received['balance'],strtotime($row['pickup_at'])-$reference);
            $refundData['cancellationEffectiveAt']=date(DATE_ATOM,$reference);
            query(
                "UPDATE bookings SET status='cancelled',cancel_requested=false,data=data || ?::jsonb WHERE id=?",
                [json_encode($refundData), $row["id"]],
            );
        } elseif (
            $operation === "refund" &&
            $status === "cancelled" &&
            $row["payment_status"] === "paid"
        ) {
            $booking = bookingView($row);
            query(
                "INSERT INTO payments(booking_id,kind,amount,actor_id) VALUES(?,'refund',?,?)",
                [$row["id"], $booking["refundAmount"] ?? 0, $user["id"]],
            );
            query("UPDATE bookings SET payment_status='refunded' WHERE id=?", [
                $row["id"],
            ]);
        } elseif (
            $operation === "delivery" &&
            in_array($status, ["confirmed", "ongoing"], true) &&
            in_array(
                $data["deliveryStatus"] ?? "",
                ["waiting", "delivering", "delivered"],
                true,
            )
        ) {
            $booking = bookingView($row);
            $next = ["waiting" => "delivering", "delivering" => "delivered"];
            if (
                ($booking["deliveryMode"] ?? "pickup") !== "delivery" ||
                ($next[$row["delivery_status"]] ?? null) !==
                    $data["deliveryStatus"]
            ) {
                db()->rollBack();
                fail("Trạng thái giao xe không hợp lệ.", 409);
            }
            query("UPDATE bookings SET delivery_status=? WHERE id=?", [
                $data["deliveryStatus"],
                $row["id"],
            ]);
        } else {
            db()->rollBack();
            fail("Chuyển trạng thái không hợp lệ.", 409);
        }
    } else {
        db()->rollBack();
        fail("Không tìm thấy chức năng.", 404);
    }
    query(
        "INSERT INTO booking_events(booking_id,actor_id,action,data) VALUES(?,?,?,?::jsonb)",
        [
            $row["id"],
            $user["id"],
            $action . ":" . ($data["operation"] ?? "cancel"),
            json_encode(array_intersect_key($data,array_flip(['reason','deliveryStatus']))),
        ],
    );
    db()->commit();
    respond(["ok" => true]);
}
