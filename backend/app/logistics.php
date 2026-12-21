<?php
require_once __DIR__ . "/logistics-rules.php";
function logisticsTransaction(array $user): void
{
    db()->beginTransaction();
    query("SELECT pg_advisory_xact_lock(7246001)");
    query("SELECT set_config('micar.actor',?,true)", [$user["id"]]);
}
function logisticsBooking(string $id, array $user, bool $manager = false): array
{
    $row = query(
        "SELECT b.*,v.data AS vehicle_data FROM bookings b JOIN vehicles v ON v.id=b.car_id WHERE b.id=?",
        [$id],
    )->fetch(PDO::FETCH_ASSOC);
    if (!$row) {
        fail("Không tìm thấy xe trong đơn.", 404);
    }
    $can =
        $user["role"] === "admin" ||
        (!$manager && (string) $row["user_id"] === $user["id"]) ||
        (!$manager &&
            $user["role"] === "staff" &&
            query(
                "SELECT id FROM logistics_tasks WHERE booking_id=? AND employee_id=? LIMIT 1",
                [$id, $user["id"]],
            )->fetchColumn());
    if (!$can) {
        fail("Không có quyền với công việc này.", 403);
    }
    return $row;
}
function logisticsTask(string $id, array $user, bool $manager = false): array
{
    $task = query("SELECT * FROM logistics_tasks WHERE id=?", [$id])->fetch(
        PDO::FETCH_ASSOC,
    );
    if (!$task) {
        fail("Không tìm thấy công việc.", 404);
    }
    $booking = logisticsBooking($task["booking_id"], $user, $manager);
    if (
        $user["role"] !== "admin" &&
        (string) $booking["user_id"] !== $user["id"] &&
        (string) $task["employee_id"] !== $user["id"]
    ) {
        fail("Công việc không thuộc phân công hiện tại.", 403);
    }
    return [$task, $booking];
}
function logisticsBundle(array $user): array
{
    $rows = query(
        "SELECT b.*,v.data AS vehicle_data FROM bookings b JOIN vehicles v ON v.id=b.car_id WHERE b.logistics_enabled AND (?='admin' OR b.user_id=? OR EXISTS(SELECT 1 FROM logistics_tasks t WHERE t.booking_id=b.id AND t.employee_id=?)) ORDER BY b.created_at DESC,b.id",
        [$user["role"], $user["id"], $user["id"]],
    )->fetchAll(PDO::FETCH_ASSOC);
    $items = [];
    $orderIds = [];
    foreach ($rows as $row) {
        $view = bookingView($row);
        $view["dispatchReady"] = (bool) $row["dispatch_ready"];
        $view["tasks"] = query(
            'SELECT t.*,u.profile->>\'fullName\' AS employee_name FROM logistics_tasks t LEFT JOIN users u ON u.id=t.employee_id WHERE t.booking_id=? ORDER BY t.id',
            [$row["id"]],
        )->fetchAll(PDO::FETCH_ASSOC);
        foreach ($view["tasks"] as &$task) {
            if (
                $user["role"] === "staff" &&
                (string) $row["user_id"] !== $user["id"] &&
                (string) $task["employee_id"] !== $user["id"]
            ) {
                // Other employees' schedule/status is visible for this item's progress; private evidence is not.
                $task["inspection"] = null;
                $task["photos"] = [];
                $task["confirmations"] = [];
                $task["history"] = [];
                continue;
            }
            $task["inspection"] =
                query("SELECT * FROM logistics_inspections WHERE task_id=?", [
                    $task["id"],
                ])->fetch(PDO::FETCH_ASSOC) ?:
                null;
            $task["photos"] = query(
                "SELECT id,caption,created_at,actor_id FROM logistics_photos WHERE task_id=? ORDER BY created_at,id",
                [$task["id"]],
            )->fetchAll(PDO::FETCH_ASSOC);
            $task["confirmations"] = query(
                "SELECT * FROM logistics_confirmations WHERE task_id=? ORDER BY confirmed_at",
                [$task["id"]],
            )->fetchAll(PDO::FETCH_ASSOC);
            $task["history"] = query(
                'SELECT h.*,u.profile->>\'fullName\' AS actor_name FROM logistics_history h LEFT JOIN users u ON u.id=h.actor_id WHERE task_id=? ORDER BY h.id',
                [$task["id"]],
            )->fetchAll(PDO::FETCH_ASSOC);
        }
        unset($task);
        $view["returnRequests"] = query(
            "SELECT * FROM logistics_return_requests WHERE booking_id=? ORDER BY id DESC",
            [$row["id"]],
        )->fetchAll(PDO::FETCH_ASSOC);
        $items[] = $view;
        $orderIds[$row["rental_order_id"]] = true;
    }
    $orders = [];
    foreach (array_keys($orderIds) as $orderId) {
        $p = query("SELECT * FROM logistics_progress WHERE order_id=?", [
            $orderId,
        ])->fetch(PDO::FETCH_ASSOC);
        if (!$p) {
            continue;
        }
        $p["label"] = logisticsProgressLabel($p);
        $p["contract"] =
            query("SELECT * FROM logistics_contracts WHERE order_id=?", [
                $orderId,
            ])->fetch(PDO::FETCH_ASSOC) ?:
            null;
        $orders[] = $p;
    }
    return [
        "ok" => true,
        "items" => $items,
        "orders" => $orders,
        "depotVehicles" =>
            $user["role"] === "admin"
                ? query(
                    "SELECT id,data->>'name' AS name,availability_state FROM vehicles WHERE availability_state<>'READY' ORDER BY id",
                )->fetchAll(PDO::FETCH_ASSOC)
                : [],
        "employees" =>
            $user["role"] === "admin"
                ? query(
                    "SELECT id,email,profile->>'fullName' AS name,logistics_active FROM users WHERE role IN ('staff','admin') ORDER BY id",
                )->fetchAll(PDO::FETCH_ASSOC)
                : [],
    ];
}
function createRentalOrder(array $data, array $user, bool $multiple): never
{
    expireBookings();
    $items = $multiple ? $data["items"] ?? null : [$data];
    if (
        !is_array($items) ||
        !array_is_list($items) ||
        count($items) < 1 ||
        count($items) > 5
    ) {
        fail("Một đơn cần từ 1 đến 5 xe.");
    }
    $requestKey = trim((string) ($data["requestKey"] ?? ""));
    if ($multiple && !preg_match('/^[a-zA-Z0-9-]{12,80}$/', $requestKey)) {
        fail("Thiếu mã yêu cầu đặt nhiều xe.");
    }
    $hash = hash("sha256", json_encode($items));
    logisticsTransaction($user);
    if ($requestKey !== "") {
        $old = query(
            "SELECT * FROM rental_orders WHERE user_id=? AND request_key=?",
            [$user["id"], $requestKey],
        )->fetch(PDO::FETCH_ASSOC);
        if ($old) {
            if ($old["request_hash"] !== $hash) {
                fail("Mã yêu cầu đã dùng với nội dung khác.", 409);
            }
            $saved = query(
                "SELECT * FROM bookings WHERE rental_order_id=? ORDER BY id",
                [$old["id"]],
            )->fetchAll(PDO::FETCH_ASSOC);
            db()->commit();
            respond([
                "ok" => true,
                "orderId" => $old["id"],
                "bookings" => array_map("bookingView", $saved),
                "replayed" => true,
            ]);
        }
    }
    $carIds = [];
    foreach ($items as $item) {
        if (!is_array($item) || !is_string($item["carId"] ?? null)) {
            fail("Danh sách xe không hợp lệ.");
        }
        foreach ($item as $value) {
            if (!is_scalar($value) && $value !== null) {
                fail("Thông tin từng xe phải là giá trị đơn.");
            }
        }
        $carIds[] = $item["carId"];
    }
    if (count(array_unique($carIds)) !== count($carIds)) {
        fail("Không lặp một xe trong cùng đơn.");
    }
    sort($carIds);
    foreach ($carIds as $id) {
        query("SELECT id FROM vehicles WHERE id=? FOR UPDATE", [$id]);
    }
    $priced = [];
    foreach ($items as $item) {
        $price = quote($item);
        required($item, ["renterName", "renterPhone", "renterEmail"]);
        $item['renterName']=accountField('renterName',$item['renterName']);
        $item['renterPhone']=accountField('renterPhone',$item['renterPhone']);
        if(!filter_var($item['renterEmail'],FILTER_VALIDATE_EMAIL)) fieldError('renterEmail','Email liên hệ không hợp lệ.');
        if ($price["deliveryMode"] === "delivery") {
            required($item, ["deliveryAddress"]);
        }
        if (
            !in_array(
                $item["paymentMethod"] ?? "",
                ["VietQR", "MoMo", "VNPAY", "Thẻ ATM nội địa"],
                true,
            )
        ) {
            fail("Phương thức thanh toán không hợp lệ.");
        }
        if (!quoteMatches($price, $item)) {
            db()->rollBack();
            respond(
                [
                    "ok" => false,
                    "code" => "QUOTE_CHANGED",
                    "quote" => $price,
                    "carId" => $item["carId"],
                    "message" =>
                        "Báo giá đã thay đổi. Kiểm tra lại và xác nhận số tiền mới.",
                ],
                409,
            );
        }
        $start = $price["pickupDate"] . " " . $price["pickupTime"] . "+07";
        $end = $price["returnDate"] . " " . $price["returnTime"] . "+07";
        if (
            query(
                "SELECT id FROM bookings WHERE car_id=? AND (status IN ('confirmed','ongoing') OR (status='pending' AND expires_at>now())) AND pickup_at<? AND return_at>? LIMIT 1",
                [$price["carId"], $end, $start],
            )->fetchColumn()
        ) {
            fail("Xe đã được giữ hoặc đặt trong thời gian này.", 409);
        }
        $safe = array_intersect_key(
            $item,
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
        $priced[] = [$price, $safe, $start, $end];
    }
    $orderId = "VR-" . date("ymd") . "-" . bin2hex(random_bytes(5));
    query(
        "INSERT INTO rental_orders(id,user_id,request_key,request_hash) VALUES(?,?,?,?)",
        [$orderId, $user["id"], $requestKey ?: null, $hash],
    );
    $bookings = [];
    foreach ($priced as [$price, $safe, $start, $end]) {
        $id = "MC-" . date("ymd") . "-" . bin2hex(random_bytes(5));
        $row = query(
            "INSERT INTO bookings(id,user_id,car_id,pickup_at,return_at,data,rental_order_id,logistics_enabled) VALUES(?,?,?,?,?,?::jsonb,?,true) RETURNING *",
            [
                $id,
                $user["id"],
                $price["carId"],
                $start,
                $end,
                json_encode(array_merge($safe, $price,["flowVersion"=>2,"feePolicy"=>array_merge(rentalFeePolicy(),['pricePerDay'=>$price['pricePerDay'],'fuelRate'=>((json_decode(query('SELECT data FROM vehicles WHERE id=?',[$price['carId']])->fetchColumn(),true)['vehicleType'] ?? 'car')==='motorbike' ? 10000 : 20000)])])),
                $orderId,
            ],
        )->fetch(PDO::FETCH_ASSOC);
        query(
            "INSERT INTO booking_events(booking_id,actor_id,action) VALUES(?,?,'created')",
            [$id, $user["id"]],
        );
        $bookings[] = bookingView($row);
    }
    db()->commit();
    respond(
        $multiple
            ? ["ok" => true, "orderId" => $orderId, "bookings" => $bookings]
            : ["ok" => true, "booking" => $bookings[0]],
        201,
    );
}
function logisticsAction(array $data = []): never
{
    $user = requireUser();
    if ($_SERVER["REQUEST_METHOD"] === "GET") {
        respond(logisticsBundle($user));
    }
    $op = $data["operation"] ?? "";
    logisticsTransaction($user);
    if(in_array($op,['plan','reschedule','ready','contract'],true)){
        $target=null;
        if(!empty($data['bookingId']))$target=query('SELECT * FROM bookings WHERE id=?',[$data['bookingId']])->fetch(PDO::FETCH_ASSOC);
        elseif(!empty($data['taskId']))$target=query('SELECT b.* FROM bookings b JOIN logistics_tasks t ON t.booking_id=b.id WHERE t.id=?',[$data['taskId']])->fetch(PDO::FETCH_ASSOC);
        elseif(!empty($data['orderId']))$target=query('SELECT * FROM bookings WHERE rental_order_id=? LIMIT 1',[$data['orderId']])->fetch(PDO::FETCH_ASSOC);
        if($target && simpleFlow($target))fail('Đơn demo tự lấy lịch/địa chỉ và điều kiện sẵn sàng. Chỉ cần phân công trong Trang làm việc.',409);
    }
    if ($op === "vehicleReady") {
        requireAdmin();
        if (
            !query(
                "UPDATE vehicles SET availability_state='READY' WHERE id=? RETURNING id",
                [$data["carId"] ?? ""],
            )->fetchColumn()
        ) {
            fail("Không tìm thấy xe.", 404);
        }
    } elseif ($op === "employeeActive") {
        requireAdmin();
        $active = filter_var(
            $data["active"] ?? null,
            FILTER_VALIDATE_BOOLEAN,
            FILTER_NULL_ON_FAILURE,
        );
        if ($active === null) {
            fail("Trạng thái nhân viên không hợp lệ.");
        }
        if (
            !$active &&
            query(
                "SELECT id FROM logistics_tasks WHERE employee_id=? AND status IN ('ASSIGNED','IN_PROGRESS','RECEIVED') LIMIT 1",
                [$data["employeeId"] ?? 0],
            )->fetchColumn()
        ) {
            fail("Nhân viên còn công việc mở. Hãy điều phối xong trước.", 409);
        }
        $changed = query(
            "UPDATE users SET logistics_active=? WHERE id=? AND role IN ('staff','admin') RETURNING id",
            [$active ? "true" : "false", $data["employeeId"] ?? 0],
        )->fetchColumn();
        if (!$changed) {
            fail("Không tìm thấy nhân viên.", 404);
        }
    } elseif ($op === "contract") {
        requireAdmin();
        $order = query("SELECT * FROM rental_orders WHERE id=?", [
            $data["orderId"] ?? "",
        ])->fetch(PDO::FETCH_ASSOC);
        if (!$order) {
            fail("Không tìm thấy đơn.", 404);
        }
        required($data, ["reference", "status"]);
        if (
            !in_array(
                $data["status"],
                ["DRAFT", "PENDING", "SIGNED", "CANCELLED"],
                true,
            ) ||
            strlen($data["reference"]) > 100
        ) {
            fail("Tham chiếu hợp đồng không hợp lệ.");
        }
        query(
            "INSERT INTO logistics_contracts(order_id,reference,status,signer_id,signed_at) VALUES(?,?,?,?,?) ON CONFLICT(order_id) DO UPDATE SET reference=EXCLUDED.reference,status=EXCLUDED.status,signer_id=EXCLUDED.signer_id,signed_at=EXCLUDED.signed_at",
            [
                $order["id"],
                trim($data["reference"]),
                $data["status"],
                $data["status"] === "SIGNED" ? $order["user_id"] : null,
                $data["status"] === "SIGNED" ? date(DATE_ATOM) : null,
            ],
        );
    } elseif ($op === "ready") {
        $b = logisticsBooking((string) ($data["bookingId"] ?? ""), $user, true);
        $ready = filter_var(
            $data["ready"] ?? null,
            FILTER_VALIDATE_BOOLEAN,
            FILTER_NULL_ON_FAILURE,
        );
        if ($ready === null) {
            fail("Trạng thái sẵn sàng không hợp lệ.");
        }
        if (
            query(
                "SELECT id FROM logistics_tasks WHERE booking_id=? AND type='DELIVERY' AND status IN ('IN_PROGRESS','COMPLETED') LIMIT 1",
                [$b["id"]],
            )->fetchColumn()
        ) {
            fail("Xe đã xuất giao; không sửa điều kiện xuất giao.", 409);
        }
        query("UPDATE bookings SET dispatch_ready=? WHERE id=?", [
            $ready ? "true" : "false",
            $b["id"],
        ]);
    } elseif (in_array($op, ["plan", "reschedule"], true)) {
        requireAdmin();
        $old = null;
        if ($op === "reschedule") {
            [$old, $b] = logisticsTask(
                (string) ($data["taskId"] ?? ""),
                $user,
                true,
            );
            if (!in_array($old["status"], ["PLANNED", "ASSIGNED"], true)) {
                fail("Chỉ đổi lịch trước khi bắt đầu.", 409);
            }
        } else {
            $b = logisticsBooking(
                (string) ($data["bookingId"] ?? ""),
                $user,
                true,
            );
        }
        [$start, $end] = logisticsSchedule($data);
        $type = $old ? $old["type"] : $data["type"] ?? "";
        $mode = $data["mode"] ?? "";
        if (
            !in_array($type, ["DELIVERY", "PICKUP"], true) ||
            !in_array($mode, ["AT_STORE", "AT_ADDRESS"], true)
        ) {
            fail("Loại công việc hoặc hình thức không hợp lệ.");
        }
        required($data, ["address", "contactName", "contactPhone"]);
        if (
            !preg_match('/^\+?[0-9]{9,15}$/', $data["contactPhone"]) ||
            mb_strlen($data["address"]) > 2000 ||
            mb_strlen($data["contactName"]) > 150
        ) {
            fail("Thông tin địa điểm hoặc liên hệ không hợp lệ.");
        }
        $employee = $data["employeeId"] ?? null;
        $employee = $employee === "" ? null : $employee;
        if ($employee !== null && !ctype_digit((string) $employee)) {
            fail("Nhân viên không hợp lệ.");
        }
        $depot = trim((string) ($data["depotAddress"] ?? ""));
        if ($type === "PICKUP" && $depot === "") {
            fail("Thu hồi cần nơi tiếp nhận cuối.");
        }
        if ($old) {
            query(
                "UPDATE logistics_tasks SET mode=?,address=?,depot_address=?,contact_name=?,contact_phone=?,scheduled_start=?,scheduled_end=?,employee_id=?,status=? WHERE id=?",
                [
                    $mode,
                    trim($data["address"]),
                    $depot ?: null,
                    trim($data["contactName"]),
                    trim($data["contactPhone"]),
                    $start,
                    $end,
                    $employee,
                    $employee ? "ASSIGNED" : "PLANNED",
                    $old["id"],
                ],
            );
            query(
                "INSERT INTO logistics_history(task_id,old_status,new_status,actor_id,reason) VALUES(?,?,?,?,?)",
                [
                    $old["id"],
                    $old["status"],
                    $employee ? "ASSIGNED" : "PLANNED",
                    $user["id"],
                    "Đổi lịch/phân công: " .
                    $old["scheduled_start"] .
                    " → " .
                    $start .
                    "; nhân viên " .
                    ($old["employee_id"] ?? "chưa có") .
                    " → " .
                    ($employee ?? "chưa có"),
                ],
            );
        } else {
            $attempt = (int) query(
                "SELECT COALESCE(max(attempt_no),0)+1 FROM logistics_tasks WHERE booking_id=? AND type=?",
                [$b["id"], $type],
            )->fetchColumn();
            $taskId = query(
                "INSERT INTO logistics_tasks(booking_id,type,attempt_no,mode,address,depot_address,contact_name,contact_phone,scheduled_start,scheduled_end,employee_id,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id",
                [
                    $b["id"],
                    $type,
                    $attempt,
                    $mode,
                    trim($data["address"]),
                    $depot ?: null,
                    trim($data["contactName"]),
                    trim($data["contactPhone"]),
                    $start,
                    $end,
                    $employee,
                    $employee ? "ASSIGNED" : "PLANNED",
                ],
            )->fetchColumn();
            if (!empty($data["requestId"])) {
                $req = query(
                    "SELECT * FROM logistics_return_requests WHERE id=? AND booking_id=? AND status='PENDING'",
                    [$data["requestId"], $b["id"]],
                )->fetch(PDO::FETCH_ASSOC);
                if (!$req || $type !== "PICKUP") {
                    fail("Yêu cầu trả không còn chờ xử lý.", 409);
                }
                query(
                    "UPDATE logistics_return_requests SET status='APPROVED',task_id=?,resolved_at=now(),resolution='Đã lập lịch thu hồi' WHERE id=?",
                    [$taskId, $req["id"]],
                );
            }
        }
    } elseif (in_array($op, ["requestReturn", "requestReturns"], true)) {
        $ids =
            $op === "requestReturns"
                ? $data["bookingIds"] ?? null
                : [$data["bookingId"] ?? ""];
        if (
            !is_array($ids) ||
            !array_is_list($ids) ||
            count($ids) < 1 ||
            count($ids) > 5 ||
            count(array_unique($ids)) !== count($ids)
        ) {
            fail("Chọn từ 1 đến 5 xe khác nhau để đề nghị trả.");
        }
        [$start, $end] = logisticsSchedule($data);
        if (strtotime($start) < time()) {
            fail("Chọn lịch trả từ thời điểm hiện tại.");
        }
        if (!in_array($data["mode"] ?? "", ["AT_STORE", "AT_ADDRESS"], true)) {
            fail("Hình thức trả xe không hợp lệ.");
        }
        assertServiceHours($data['mode'],new DateTimeImmutable($start));
        required($data, ["address"]);
        if (
            mb_strlen($data["address"]) > 2000 ||
            mb_strlen((string) ($data["note"] ?? "")) > 2000
        ) {
            fail("Địa chỉ/ghi chú tối đa 2000 ký tự.");
        }
        $orderId = null;
        foreach ($ids as $id) {
            if (!is_string($id)) {
                fail("Mã xe trong đơn không hợp lệ.");
            }
            $b = logisticsBooking($id, $user);
            if ((string) $b["user_id"] !== $user["id"]) {
                fail("Chỉ chủ đơn được đề nghị trả xe.", 403);
            }
            if ($orderId !== null && $b["rental_order_id"] !== $orderId) {
                fail("Chỉ đề nghị trả nhiều xe trong cùng một đơn.");
            }
            $orderId = $b["rental_order_id"];
            if (
                !query(
                    "SELECT id FROM logistics_tasks WHERE booking_id=? AND type='DELIVERY' AND status='COMPLETED'",
                    [$b["id"]],
                )->fetchColumn()
            ) {
                fail("Xe chưa giao thành công.", 409);
            }
            $existingPickup = query("SELECT status FROM logistics_tasks WHERE booking_id=? AND type='PICKUP' AND status NOT IN ('FAILED','CANCELLED') ORDER BY id DESC LIMIT 1",[$b['id']])->fetchColumn();
            if ($b['status']!=='ongoing' || ($existingPickup && (!simpleFlow($b) || !in_array($existingPickup,['PLANNED','ASSIGNED'],true)))) {
                fail(
                    "Xe đã có lịch thu hồi; liên hệ điều phối để đổi lịch.",
                    409,
                );
            }
            $returnAddress=$data['mode']==='AT_STORE' ? trim(json_decode($b['vehicle_data'],true)['address'] ?? '') : trim($data['address']);
            if ($returnAddress==='') fail('Cần địa chỉ giao nhận hợp lệ.');
            query(
                "INSERT INTO logistics_return_requests(booking_id,scheduled_start,scheduled_end,mode,address,note) VALUES(?,?,?,?,?,?)",
                [
                    $b["id"],
                    $start,
                    $end,
                    $data["mode"],
                    $returnAddress,
                    trim((string) ($data["note"] ?? "")),
                ],
            );
            flowEvent($b['id'],'return_requested',['scheduledStart'=>$start,'scheduledEnd'=>$end,'address'=>$returnAddress],$user['id']);
        }
    } elseif ($op === "rejectReturn") {
        requireAdmin();
        $reason = flowReason($data);
        $request = query("SELECT * FROM logistics_return_requests WHERE id=?",[$data['requestId'] ?? 0])->fetch(PDO::FETCH_ASSOC);
        if ($request && isset($data['requestUpdatedAt']) && $data['requestUpdatedAt']!==$request['updated_at']) fail('Đề nghị đã thay đổi; hãy tải lại trước khi xử lý.',409);
        if (
            !query(
                "UPDATE logistics_return_requests SET status='REJECTED',resolution=?,resolved_at=now() WHERE id=? AND status='PENDING' RETURNING id",
                [trim($data["reason"]), $data["requestId"] ?? 0],
            )->fetchColumn()
        ) {
            fail("Yêu cầu không còn chờ xử lý.", 409);
        }
        flowEvent($request['booking_id'],'return_rejected',['reason'=>$reason,'requestId'=>$request['id']],$user['id']);
    } elseif (in_array($op, ["inspection", "confirm", "transition"], true)) {
        [$task, $b] = logisticsTask((string) ($data["taskId"] ?? ""), $user);
        $employee =
            (string) $task["employee_id"] === $user["id"] &&
            in_array($user["role"], ["staff", "admin"], true);
        if (simpleFlow($b) && in_array($op,["confirm","transition"],true)) fail("Dùng thao tác tiếp theo trong trang công việc hoặc Chi tiết trạng thái.",409);
        if ($op === "inspection") {
            if (!$employee) {
                fail("Chỉ nhân viên được phân công lập biên bản.", 403);
            }
            $values = logisticsInspection($data);
            query(
                "INSERT INTO logistics_inspections(task_id,odometer_km,fuel_percent,condition_note,accessories_note,damage_note) VALUES(?,?,?,?,?,?) ON CONFLICT(task_id) DO UPDATE SET odometer_km=EXCLUDED.odometer_km,fuel_percent=EXCLUDED.fuel_percent,condition_note=EXCLUDED.condition_note,accessories_note=EXCLUDED.accessories_note,damage_note=EXCLUDED.damage_note,inspected_at=clock_timestamp()",
                [$task["id"], ...$values],
            );
        } elseif ($op === "confirm") {
            if ($task["status"] !== "IN_PROGRESS") {
                fail("Công việc chưa ở bước kiểm tra/bàn giao.", 409);
            }
            $role = $data["role"] ?? "";
            if (
                ($role === "CUSTOMER" &&
                    (string) $b["user_id"] !== $user["id"]) ||
                ($role === "EMPLOYEE" && !$employee) ||
                !in_array($role, ["CUSTOMER", "EMPLOYEE"], true)
            ) {
                fail("Bạn không phải người xác nhận của biên bản này.", 403);
            }
            $exists = query(
                "SELECT user_id FROM logistics_confirmations WHERE task_id=? AND role=?",
                [$task["id"], $role],
            )->fetchColumn();
            if (!$exists) {
                query(
                    "INSERT INTO logistics_confirmations(task_id,role,user_id,actor_name) VALUES(?,?,?,?)",
                    [
                        $task["id"],
                        $role,
                        $user["id"],
                        $user["fullName"] ?? $user["email"],
                    ],
                );
            }
        } else {
            $next = $data["status"] ?? "";
            $adminCancel = $user["role"] === "admin" && $next === "CANCELLED";
            if (!$employee && !$adminCancel) {
                fail("Chỉ nhân viên được phân công thực hiện bước này.", 403);
            }
            $allowed = [
                "IN_PROGRESS",
                "RECEIVED",
                "COMPLETED",
                "FAILED",
                "CANCELLED",
            ];
            if (!in_array($next, $allowed, true)) {
                fail("Trạng thái không hợp lệ.");
            }
            $reason = trim((string) ($data["reason"] ?? ""));
            if (
                in_array($next, ["FAILED", "CANCELLED"], true) &&
                $reason === ""
            ) {
                fail("Thất bại hoặc hủy cần lý do.");
            }
            $started = $task["started_at"];
            $handed = $task["handover_at"];
            $completed = $task["completed_at"];
            $depot = $task["depot_condition"];
            $now = query("SELECT clock_timestamp()")->fetchColumn();
            if ($next === "IN_PROGRESS") {
                $started = $now;
            }
            if (
                $next === "RECEIVED" ||
                ($next === "COMPLETED" && $task["type"] === "DELIVERY")
            ) {
                $handed = $now;
            }
            if ($next === "COMPLETED") {
                $completed = $now;
                if ($task["type"] === "PICKUP") {
                    $depot = $data["depotCondition"] ?? "";
                    if (
                        !in_array(
                            $depot,
                            ["READY", "NEEDS_INSPECTION", "NEEDS_MAINTENANCE"],
                            true,
                        )
                    ) {
                        fail("Chọn tình trạng xe khi về kho.");
                    }
                }
            }
            query(
                "UPDATE logistics_tasks SET status=?,started_at=?,handover_at=?,completed_at=?,depot_condition=?,reason=? WHERE id=?",
                [
                    $next,
                    $started,
                    $handed,
                    $completed,
                    $depot,
                    $reason ?: null,
                    $task["id"],
                ],
            );
            if ($next === "COMPLETED" && $task["type"] === "DELIVERY") {
                query(
                    "UPDATE bookings SET status='ongoing',delivery_status='delivered',data=data || ?::jsonb WHERE id=?",
                    [json_encode(["receivedAt" => $handed]), $b["id"]],
                );
            }
            if ($next === "RECEIVED") {
                query("UPDATE bookings SET data=data || ?::jsonb WHERE id=?", [
                    json_encode(["customerReturnedAt" => $handed]),
                    $b["id"],
                ]);
            }
            if ($next === "COMPLETED" && $task["type"] === "PICKUP") {
                query(
                    "UPDATE bookings SET dispatch_ready=?,data=data || ?::jsonb WHERE id=?",
                    [
                        $depot === "READY" ? "true" : "false",
                        json_encode([
                            "returnedAt" => $completed,
                            "returnedBy" => $user["id"],
                            "depotCondition" => $depot,
                        ]),
                        $b["id"],
                    ],
                );
                query("UPDATE vehicles SET availability_state=? WHERE id=?", [
                    $depot,
                    $b["car_id"],
                ]);
            }
            query(
                "INSERT INTO booking_events(booking_id,actor_id,action,data) VALUES(?,?,'logistics',?::jsonb)",
                [
                    $b["id"],
                    $user["id"],
                    json_encode([
                        "taskId" => $task["id"],
                        "type" => $task["type"],
                        "status" => $next,
                        "reason" => $reason,
                    ]),
                ],
            );
        }
    } else {
        fail("Không tìm thấy thao tác giao nhận.", 404);
    }
    if ($op==='employeeActive') query("INSERT INTO employee_activity_events(employee_id,actor_id,active) VALUES(?,?,?)",[$data['employeeId'],$user['id'],$active ? 'true':'false']);
    db()->commit();
    respond(["ok" => true]);
}
function logisticsPhotoAction(): never
{
    $user = requireUser();
    $upload = $_SERVER["REQUEST_METHOD"] === "POST";
    if (!$upload && $_SERVER["REQUEST_METHOD"] !== "GET") {
        fail("Phương thức không hỗ trợ.", 405);
    }
    if (
        $upload &&
        !hash_equals($_SESSION["csrf"], $_SERVER["HTTP_X_CSRF_TOKEN"] ?? "")
    ) {
        fail("Phiên làm việc không hợp lệ.", 403);
    }
    $taskId = (string) ($upload
        ? $_POST["taskId"] ?? ""
        : $_GET["taskId"] ?? "");
    if ($upload) {
        logisticsTransaction($user);
    }
    [$task, $b] = logisticsTask($taskId, $user);
    $directory = dirname(__DIR__) . "/storage/logistics-photos";
    if (!$upload) {
        $photo = query(
            "SELECT * FROM logistics_photos WHERE id=? AND task_id=?",
            [$_GET["photoId"] ?? "", $taskId],
        )->fetch(PDO::FETCH_ASSOC);
        if (!$photo || !is_file($directory . "/" . $photo["id"])) {
            fail("Không tìm thấy ảnh.", 404);
        }
        header("Content-Type: " . $photo["mime"]);
        header("Cache-Control: private, no-store");
        header("X-Content-Type-Options: nosniff");
        readfile($directory . "/" . $photo["id"]);
        exit();
    }
    if (
        (string) $task["employee_id"] !== $user["id"] ||
        !in_array($user["role"], ["staff", "admin"], true)
    ) {
        fail("Chỉ nhân viên được phân công tải ảnh biên bản.", 403);
    }
    if (
        $task["status"] !== "IN_PROGRESS" ||
        query(
            "SELECT role FROM logistics_confirmations WHERE task_id=? LIMIT 1",
            [$taskId],
        )->fetchColumn()
    ) {
        fail("Biên bản chưa mở hoặc đã khóa.", 409);
    }
    if (
        !query("SELECT task_id FROM logistics_inspections WHERE task_id=?", [
            $taskId,
        ])->fetchColumn()
    ) {
        fail("Lưu biên bản trước khi thêm ảnh.", 409);
    }
    if (mb_strlen((string)($_POST["caption"] ?? "")) > 1000) fail("Mô tả ảnh tối đa 1000 ký tự.");
    $file = $_FILES["photo"] ?? null;
    if (
        !$file ||
        $file["error"] !== UPLOAD_ERR_OK ||
        $file["size"] > 5 * 1024 * 1024
    ) {
        fail("Ảnh JPG/PNG/WebP tối đa 5 MB.");
    }
    $mime = new finfo(FILEINFO_MIME_TYPE)->file($file["tmp_name"]);
    if (
        !in_array($mime, ["image/jpeg", "image/png", "image/webp"], true) ||
        !getimagesize($file["tmp_name"])
    ) {
        fail("Ảnh không hợp lệ.");
    }
    if (!is_dir($directory) && !mkdir($directory, 0700, true)) {
        fail("Không tạo được thư mục ảnh.", 500);
    }
    $id = bin2hex(random_bytes(16));
    $path = $directory . "/" . $id;
    if (!move_uploaded_file($file["tmp_name"], $path)) {
        fail("Không lưu được ảnh.", 500);
    }
    chmod($path, 0600);
    try {
        query(
            "INSERT INTO logistics_photos(id,task_id,mime,caption,actor_id) VALUES(?,?,?,?,?)",
            [
                $id,
                $taskId,
                $mime,
                trim((string) ($_POST["caption"] ?? "")),
                $user["id"],
            ],
        );
        db()->commit();
    } catch (Throwable $error) {
        if (is_file($path)) {
            unlink($path);
        }
        throw $error;
    }
    respond(["ok" => true, "photoId" => $id]);
}
