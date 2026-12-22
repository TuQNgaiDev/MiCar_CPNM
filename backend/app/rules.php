<?php
declare(strict_types=1);

function rentalDuration(DateTimeImmutable $pickup, DateTimeImmutable $return, int $price = 0): array
{
    $seconds = $return->getTimestamp() - $pickup->getTimestamp();
    if ($seconds <= 0) {
        throw new DomainException("Giờ trả xe phải sau giờ nhận xe.");
    }
    $days = max(1, intdiv($seconds, 86400));
    $hours = $seconds >= 86400 ? intdiv($seconds % 86400, 3600) : 0;
    $hourFee = (int) round(($price * $hours) / 24);
    return [
        "days" => $days,
        "rentalHours" => $hours,
        "hourFee" => $hourFee,
        "subtotal" => $days * $price + $hourFee,
    ];
}

function rentalDays(DateTimeImmutable $pickup, DateTimeImmutable $return): int
{
    return rentalDuration($pickup, $return)["days"];
}

function assertServiceHours(string $mode, DateTimeInterface $at): void
{
    $hour = (int) new DateTimeImmutable($at->format(DATE_ATOM))
        ->setTimezone(new DateTimeZone("Asia/Ho_Chi_Minh"))
        ->format("G");
    if (in_array($mode, ["delivery", "AT_ADDRESS"], true) && ($hour >= 22 || $hour < 5)) {
        throw new DomainException(
            "Không hỗ trợ giao/nhận tận nơi từ 22:00 đến trước 05:00. Chọn giờ khác hoặc giao/nhận tại cửa hàng.",
        );
    }
}

function fuelSurcharge(int $out, int $in, array $policy): array
{
    if (min($out, $in) < 0 || max($out, $in) > 100) {
        throw new DomainException("Nhiên liệu cần từ 0 đến 100%.");
    }
    $loss = max(0, $out - $in);
    $rate = (int) ($policy["fuelRate"] ?? 0);
    return [
        "fuelOut" => $out,
        "fuelIn" => $in,
        "fuelLoss" => $loss,
        "fuelRate" => $rate,
        "fuelFee" => $loss > 30 ? $loss * $rate : 0,
    ];
}

function promotionDiscount(array $promo, int $subtotal, int $days, DateTimeImmutable $now): int
{
    $expires = DateTimeImmutable::createFromFormat(
        "!d/m/Y",
        (string) ($promo["validUntil"] ?? ""),
        $now->getTimezone(),
    );
    if (
        !$expires ||
        $expires->format("d/m/Y") !== ($promo["validUntil"] ?? "") ||
        $expires->modify("+1 day") <= $now ||
        ($promo["active"] ?? true) === false ||
        $days < ($promo["minDays"] ?? 1)
    ) {
        throw new DomainException("Mã giảm giá không hợp lệ hoặc hết hạn.");
    }
    $percent = (int) ($promo["discountPercent"] ?? 0);
    $fixed = (int) ($promo["discountFixed"] ?? 0);
    $cap = (int) ($promo["maxDiscount"] ?? 0);
    if (
        $subtotal < 0 ||
        $days < 1 ||
        $percent < 0 ||
        $percent > 100 ||
        $fixed < 0 ||
        $cap < 0 ||
        ($percent > 0 && $fixed > 0)
    ) {
        throw new DomainException("Thông số mã giảm giá không hợp lệ.");
    }
    $discount = $percent > 0 ? (int) round(($subtotal * $percent) / 100) : $fixed;
    return min($subtotal, $discount, $cap > 0 ? $cap : $subtotal);
}

function rentalAmounts(int $price, int $days, int $delivery, int $insurance, int $discount): array
{
    if ($price < 1 || $days < 1 || min($delivery, $insurance, $discount) < 0) {
        throw new DomainException("Các khoản tiền thuê không hợp lệ.");
    }
    $subtotal = $price * $days;
    $discount = min($discount, $subtotal);
    $total = $subtotal + $delivery + $insurance - $discount;
    return [
        "subtotal" => $subtotal,
        "discountAmount" => $discount,
        "totalAmount" => $total,
        "depositAmount" => (int) round($total * 0.3),
    ];
}

function refundBreakdown(int $deposit, int $balance, int $secondsBeforePickup): array
{
    if (min($deposit, $balance) < 0) {
        throw new DomainException("Số tiền đã thu không hợp lệ.");
    }
    $rate = $secondsBeforePickup >= 7 * 86400 ? 100 : ($secondsBeforePickup >= 48 * 3600 ? 70 : 0);
    $depositRefund = (int) round(($deposit * $rate) / 100);
    return [
        "depositRefund" => $depositRefund,
        "balanceRefund" => $balance,
        "refundAmount" => $depositRefund + $balance,
        "retainedAmount" => $deposit - $depositRefund,
    ];
}

function quoteMatches(array $quote, array $accepted): bool
{
    foreach (["totalAmount", "depositAmount"] as $field) {
        if (!array_key_exists($field, $accepted)) {
            return false;
        }
    }
    foreach (
        [
            "pricePerDay",
            "days",
            "deliveryFee",
            "insuranceFee",
            "discountAmount",
            "totalAmount",
            "depositAmount",
        ]
        as $field
    ) {
        if (
            array_key_exists($field, $accepted) &&
            filter_var($accepted[$field], FILTER_VALIDATE_INT) !== $quote[$field]
        ) {
            return false;
        }
    }
    return true;
}

function rentalTransitionError(string $operation, array $booking, string $deliveryStatus): ?string
{
    $required = [
        "confirm" => "pending",
        "start" => "confirmed",
        "complete" => "ongoing",
    ];
    if (!isset($required[$operation]) || ($booking["status"] ?? "") !== $required[$operation]) {
        return "Chuyển trạng thái không hợp lệ.";
    }
    if (
        $operation === "start" &&
        ($booking["deliveryMode"] ?? "pickup") === "delivery" &&
        $deliveryStatus !== "delivered"
    ) {
        return "Cần xác nhận đã giao xe trước khi bàn giao chuyến giao tận nơi.";
    }
    if ($operation === "complete") {
        if (empty($booking["balancePaid"])) {
            return "Cần ghi nhận khoản thanh toán còn lại trước khi hoàn tất chuyến.";
        }
        if (empty($booking["receivedAt"])) {
            return "Khách cần xác nhận đã nhận xe trước khi hoàn tất chuyến.";
        }
        if (
            ($booking["deliveryMode"] ?? "pickup") === "delivery" &&
            $deliveryStatus !== "delivered"
        ) {
            return "Trạng thái giao xe chưa hoàn tất.";
        }
    }
    return null;
}

function verificationError(array $profile, bool $identityPhoto, bool $licensePhoto): ?string
{
    if (
        trim((string) ($profile["cccd"] ?? "")) === "" ||
        trim((string) ($profile["licenseNumber"] ?? "")) === ""
    ) {
        return "Hồ sơ cần số CCCD và GPLX trước khi xác minh.";
    }
    if (!$identityPhoto || !$licensePhoto) {
        return "Hồ sơ cần ảnh CCCD và GPLX trước khi xác minh.";
    }
    return null;
}

function holdIsActive(int $expiresAt, int $now): bool
{
    return $expiresAt > $now;
}

/** Versioned terms are copied into new orders; existing orders keep their agreed price. */
function rentalFeePolicy(): array
{
    return [
        "version" => 2,
        "dailyKm" => 500,
        "kmThreshold" => 10,
        "kmRate" => 20000,
        "lateThresholdMinutes" => 0,
        "hourRate" => 100000,
        "hourRounding" => "floor",
        "cleaningFee" => 200000,
        "fuelThreshold" => 30,
        "fuelRateCar" => 20000,
        "fuelRateMotorbike" => 10000,
        "billing" => "24h-day-then-whole-hours",
        "serviceHours" => "05:00-22:00",
    ];
}

function rentalSurcharges(
    int $days,
    float $outKm,
    float $inKm,
    int $dueAt,
    int $receivedAt,
    array $policy,
): array {
    if ($days < 1 || !is_finite($outKm) || !is_finite($inKm) || $outKm < 0 || $inKm < $outKm) {
        throw new DomainException("Số km giao/nhận không hợp lệ.");
    }
    $distance = round($inKm - $outKm, 1);
    $included = $days * $policy["dailyKm"];
    $excess = round(max(0, $distance - $included), 1);
    $lateMinutes = max(0, (int) floor(($receivedAt - $dueAt) / 60));
    $hours = $lateMinutes > $policy["lateThresholdMinutes"] ? (int) floor($lateMinutes / 60) : 0;
    $kmFee = $excess >= $policy["kmThreshold"] ? (int) round($excess * $policy["kmRate"]) : 0;
    $lateDays = 0;
    if (($policy["version"] ?? 1) >= 2) {
        $lateDays = intdiv($hours, 24);
        $hours = $hours % 24;
    }
    $timeFee = $lateDays * (int) ($policy["pricePerDay"] ?? 0) + $hours * $policy["hourRate"];
    return [
        "distanceKm" => $distance,
        "includedKm" => $included,
        "excessKm" => $excess,
        "lateMinutes" => $lateMinutes,
        "chargedHours" => $hours,
        "chargedDays" => $lateDays,
        "kmFee" => $kmFee,
        "timeFee" => $timeFee,
        "total" => $kmFee + $timeFee,
    ];
}

function accountName(mixed $value): string
{
    if (!is_string($value)) {
        throw new DomainException("Họ tên không hợp lệ.");
    }
    $value = trim(preg_replace("/\s+/u", " ", $value));
    if ($value === "" || mb_strlen($value) > 100) {
        throw new DomainException("Họ tên cần từ 1 đến 100 ký tự, không chỉ gồm khoảng trắng.");
    }
    return $value;
}

function accountPhone(mixed $value): string
{
    if (!is_string($value)) {
        throw new DomainException("Số điện thoại không hợp lệ.");
    }
    $value = preg_replace("/[\s().-]+/u", "", $value);
    if (preg_match('/^(?:\+84|84)([35789][0-9]{8})$/', $value, $m)) {
        $value = "0" . $m[1];
    }
    if (!preg_match('/^0[35789][0-9]{8}$/', $value)) {
        throw new DomainException(
            "Số điện thoại di động Việt Nam cần 10 chữ số, bắt đầu bằng 03, 05, 07, 08 hoặc 09; có thể dùng +84.",
        );
    }
    return $value;
}

function accountDob(mixed $value, ?string $today = null): string
{
    if (!is_string($value)) {
        throw new DomainException("Ngày sinh không hợp lệ.");
    }
    if ($value === "") {
        return "";
    }
    $date = DateTimeImmutable::createFromFormat("!Y-m-d", $value);
    if (!$date || $date->format("Y-m-d") !== $value || $value > ($today ?? date("Y-m-d"))) {
        throw new DomainException("Ngày sinh phải là ngày hợp lệ và không được ở tương lai.");
    }
    return $value;
}

/** Build a single auditable financial view from persisted payment ledger totals. */
function bookingFinancialSummary(array $booking, array $ledger): array
{
    $paid =
        max(0, (int) ($ledger["deposit"] ?? 0)) +
        max(0, (int) ($ledger["balance"] ?? 0)) +
        max(0, (int) ($ledger["surcharge"] ?? 0));
    $refunded = max(0, (int) ($ledger["refund"] ?? 0));
    $extra = max(0, (int) ($booking["feeAssessment"]["total"] ?? 0));
    $approved = !empty($booking["customerReturnedAt"]) ? $extra : 0;
    $contract = max(0, (int) ($booking["totalAmount"] ?? 0));
    $closed = in_array($booking["status"], ["cancelled", "expired"], true);
    $payable = $closed ? 0 : $contract + $approved;
    return [
        "baseRent" => (int) ($booking["pricePerDay"] ?? 0) * (int) ($booking["days"] ?? 0),
        "scheduledHourFee" => (int) ($booking["hourFee"] ?? 0),
        "deliveryFee" => (int) ($booking["deliveryFee"] ?? 0),
        "insuranceFee" => (int) ($booking["insuranceFee"] ?? 0),
        "rentalTotal" => $contract,
        "discount" => (int) ($booking["discountAmount"] ?? 0),
        "reservationDue" => (int) ($booking["depositAmount"] ?? 0),
        "approvedSurcharge" => $approved,
        "pendingSurcharge" => $extra - $approved,
        "grandTotal" => $contract + $approved,
        "payableTotal" => $payable,
        "depositPaid" => (int) ($ledger["deposit"] ?? 0),
        "rentalBalancePaid" => (int) ($ledger["balance"] ?? 0),
        "surchargePaid" => (int) ($ledger["surcharge"] ?? 0),
        "paidTotal" => $paid,
        "refunded" => $refunded,
        "netPaid" => max(0, $paid - $refunded),
        "remaining" => $closed ? 0 : max(0, $payable - $paid + $refunded),
        "refundRemaining" =>
            $booking["status"] === "cancelled"
                ? max(0, (int) ($booking["refundAmount"] ?? 0) - $refunded)
                : 0,
    ];
}
