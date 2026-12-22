<?php
declare(strict_types=1);
require __DIR__ . "/../backend/app/rules.php";
$passed = 0;
$failed = 0;
function test(string $id, callable $body): void
{
    global $passed, $failed;
    try {
        $body();
        $passed++;
        echo "PASS $id\n";
    } catch (Throwable $error) {
        $failed++;
        echo "FAIL $id — " . $error->getMessage() . "\n";
    }
}

function same(mixed $actual, mixed $expected): void
{
    if ($actual !== $expected) {
        throw new RuntimeException(
            "Expected " . json_encode($expected) . " got " . json_encode($actual),
        );
    }
}

function rejects(callable $body): void
{
    try {
        $body();
    } catch (DomainException $error) {
        return;
    }
    throw new RuntimeException("Expected business-rule rejection.");
}
$tz = new DateTimeZone("Asia/Ho_Chi_Minh");
$at = fn(string $value) => new DateTimeImmutable($value, $tz);
test(
    "UT-PRICE-01 two calendar days",
    fn() => same(rentalDays($at("2027-01-01 08:00"), $at("2027-01-03 20:00")), 2),
);
test(
    "UT-PRICE-02 same day minimum one",
    fn() => same(rentalDays($at("2027-01-01 08:00"), $at("2027-01-01 20:00")), 1),
);
test(
    "UT-PRICE-03 reject equal times",
    fn() => rejects(fn() => rentalDays($at("2027-01-01"), $at("2027-01-01"))),
);
test(
    "UT-PRICE-04 reject reverse dates",
    fn() => rejects(fn() => rentalDays($at("2027-01-02"), $at("2027-01-01"))),
);
test(
    "UT-PRICE-05 subtotal",
    fn() => same(rentalAmounts(680000, 2, 0, 0, 0)["totalAmount"], 1360000),
);
test(
    "UT-PRICE-06 delivery insurance discount",
    fn() => same(rentalAmounts(680000, 2, 80000, 130000, 100000)["totalAmount"], 1470000),
);
test(
    "UT-PRICE-07 deposit thirty percent",
    fn() => same(rentalAmounts(680000, 2, 0, 0, 0)["depositAmount"], 408000),
);
test(
    "UT-PRICE-08 integer rounding",
    fn() => same(rentalAmounts(1, 2, 0, 0, 0)["depositAmount"], 1),
);
test(
    "UT-PRICE-09 discount cannot exceed rental subtotal",
    fn() => same(rentalAmounts(100, 1, 20, 0, 500)["totalAmount"], 20),
);
test("UT-PRICE-10 reject negative fee", fn() => rejects(fn() => rentalAmounts(100, 1, -1, 0, 0)));
test(
    "UT-PRICE-11 reject zero rental days",
    fn() => rejects(fn() => rentalAmounts(100, 0, 0, 0, 0)),
);
$promo = [
    "validUntil" => "31/12/2027",
    "discountPercent" => 10,
    "maxDiscount" => 100000,
    "minDays" => 2,
];
test(
    "UT-PROMO-01 cap",
    fn() => same(promotionDiscount($promo, 1360000, 2, $at("2027-01-01")), 100000),
);
test(
    "UT-PROMO-02 zero means unlimited cap",
    fn() => same(
        promotionDiscount(array_merge($promo, ["maxDiscount" => 0]), 1360000, 2, $at("2027-01-01")),
        136000,
    ),
);
test(
    "UT-PROMO-03 fixed amount clamped to subtotal",
    fn() => same(
        promotionDiscount(
            ["validUntil" => "31/12/2027", "discountFixed" => 100000],
            50000,
            1,
            $at("2027-01-01"),
        ),
        50000,
    ),
);
test(
    "UT-PROMO-04 minimum days boundary",
    fn() => rejects(fn() => promotionDiscount($promo, 1360000, 1, $at("2027-01-01"))),
);
test(
    "UT-PROMO-05 final valid second",
    fn() => same(promotionDiscount($promo, 1360000, 2, $at("2027-12-31 23:59:59")), 100000),
);
test(
    "UT-PROMO-06 first expired second",
    fn() => rejects(fn() => promotionDiscount($promo, 1360000, 2, $at("2028-01-01 00:00:00"))),
);
test(
    "UT-PROMO-07 disabled",
    fn() => rejects(
        fn() => promotionDiscount(
            array_merge($promo, ["active" => false]),
            1360000,
            2,
            $at("2027-01-01"),
        ),
    ),
);
test(
    "UT-PROMO-08 conflicting types",
    fn() => rejects(
        fn() => promotionDiscount(
            array_merge($promo, ["discountFixed" => 1]),
            1360000,
            2,
            $at("2027-01-01"),
        ),
    ),
);
test(
    "UT-PROMO-09 invalid calendar date",
    fn() => rejects(
        fn() => promotionDiscount(
            array_merge($promo, ["validUntil" => "31/02/2027"]),
            1360000,
            2,
            $at("2027-01-01"),
        ),
    ),
);
foreach (
    [
        [604801, 408000],
        [604800, 408000],
        [604799, 285600],
        [172801, 285600],
        [172800, 285600],
        [172799, 0],
        [0, 0],
        [-1, 0],
    ]
    as [$seconds, $expected]
) {
    test(
        "UT-REFUND-" . $seconds,
        fn() => same(refundBreakdown(408000, 0, $seconds)["refundAmount"], $expected),
    );
}
test(
    "UT-REFUND-full-paid-before-seven-days",
    fn() => same(refundBreakdown(408000, 952000, 604800)["refundAmount"], 1360000),
);
test(
    "UT-REFUND-full-paid-under-48h",
    fn() => same(refundBreakdown(408000, 952000, 172799)["refundAmount"], 952000),
);
test(
    "UT-REFUND-retained-deposit",
    fn() => same(refundBreakdown(408000, 952000, 172800)["retainedAmount"], 122400),
);
test("UT-REFUND-unpaid", fn() => same(refundBreakdown(0, 0, 604800)["refundAmount"], 0));
test("UT-REFUND-invalid-negative", fn() => rejects(fn() => refundBreakdown(-1, 0, 604800)));
$quote = [
    "pricePerDay" => 680000,
    "days" => 2,
    "deliveryFee" => 0,
    "insuranceFee" => 0,
    "discountAmount" => 0,
    "totalAmount" => 1360000,
    "depositAmount" => 408000,
];
test("UT-QUOTE-01 same accepted quote", fn() => same(quoteMatches($quote, $quote), true));
test(
    "UT-QUOTE-02 changed amount requires consent",
    fn() => same(quoteMatches($quote, array_merge($quote, ["totalAmount" => 1560000])), false),
);
test("UT-QUOTE-03 missing consent", fn() => same(quoteMatches($quote, []), false));
test(
    "UT-QUOTE-04 wrong deposit",
    fn() => same(quoteMatches($quote, array_merge($quote, ["depositAmount" => 1])), false),
);
test(
    "UT-QUOTE-05 decimal amount rejected",
    fn() => same(quoteMatches($quote, array_merge($quote, ["totalAmount" => 1360000.5])), false),
);
$ongoing = [
    "status" => "ongoing",
    "deliveryMode" => "delivery",
    "balancePaid" => true,
    "receivedAt" => "2027-01-01",
];
test(
    "UT-STATE-01 normal completion",
    fn() => same(rentalTransitionError("complete", $ongoing, "delivered"), null),
);
test(
    "UT-STATE-02 missing receipt",
    fn() => same(
        rentalTransitionError(
            "complete",
            array_merge($ongoing, ["receivedAt" => null]),
            "delivered",
        ) !== null,
        true,
    ),
);
test(
    "UT-STATE-03 incomplete payment",
    fn() => same(
        rentalTransitionError(
            "complete",
            array_merge($ongoing, ["balancePaid" => false]),
            "delivered",
        ) !== null,
        true,
    ),
);
test(
    "UT-STATE-04 incomplete delivery",
    fn() => same(rentalTransitionError("complete", $ongoing, "waiting") !== null, true),
);
test(
    "UT-STATE-05 handover before delivery",
    fn() => same(
        rentalTransitionError(
            "start",
            ["status" => "confirmed", "deliveryMode" => "delivery"],
            "waiting",
        ) !== null,
        true,
    ),
);
test(
    "UT-STATE-06 pickup handover",
    fn() => same(
        rentalTransitionError(
            "start",
            ["status" => "confirmed", "deliveryMode" => "pickup"],
            "waiting",
        ),
        null,
    ),
);
test(
    "UT-STATE-07 wrong source state",
    fn() => same(
        rentalTransitionError(
            "complete",
            array_merge($ongoing, ["status" => "pending"]),
            "delivered",
        ) !== null,
        true,
    ),
);
test(
    "UT-STATE-08 unknown transition",
    fn() => same(rentalTransitionError("unknown", $ongoing, "delivered") !== null, true),
);
test(
    "UT-VERIFY-01 missing identity numbers",
    fn() => same(verificationError([], true, true) !== null, true),
);
test(
    "UT-VERIFY-02 missing photo",
    fn() => same(
        verificationError(["cccd" => "123", "licenseNumber" => "456"], true, false) !== null,
        true,
    ),
);
test(
    "UT-VERIFY-03 complete manual review inputs",
    fn() => same(verificationError(["cccd" => "123", "licenseNumber" => "456"], true, true), null),
);
test(
    "UT-HOLD-01 14m59s active",
    fn() => same(
        holdIsActive(
            $at("2027-01-01 08:15:00")->getTimestamp(),
            $at("2027-01-01 08:14:59")->getTimestamp(),
        ),
        true,
    ),
);
test(
    "UT-HOLD-02 exactly fifteen minutes expired",
    fn() => same(
        holdIsActive(
            $at("2027-01-01 08:15:00")->getTimestamp(),
            $at("2027-01-01 08:15:00")->getTimestamp(),
        ),
        false,
    ),
);
test(
    "UT-HOLD-03 15m01s expired",
    fn() => same(
        holdIsActive(
            $at("2027-01-01 08:15:00")->getTimestamp(),
            $at("2027-01-01 08:15:01")->getTimestamp(),
        ),
        false,
    ),
);
require __DIR__ . "/../backend/app/logistics-rules.php";
$validInspection = [
    "odometerKm" => 1000.1,
    "fuelPercent" => 80,
    "conditionNote" => "Bình thường",
    "accessoriesNote" => "Chìa khóa",
    "damageNote" => "Không có",
];
test("UT-VR6-01 valid inspection", fn() => same(logisticsInspection($validInspection)[0], 1000.1));
test(
    "UT-VR6-02 zero odometer",
    fn() => same(logisticsInspection(array_merge($validInspection, ["odometerKm" => 0]))[0], 0.0),
);
test(
    "UT-VR6-03 negative odometer",
    fn() => rejects(
        fn() => logisticsInspection(array_merge($validInspection, ["odometerKm" => -1])),
    ),
);
test(
    "UT-VR6-04 excessive precision",
    fn() => rejects(
        fn() => logisticsInspection(array_merge($validInspection, ["odometerKm" => 1.23])),
    ),
);
test(
    "UT-VR6-05 fuel zero",
    fn() => same(logisticsInspection(array_merge($validInspection, ["fuelPercent" => 0]))[1], 0),
);
test(
    "UT-VR6-06 fuel hundred",
    fn() => same(
        logisticsInspection(array_merge($validInspection, ["fuelPercent" => 100]))[1],
        100,
    ),
);
test(
    "UT-VR6-07 fuel above hundred",
    fn() => rejects(
        fn() => logisticsInspection(array_merge($validInspection, ["fuelPercent" => 101])),
    ),
);
test(
    "UT-VR6-08 fractional fuel",
    fn() => rejects(
        fn() => logisticsInspection(array_merge($validInspection, ["fuelPercent" => 10.5])),
    ),
);
test(
    "UT-VR6-09 blank condition",
    fn() => rejects(
        fn() => logisticsInspection(array_merge($validInspection, ["conditionNote" => " "])),
    ),
);
test(
    "UT-VR6-10 missing accessories",
    fn() => rejects(
        fn() => logisticsInspection(array_merge($validInspection, ["accessoriesNote" => ""])),
    ),
);
test(
    "UT-VR6-11 missing damage note",
    fn() => rejects(
        fn() => logisticsInspection(array_merge($validInspection, ["damageNote" => ""])),
    ),
);
test(
    "UT-VR6-12 excessive note",
    fn() => rejects(
        fn() => logisticsInspection(
            array_merge($validInspection, ["conditionNote" => str_repeat("a", 2001)]),
        ),
    ),
);
test(
    "UT-VR6-13 valid schedule timezone",
    fn() => same(
        logisticsSchedule([
            "scheduledStart" => "2027-01-01T08:00",
            "scheduledEnd" => "2027-01-01T09:00",
        ])[0],
        "2027-01-01T08:00:00+07:00",
    ),
);
test(
    "UT-VR6-14 reversed schedule",
    fn() => rejects(
        fn() => logisticsSchedule([
            "scheduledStart" => "2027-01-01T09:00",
            "scheduledEnd" => "2027-01-01T08:00",
        ]),
    ),
);
test(
    "UT-VR6-15 equal schedule",
    fn() => rejects(
        fn() => logisticsSchedule([
            "scheduledStart" => "2027-01-01T08:00",
            "scheduledEnd" => "2027-01-01T08:00",
        ]),
    ),
);
test(
    "UT-VR6-16 invalid calendar date",
    fn() => rejects(
        fn() => logisticsSchedule([
            "scheduledStart" => "2027-02-30T08:00",
            "scheduledEnd" => "2027-03-01T08:00",
        ]),
    ),
);
test("UT-VR6-17 schedule missing", fn() => rejects(fn() => logisticsSchedule([])));
$progress = [
    "total_vehicles" => 2,
    "delivered_vehicles" => 0,
    "received_not_at_depot" => 0,
    "returned_vehicles" => 0,
];
test(
    "UT-VR6-18 no vehicles",
    fn() => same(
        logisticsProgressLabel(array_merge($progress, ["total_vehicles" => 0])),
        "Chưa có xe",
    ),
);
test("UT-VR6-19 not delivered", fn() => same(logisticsProgressLabel($progress), "Chưa giao"));
test(
    "UT-VR6-20 partial delivery",
    fn() => same(
        logisticsProgressLabel(array_merge($progress, ["delivered_vehicles" => 1])),
        "Đã giao một phần",
    ),
);
test(
    "UT-VR6-21 full delivery",
    fn() => same(
        logisticsProgressLabel(array_merge($progress, ["delivered_vehicles" => 2])),
        "Đã giao đủ",
    ),
);
test(
    "UT-VR6-22 received not at depot",
    fn() => same(
        logisticsProgressLabel(
            array_merge($progress, ["delivered_vehicles" => 2, "received_not_at_depot" => 1]),
        ),
        "Đang thu hồi từng phần",
    ),
);
test(
    "UT-VR6-23 all at depot",
    fn() => same(
        logisticsProgressLabel(
            array_merge($progress, ["delivered_vehicles" => 2, "returned_vehicles" => 2]),
        ),
        "Đã thu hồi đủ",
    ),
);
$feePolicy = array_merge(rentalFeePolicy(), ["version" => 1, "lateThresholdMinutes" => 120]); // Historical policy must remain verifiable.
foreach ([[500, 0], [509.9, 0], [510, 200000], [512, 240000]] as [$distance, $fee]) {
    test(
        "UT-FEE-KM-" . $distance,
        fn() => same(rentalSurcharges(1, 100, 100 + $distance, 0, 0, $feePolicy)["kmFee"], $fee),
    );
}
foreach (
    [[120, 0], [121, 200000], [130, 200000], [179, 200000], [180, 300000]]
    as [$minutes, $fee]
) {
    test(
        "UT-FEE-TIME-" . $minutes,
        fn() => same(rentalSurcharges(1, 0, 0, 0, $minutes * 60, $feePolicy)["timeFee"], $fee),
    );
}
test(
    "UT-FEE-total-512km-3h",
    fn() => same(rentalSurcharges(1, 100, 612, 0, 10800, $feePolicy)["total"], 540000),
);
test(
    "UT-FEE-two-day-quota",
    fn() => same(rentalSurcharges(2, 100, 1100, 0, 0, $feePolicy)["total"], 0),
);
test(
    "UT-FEE-no-negative-distance",
    fn() => rejects(fn() => rentalSurcharges(1, 100, 99, 0, 0, $feePolicy)),
);

test("UT-ACCOUNT-name-spaces", fn() => same(accountName("  Nguyễn   Văn Tú  "), "Nguyễn Văn Tú"));
test("UT-ACCOUNT-name-blank", fn() => rejects(fn() => accountName("   ")));
test("UT-ACCOUNT-name-unicode-blank", fn() => rejects(fn() => accountName("\u{00A0}")));
foreach (["0909 123 456", "+84 909 123 456", "84909123456", "0909123456"] as $phone) {
    test("UT-ACCOUNT-phone-" . $phone, fn() => same(accountPhone($phone), "0909123456"));
}
foreach (["0006938755", "1234567890", "090123", "09091234567890", "abc0909123456"] as $phone) {
    test("UT-ACCOUNT-invalid-phone-" . $phone, fn() => rejects(fn() => accountPhone($phone)));
}
test("UT-ACCOUNT-date-optional", fn() => same(accountDob("", "2026-12-22"), ""));
test("UT-ACCOUNT-date-today", fn() => same(accountDob("2026-12-22", "2026-12-22"), "2026-12-22"));
test("UT-ACCOUNT-date-future", fn() => rejects(fn() => accountDob("2030-01-01", "2026-12-22")));
test("UT-ACCOUNT-date-invalid", fn() => rejects(fn() => accountDob("2025-02-29", "2026-12-22")));
test("UT-ACCOUNT-date-leap", fn() => same(accountDob("2024-02-29", "2026-12-22"), "2024-02-29"));
$summaryBooking = [
    "status" => "ongoing",
    "totalAmount" => 1000000,
    "depositAmount" => 300000,
    "feeAssessment" => ["total" => 200000],
];
test(
    "UT-SUMMARY-pending-extra",
    fn() => same(
        bookingFinancialSummary($summaryBooking, ["deposit" => 300000])["remaining"],
        700000,
    ),
);
test(
    "UT-SUMMARY-pending-not-double-counted",
    fn() => same(
        bookingFinancialSummary($summaryBooking, ["deposit" => 300000])["pendingSurcharge"],
        200000,
    ),
);
$approved = $summaryBooking + ["customerReturnedAt" => "2026-12-22"];
test(
    "UT-SUMMARY-approved-extra",
    fn() => same(
        bookingFinancialSummary($approved, ["deposit" => 300000, "balance" => 700000])["remaining"],
        200000,
    ),
);
test(
    "UT-SUMMARY-settled",
    fn() => same(
        bookingFinancialSummary($approved, [
            "deposit" => 300000,
            "balance" => 700000,
            "surcharge" => 200000,
        ])["remaining"],
        0,
    ),
);
test(
    "UT-SUMMARY-cancelled-no-collect",
    fn() => same(
        bookingFinancialSummary(
            array_merge($approved, ["status" => "cancelled", "refundAmount" => 300000]),
            ["deposit" => 300000, "refund" => 100000],
        )["remaining"],
        0,
    ),
);
test(
    "UT-SUMMARY-refund-due",
    fn() => same(
        bookingFinancialSummary(
            array_merge($approved, ["status" => "cancelled", "refundAmount" => 300000]),
            ["deposit" => 300000, "refund" => 100000],
        )["refundRemaining"],
        200000,
    ),
);
test(
    "UT-SUMMARY-expired-no-collect",
    fn() => same(
        bookingFinancialSummary(array_merge($approved, ["status" => "expired"]), [])["remaining"],
        0,
    ),
);

foreach ([[24, 1, 0], [26, 1, 2], [48, 2, 0], [50, 2, 2], [12, 1, 0]] as [$hours, $days, $extra]) {
    test("UT-24H-" . $hours, function () use ($hours, $days, $extra, $at) {
        $p = $at("2027-01-01 08:00");
        $d = rentalDuration($p, $p->modify("+" . $hours . " hours"), 500000);
        same($d["days"], $days);
        same($d["rentalHours"], $extra);
        same($d["subtotal"], $days * 500000 + (int) round((500000 * $extra) / 24));
    });
}
test("UT-HOUR-motorbike-60h", function () use ($at) {
    $p = $at("2027-01-01 08:00");
    $d = rentalDuration($p, $p->modify("+60 hours"), 150000);
    same($d["hourFee"], 75000);
    same($d["subtotal"], 375000);
});
test("UT-HOUR-single-rounding", function () use ($at) {
    $p = $at("2027-01-01 08:00");
    $d = rentalDuration($p, $p->modify("+26 hours"), 680000);
    same($d["hourFee"], 56667);
    same($d["subtotal"], 736667);
});
foreach ([[30, 0], [31, 620000], [40, 800000], [0, 0]] as [$loss, $fee]) {
    test(
        "UT-FUEL-car-" . $loss,
        fn() => same(fuelSurcharge(80, 80 - $loss, ["fuelRate" => 20000])["fuelFee"], $fee),
    );
}
test(
    "UT-FUEL-motorbike",
    fn() => same(fuelSurcharge(80, 40, ["fuelRate" => 10000])["fuelFee"], 400000),
);
foreach (["21:59" => true, "22:00" => false, "04:59" => false, "05:00" => true] as $time => $open) {
    test("UT-SERVICE-" . $time, function () use ($time, $open, $at) {
        if ($open) {
            assertServiceHours("AT_ADDRESS", $at("2027-01-01 " . $time));
        } else {
            rejects(fn() => assertServiceHours("AT_ADDRESS", $at("2027-01-01 " . $time)));
        }
    });
}
test("UT-SERVICE-store-night", fn() => assertServiceHours("AT_STORE", $at("2027-01-01 23:00")));
test("UT-LATE-26h", function () {
    $f = rentalSurcharges(
        1,
        0,
        0,
        0,
        26 * 3600,
        array_merge(rentalFeePolicy(), ["pricePerDay" => 500000]),
    );
    same($f["chargedDays"], 1);
    same($f["chargedHours"], 2);
    same($f["timeFee"], 700000);
});
test(
    "UT-LATE-2h-no-old-grace",
    fn() => same(rentalSurcharges(1, 0, 0, 0, 2 * 3600, rentalFeePolicy())["timeFee"], 200000),
);
test("UT-EARLY-2h-boundary", function () {
    $at = logisticsEarliestStart("DELIVERY", 10000, 10000);
    same($at <= 2799, false);
    same($at <= 2800, true);
});
test(
    "UT-EARLY-respects-later-task",
    fn() => same(logisticsEarliestStart("DELIVERY", 13600, 10000), 6400),
);
test(
    "UT-EARLY-respects-later-booking",
    fn() => same(logisticsEarliestStart("DELIVERY", 10000, 13600), 6400),
);
test(
    "UT-EARLY-no-early-pickup",
    fn() => same(logisticsEarliestStart("PICKUP", 10000, 10000), 10000),
);

test(
    "UT-EARLY-store-return",
    fn() => same(logisticsEarliestStart("PICKUP", 10000, 1000, "AT_STORE"), 0),
);
test(
    "UT-EARLY-doorstep-return-keeps-schedule",
    fn() => same(logisticsEarliestStart("PICKUP", 10000, 1000, "AT_ADDRESS"), 10000),
);

echo "RESULT passed=$passed failed=$failed\n";
exit($failed ? 1 : 0);
