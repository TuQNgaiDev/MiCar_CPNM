<?php
if (PHP_SAPI !== "cli") {
    exit();
}
require __DIR__ . "/bootstrap.php";
require __DIR__ . "/app/logistics.php";
require __DIR__ . "/app/demo-flow.php";
try {
    expireBookings();
    $assigned = flowAutoAssign();
    if ($assigned > 0) {
        echo date(DATE_ATOM) . " assigned=" . $assigned . PHP_EOL;
    }
} catch (Throwable $e) {
    error_log((string) $e);
    exit(1);
}
