<?php
declare(strict_types=1);

// Delivery may start and complete up to two hours before the booked handover.
// Store returns can be received early after a successful handover.
// Doorstep collection retains its approved schedule.
function logisticsEarliestStart(
    string $type,
    int $scheduledAt,
    int $pickupAt,
    string $mode = "AT_ADDRESS",
): int {
    if ($type === "PICKUP" && $mode === "AT_STORE") {
        return 0;
    }
    return $type === "DELIVERY" ? max($scheduledAt, $pickupAt) - 2 * 3600 : $scheduledAt;
}

function logisticsSchedule(array $data): array
{
    $tz = new DateTimeZone("Asia/Ho_Chi_Minh");
    $values = [];
    foreach (["scheduledStart", "scheduledEnd"] as $key) {
        $raw = (string) ($data[$key] ?? "");
        $date = DateTimeImmutable::createFromFormat("!Y-m-d\TH:i", $raw, $tz);
        if (!$date || $date->format("Y-m-d\TH:i") !== $raw) {
            throw new DomainException("Lịch giao nhận không hợp lệ.");
        }
        $values[] = $date;
    }
    if ($values[1] <= $values[0]) {
        throw new DomainException("Giờ kết thúc phải sau giờ bắt đầu.");
    }
    return array_map(fn($d) => $d->format(DATE_ATOM), $values);
}

function logisticsInspection(array $data): array
{
    $km = filter_var($data["odometerKm"] ?? null, FILTER_VALIDATE_FLOAT);
    $fuel = filter_var($data["fuelPercent"] ?? null, FILTER_VALIDATE_INT);
    if ($km === false || !is_finite($km) || $km < 0 || $km > 999999999 || round($km, 1) != $km) {
        throw new DomainException("Số km cần không âm, tối đa một chữ số thập phân.");
    }
    if ($fuel === false || $fuel < 0 || $fuel > 100) {
        throw new DomainException("Nhiên liệu cần từ 0 đến 100%.");
    }
    $notes = [];
    foreach (["conditionNote", "accessoriesNote", "damageNote"] as $field) {
        $text = trim((string) ($data[$field] ?? ""));
        if ($text === "" || mb_strlen($text) > 2000) {
            throw new DomainException(
                "Điền tình trạng, phụ kiện và hư hỏng, mỗi mục tối đa 2000 ký tự; ghi Không có nếu phù hợp.",
            );
        }
        $notes[] = $text;
    }
    return [$km, $fuel, ...$notes];
}

function logisticsProgressLabel(array $p): string
{
    if ((int) $p["total_vehicles"] === 0) {
        return "Chưa có xe";
    }
    if ((int) $p["returned_vehicles"] === (int) $p["total_vehicles"]) {
        return "Đã thu hồi đủ";
    }
    if ((int) $p["returned_vehicles"] > 0 || (int) $p["received_not_at_depot"] > 0) {
        return "Đang thu hồi từng phần";
    }
    if ((int) $p["delivered_vehicles"] === (int) $p["total_vehicles"]) {
        return "Đã giao đủ";
    }
    return (int) $p["delivered_vehicles"] > 0 ? "Đã giao một phần" : "Chưa giao";
}
