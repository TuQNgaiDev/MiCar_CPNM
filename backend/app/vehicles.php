<?php
function catalog(): array
{
    $catalog = siteContent();
    $catalog["rentalPolicy"] = rentalFeePolicy();
    $catalog["vehicles"] = array_map(
        fn($row) => array_merge(["vehicleType" => "car"], json_decode($row["data"], true), [
            "availabilityState" => $row["availability_state"],
        ]),
        query(
            "SELECT data,availability_state FROM vehicles WHERE data->>'cityId' <> 'dl' ORDER BY id",
        )->fetchAll(PDO::FETCH_ASSOC),
    );
    $catalog["promos"] = array_map(
        fn($row) => json_decode($row["data"], true),
        query("SELECT data FROM promotions ORDER BY code")->fetchAll(PDO::FETCH_ASSOC),
    );
    $statistics = query(
        "SELECT v.id,EXISTS(SELECT 1 FROM bookings b WHERE b.car_id=v.id AND b.status='ongoing' AND COALESCE(b.data->>'returnedAt','')='') AS is_rented,(SELECT count(*) FROM bookings b WHERE b.car_id=v.id AND b.status='completed') AS trips FROM vehicles v",
    )->fetchAll(PDO::FETCH_ASSOC);
    $stats = array_column($statistics, null, "id");
    foreach ($catalog["vehicles"] as &$car) {
        $car["trips"] = (int) $stats[$car["id"]]["trips"];
        $car["isRented"] = in_array($stats[$car["id"]]["is_rented"], [true, 1, "1", "t"], true);
        $car["rating"] = 0;
        $car["reviews"] = [];
        $car["owner"]["completedTrips"] = $car["trips"];
        $car["owner"]["responseRate"] = "Chưa có thống kê";
        $car["owner"]["responseTime"] = "Chưa có thống kê";
    }
    unset($car);
    $regionOrder = ["hn" => 0, "dn" => 1, "hcm" => 2];
    usort(
        $catalog["cities"],
        fn($a, $b) => ($regionOrder[$a["id"]] ?? 99) <=> ($regionOrder[$b["id"]] ?? 99),
    );
    foreach ($catalog["cities"] as &$city) {
        $city["carCount"] = count(
            array_filter(
                $catalog["vehicles"],
                fn($car) => $car["cityId"] === $city["id"] &&
                    ($car["active"] ?? true) !== false &&
                    ($car["availabilityState"] ?? "READY") === "READY",
            ),
        );
    }
    return $catalog;
}
/** Physical return delays are independent of the original reservation interval. */
function vehicleRecoveryWindows(?string $carId = null, ?string $exclude = null): array
{
    $rows = query(
        "SELECT b.id,b.car_id,GREATEST((b.data->>'recoveryExpectedAt')::timestamptz,t.scheduled_end) AS scheduled_end FROM bookings b LEFT JOIN LATERAL (SELECT scheduled_end FROM logistics_tasks WHERE booking_id=b.id AND type='PICKUP' AND status IN ('PLANNED','ASSIGNED','IN_PROGRESS','RECEIVED') ORDER BY id DESC LIMIT 1) t ON true WHERE b.status='ongoing' AND b.return_at<clock_timestamp() AND COALESCE(b.data->>'returnedAt','')='' AND (?::text IS NULL OR b.car_id=?) AND (?::text IS NULL OR b.id<>?)",
        [$carId, $carId, $exclude, $exclude],
    )->fetchAll(PDO::FETCH_ASSOC);
    $windows = [];
    foreach ($rows as $row) {
        $end = $row["scheduled_end"];
        $unknown = !$end || strtotime($end) <= time();
        $previous = $windows[$row["car_id"]] ?? ["unknown" => false, "until" => null];
        $windows[$row["car_id"]] = [
            "unknown" => $previous["unknown"] || $unknown,
            "until" =>
                $end && (!$previous["until"] || strtotime($end) > strtotime($previous["until"]))
                    ? $end
                    : $previous["until"],
        ];
    }
    return $windows;
}

function recoveryWarning(array $window): string
{
    return $window["unknown"]
        ? "Xe đang trả trễ và chưa có lịch thu hồi dự kiến còn hiệu lực. Chờ admin sắp xếp thu hồi trước khi đặt tiếp."
        : "Xe trước đang trả trễ. Chỉ nhận lịch sau khi dự kiến thu hồi xong: " .
                date("H:i d/m/Y", strtotime($window["until"])) .
                ". Việc giao xe chỉ bắt đầu khi xe thực sự về cửa hàng.";
}

function assertVehicleRecovered(string $carId, string $exclude): void
{
    if (
        query(
            "SELECT id FROM bookings WHERE car_id=? AND id<>? AND (status='ongoing' OR (status='confirmed' AND EXISTS(SELECT 1 FROM logistics_tasks t WHERE t.booking_id=bookings.id AND t.type='DELIVERY' AND t.status='IN_PROGRESS'))) AND COALESCE(data->>'returnedAt','')='' LIMIT 1",
            [$carId, $exclude],
        )->fetchColumn()
    ) {
        fail("Xe chưa được thu hồi về cửa hàng từ đơn trước. Chưa thể bắt đầu giao xe.", 409);
    }
    if (
        query("SELECT availability_state FROM vehicles WHERE id=?", [$carId])->fetchColumn() !==
        "READY"
    ) {
        fail("Xe cần kiểm tra/bảo dưỡng, chưa thể giao cho đơn tiếp theo.", 409);
    }
}

function availabilityFor(string $start, string $end): array
{
    $reasons = [];
    $warnings = [];
    foreach (
        query(
            "SELECT DISTINCT car_id FROM bookings WHERE (status IN ('confirmed','ongoing') OR (status='pending' AND expires_at>clock_timestamp())) AND pickup_at<? AND return_at>?",
            [$end, $start],
        )->fetchAll(PDO::FETCH_COLUMN)
        as $id
    ) {
        $reasons[$id] = "Xe đã được giữ hoặc đặt trong khoảng ngày/giờ này.";
    }
    foreach (
        query(
            "SELECT id FROM vehicles WHERE availability_state<>'READY' OR data->>'active'='false'",
        )->fetchAll(PDO::FETCH_COLUMN)
        as $id
    ) {
        $reasons[$id] = "Xe đang tạm ngừng hoặc cần kiểm tra/bảo dưỡng.";
    }
    foreach (vehicleRecoveryWindows() as $id => $window) {
        $warnings[$id] = recoveryWarning($window);
        if ($window["unknown"] || strtotime($start) < strtotime($window["until"])) {
            $reasons[$id] = $warnings[$id];
        }
    }
    return [
        "ok" => true,
        "unavailable" => array_keys($reasons),
        "reasons" => (object) $reasons,
        "warnings" => (object) $warnings,
    ];
}

function quote(array $data): array
{
    required($data, ["carId", "pickupDate", "returnDate"]);
    $raw = query("SELECT data FROM vehicles WHERE id=?", [$data["carId"]])->fetchColumn();
    if (!$raw) {
        fail("Không tìm thấy xe.", 404);
    }
    $car = json_decode($raw, true);
    if (
        query("SELECT availability_state FROM vehicles WHERE id=?", [
            $data["carId"],
        ])->fetchColumn() !== "READY"
    ) {
        fail("Xe đang cần kiểm tra/bảo dưỡng, chưa nhận đơn mới.", 409);
    }
    if (($car["cityId"] ?? "") === "dl") {
        fail("Khu vực này đã ngừng phục vụ.", 409);
    }
    if (($car["active"] ?? true) === false) {
        fail("Xe đang tạm ngừng nhận đơn.", 409);
    }
    $pickup = DateTimeImmutable::createFromFormat(
        "!Y-m-d H:i",
        $data["pickupDate"] . " " . ($data["pickupTime"] ?? "08:00"),
    );
    $return = DateTimeImmutable::createFromFormat(
        "!Y-m-d H:i",
        $data["returnDate"] . " " . ($data["returnTime"] ?? "20:00"),
    );
    if (
        !$pickup ||
        !$return ||
        $pickup->format("H:i") !== ($data["pickupTime"] ?? "08:00") ||
        $return->format("H:i") !== ($data["returnTime"] ?? "20:00") ||
        $pickup->format("Y-m-d") !== $data["pickupDate"] ||
        $return->format("Y-m-d") !== $data["returnDate"] ||
        $return <= $pickup ||
        $pickup < new DateTimeImmutable()
    ) {
        fail("Ngày giờ thuê không hợp lệ.");
    }
    $window = vehicleRecoveryWindows((string) $data["carId"])[$data["carId"]] ?? null;
    if ($window && ($window["unknown"] || $pickup->getTimestamp() < strtotime($window["until"]))) {
        fail(recoveryWarning($window), 409);
    }
    $days = rentalDays($pickup, $return);
    $delivery = $data["deliveryMode"] ?? "pickup";
    if (
        !in_array($delivery, ["pickup", "delivery"], true) ||
        ($delivery === "delivery" && !$car["delivery"])
    ) {
        fail("Hình thức nhận xe không hợp lệ.");
    }
    $insurance = $data["insuranceType"] ?? "basic";
    if (!in_array($insurance, ["basic", "standard"], true)) {
        fail("Bảo hiểm không hợp lệ.");
    }
    if ($delivery === "delivery") {
        assertServiceHours($delivery, $pickup);
        assertServiceHours($delivery, $return);
    }
    $duration = rentalDuration($pickup, $return, (int) $car["pricePerDay"]);
    $subtotal = $duration["subtotal"];
    $discount = 0;
    $code = strtoupper(trim($data["promoCode"] ?? ""));
    if ($code !== "") {
        $rawPromo = query("SELECT data FROM promotions WHERE code=?", [$code])->fetchColumn();
        $promo = $rawPromo ? json_decode($rawPromo, true) : null;
        if (!$promo) {
            fail("Mã giảm giá không hợp lệ hoặc hết hạn.");
        }
        $discount = promotionDiscount($promo, $subtotal, $days, new DateTimeImmutable());
    }
    $deliveryFee = $delivery === "delivery" ? $car["deliveryFee"] : 0;
    $insuranceFee = $insurance === "standard" ? 65000 * $days : 0;
    $amounts = rentalAmounts(
        (int) $car["pricePerDay"],
        $days,
        (int) $deliveryFee,
        $insuranceFee,
        $discount,
    );
    $amounts["subtotal"] = $subtotal;
    $amounts["discountAmount"] = min($discount, $subtotal);
    $amounts["totalAmount"] = $subtotal + $deliveryFee + $insuranceFee - $amounts["discountAmount"];
    $amounts["depositAmount"] = (int) round($amounts["totalAmount"] * 0.3);
    $total = $amounts["totalAmount"];
    return [
        "carId" => $car["id"],
        "pickupDate" => $data["pickupDate"],
        "returnDate" => $data["returnDate"],
        "pickupTime" => $pickup->format("H:i"),
        "returnTime" => $return->format("H:i"),
        "days" => $days,
        "rentalHours" => $duration["rentalHours"],
        "hourFee" => $duration["hourFee"],
        "pricePerDay" => $car["pricePerDay"],
        "subtotal" => $subtotal,
        "deliveryMode" => $delivery,
        "insuranceType" => $insurance,
        "deliveryFee" => $deliveryFee,
        "insuranceFee" => $insuranceFee,
        "promoCode" => $code,
        "discountAmount" => $discount,
        "totalAmount" => $total,
        "depositAmount" => $amounts["depositAmount"],
    ];
}

function createVehicle(array $data, bool $update = false): void
{
    requireAdmin();
    $policy = rentalFeePolicy();
    $data = array_merge($data, [
        "kmLimit" => $policy["dailyKm"],
        "overKmFee" => $policy["kmRate"],
        "overTimeFee" => $policy["hourRate"],
        "cleaningFee" => $policy["cleaningFee"],
    ]);
    $previousType = $update
        ? query("SELECT data->>'vehicleType' FROM vehicles WHERE id=?", [
            $data["id"] ?? "",
        ])->fetchColumn()
        : null;
    $data["vehicleType"] = $data["vehicleType"] ?? ($previousType ?: "car");
    if (!in_array($data["vehicleType"], ["car", "motorbike"], true)) {
        fail("Phân loại xe không hợp lệ.");
    }
    $motorbike = $data["vehicleType"] === "motorbike";
    required($data, [
        "id",
        "name",
        "brand",
        "bodyType",
        "year",
        "seats",
        "transmission",
        "fuel",
        "pricePerDay",
        "cityId",
        "district",
        "address",
        "images",
        "ownerName",
    ]);
    if (!preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $data["id"]) || strlen($data["id"]) > 100) {
        fail("Mã xe cần gồm chữ thường, số và dấu gạch ngang, tối đa 100 ký tự.");
    }
    foreach (
        [
            "pricePerDay" => [1, 100000000],
            "deliveryFee" => [0, 100000000],
            "year" => [1900, (int) date("Y") + 2],
            "seats" => [2, $motorbike ? 2 : 50],
            "kmLimit" => [0, 100000],
            "overKmFee" => [0, 100000000],
            "overTimeFee" => [0, 100000000],
            "cleaningFee" => [0, 100000000],
        ]
        as $key => $range
    ) {
        $value = $data[$key] ?? 0;
        if (
            filter_var($value, FILTER_VALIDATE_INT) === false ||
            $value < $range[0] ||
            $value > $range[1]
        ) {
            $names = [
                "year" => "Năm sản xuất",
                "seats" => "Số chỗ",
                "pricePerDay" => "Giá thuê mỗi ngày",
                "deliveryFee" => "Phí giao xe",
                "kmLimit" => "Giới hạn km",
                "overKmFee" => "Phí vượt km",
                "overTimeFee" => "Phí quá giờ",
                "cleaningFee" => "Phí vệ sinh",
            ];
            fieldError($key, ($names[$key] ?? "Giá trị nhập") . " không hợp lệ.");
        }
        $data[$key] = (int) $value;
    }
    if (
        !in_array(
            $data["transmission"],
            $motorbike ? ["Tay ga", "Số", "Côn tay"] : ["Tự động", "Số sàn"],
            true,
        ) ||
        !in_array($data["fuel"], ["Xăng", "Dầu", "Dầu diesel", "Điện", "Hybrid"], true) ||
        !in_array(
            $data["bodyType"],
            $motorbike
                ? ["Xe tay ga", "Xe số", "Xe côn tay"]
                : ["Sedan", "SUV", "SUV/CUV", "Hatchback", "MPV", "Pickup"],
            true,
        )
    ) {
        fail("Loại xe, nhiên liệu hoặc hộp số không hợp lệ.");
    }
    $cities = siteContent()["cities"];
    $city = null;
    foreach ($cities as $item) {
        if ($item["id"] === $data["cityId"]) {
            $city = $item;
        }
    }
    if (!$city) {
        fail("Thành phố không hợp lệ.");
    }
    if (!is_array($data["images"]) || count($data["images"]) < 1 || count($data["images"]) > 10) {
        fail("Cần từ 1 đến 10 ảnh xe.");
    }
    foreach ($data["images"] as $url) {
        if (!is_string($url)) {
            fail("Đường dẫn ảnh không hợp lệ.");
        }
        $local =
            preg_match('~^uploads/vehicles/[a-f0-9]{32}\.(jpg|png|webp)$~', $url) &&
            is_file(dirname(__DIR__, 2) . "/frontend/" . $url);
        $remote =
            filter_var($url, FILTER_VALIDATE_URL) &&
            in_array(parse_url($url, PHP_URL_SCHEME), ["http", "https"], true) &&
            strlen($url) <= 2000;
        if (!$local && !$remote) {
            fail("Chọn ảnh đã tải lên hoặc đường dẫn HTTP/HTTPS hợp lệ.");
        }
    }
    $car = array_intersect_key(
        $data,
        array_flip([
            "vehicleType",
            "id",
            "name",
            "brand",
            "bodyType",
            "year",
            "seats",
            "transmission",
            "fuel",
            "pricePerDay",
            "cityId",
            "district",
            "address",
            "images",
            "deliveryFee",
            "kmLimit",
            "overKmFee",
            "overTimeFee",
            "cleaningFee",
        ]),
    );
    foreach (["delivery", "noDeposit", "instantBook", "active"] as $key) {
        $car[$key] = ($data[$key] ?? $key === "active") === true;
    }
    $car["city"] = $city["name"];
    $car["consumption"] = trim($data["consumption"] ?? "Chưa cập nhật");
    $car["description"] = trim($data["description"] ?? "");
    $car["features"] = array_values(
        array_filter(array_map("trim", explode(",", (string) ($data["features"] ?? "")))),
    );
    $car["originalPrice"] = $car["pricePerDay"];
    $car["discountTag"] = "";
    $car["rating"] = 0;
    $car["trips"] = 0;
    $car["reviews"] = [];
    $car["owner"] = [
        "name" => trim($data["ownerName"]),
        "avatar" => "MC",
        "joined" => date("Y"),
        "responseRate" => "Chưa có dữ liệu",
        "responseTime" => "Chưa có dữ liệu",
        "completedTrips" => 0,
    ];
    if ($update) {
        $previous = query("SELECT data FROM vehicles WHERE id=?", [$car["id"]])->fetchColumn();
        if (!$previous) {
            fail("Không tìm thấy xe.", 404);
        }
        $previous = json_decode($previous, true);
        $car["owner"] = array_merge($previous["owner"] ?? [], $car["owner"]);
        $car["owner"]["joined"] = $previous["owner"]["joined"] ?? date("Y");
        $updated = query("UPDATE vehicles SET data=?::jsonb WHERE id=? RETURNING id", [
            json_encode($car, JSON_THROW_ON_ERROR),
            $car["id"],
        ])->fetchColumn();
        if (!$updated) {
            fail("Không tìm thấy xe.", 404);
        }
    } else {
        query("INSERT INTO vehicles(id,data) VALUES(?,?::jsonb)", [
            $car["id"],
            json_encode($car, JSON_THROW_ON_ERROR),
        ]);
    }
    respond(["ok" => true, "vehicle" => $car], $update ? 200 : 201);
}

function uploadVehiclePhoto(): void
{
    requireAdmin();
    if ($_SERVER["REQUEST_METHOD"] !== "POST") {
        fail("Phương thức không hỗ trợ.", 405);
    }
    if (!hash_equals($_SESSION["csrf"], $_SERVER["HTTP_X_CSRF_TOKEN"] ?? "")) {
        fail("Phiên làm việc không hợp lệ.", 403);
    }
    $file = $_FILES["photo"] ?? null;
    if (!$file || $file["error"] !== UPLOAD_ERR_OK || $file["size"] > 5 * 1024 * 1024) {
        fail("Ảnh xe tối đa 5 MB.");
    }
    $mime = new finfo(FILEINFO_MIME_TYPE)->file($file["tmp_name"]);
    $extensions = [
        "image/jpeg" => "jpg",
        "image/png" => "png",
        "image/webp" => "webp",
    ];
    if (!isset($extensions[$mime]) || !getimagesize($file["tmp_name"])) {
        fail("Chọn ảnh JPG, PNG hoặc WebP hợp lệ.");
    }
    $directory = dirname(__DIR__, 2) . "/frontend/uploads/vehicles";
    if (!is_dir($directory)) {
        mkdir($directory, 0755, true);
    }
    $filename = bin2hex(random_bytes(16)) . "." . $extensions[$mime];
    if (!move_uploaded_file($file["tmp_name"], $directory . "/" . $filename)) {
        fail("Không thể lưu ảnh xe.", 500);
    }
    respond(["ok" => true, "url" => "uploads/vehicles/" . $filename], 201);
}
