"""Run against an isolated test database and a multi-worker PHP server."""

import concurrent.futures
import http.cookiejar
import json
import os
import threading
import time
import urllib.error
import urllib.request

BASE = os.environ.get("MICAR_TEST_URL", "http://127.0.0.1:8098") + "/api/index.php?action="
COUNT = 6
barrier = threading.Barrier(COUNT)
stamp = str(time.time_ns())


def request(client, action, payload=None, csrf=""):
    req = urllib.request.Request(
        BASE + action,
        data=None if payload is None else json.dumps(payload).encode(),
        headers={"Content-Type": "application/json", "X-CSRF-Token": csrf},
    )
    try:
        response = client.open(req)
    except urllib.error.HTTPError as error:
        response = error
    return response.status, json.load(response)


def attempt(index):
    client = urllib.request.build_opener(
        urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar())
    )
    _, bootstrap = request(client, "bootstrap")
    csrf = bootstrap["csrf"]
    status, _ = request(
        client,
        "register",
        {
            "fullName": "Phạm Quang Minh",
            "email": stamp + str(index) + "@example.com",
            "phone": "05" + stamp[-7:] + str(index),
            "password": "Concurrentpass123",
        },
        csrf,
    )
    assert status == 201
    _, quoted = request(
        client,
        "quote",
        {"carId": "vios-2023", "pickupDate": "2028-01-01", "returnDate": "2028-01-03"},
        csrf,
    )
    barrier.wait(timeout=15)
    status, result = request(
        client,
        "createBooking",
        {
            **quoted["quote"],
            "carId": "vios-2023",
            "pickupDate": "2028-01-01",
            "returnDate": "2028-01-03",
            "renterName": "Phạm Quang Minh",
            "renterPhone": "0909123456",
            "renterEmail": "nguyenminhan@example.com",
            "paymentMethod": "VietQR",
        },
        csrf,
    )
    return client, csrf, status, result


with concurrent.futures.ThreadPoolExecutor(max_workers=COUNT) as pool:
    results = list(pool.map(attempt, range(COUNT)))
try:
    statuses = [item[2] for item in results]
    assert statuses.count(201) == 1 and statuses.count(409) == COUNT - 1, statuses
    print("PASS six simultaneous sessions: one reservation, five conflicts.")
finally:
    for client, csrf, status, result in results:
        if status == 201:
            request(
                client,
                "cancelBooking",
                {"id": result["booking"]["id"], "reason": "Khách thay đổi lịch trình"},
                csrf,
            )
