"""New rules only. No clock/policy bypass; isolated PostgreSQL, store workflow at night."""

import os, json, time, subprocess, datetime, urllib.request, urllib.error, http.cookiejar, base64
from pathlib import Path

BASE = "http://127.0.0.1:8098"
HOST = os.getenv("MICAR_TEST_PG_HOST", "/tmp")
PORT = os.getenv("MICAR_TEST_PG_PORT", "55439")
DB = "micar"
assert PORT != "5432" and HOST in ("/tmp", "127.0.0.1", "localhost")


def sql(s):
    return subprocess.check_output(
        ["psql", "-w", "-h", HOST, "-p", PORT, DB, "-At", "-v", "ON_ERROR_STOP=1", "-c", s],
        text=True,
    ).strip()


class Client:
    def __init__(self):
        self.http = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar())
        )
        self.csrf = self.call("bootstrap")["csrf"]

    def call(self, action, data=None, status=200):
        req = urllib.request.Request(
            BASE + "/api/index.php?action=" + action,
            data=None if data is None else json.dumps(data).encode(),
            headers={"Content-Type": "application/json", "X-CSRF-Token": getattr(self, "csrf", "")},
        )
        try:
            r = self.http.open(req)
        except urllib.error.HTTPError as e:
            r = e
        out = json.load(r)
        assert r.status == status, (action, r.status, out)
        return out

    def photo(self, tid):
        boundary = "NewPolicy"
        png = base64.b64decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1sAAAAASUVORK5CYII="
        )
        body = (
            f'--{boundary}\r\nContent-Disposition: form-data; name="taskId"\r\n\r\n{tid}\r\n--{boundary}\r\nContent-Disposition: form-data; name="photo"; filename="car.png"\r\nContent-Type: image/png\r\n\r\n'.encode()
            + png
            + f"\r\n--{boundary}--\r\n".encode()
        )
        json.load(
            self.http.open(
                urllib.request.Request(
                    BASE + "/api/index.php?action=logisticsPhoto",
                    data=body,
                    headers={
                        "X-CSRF-Token": self.csrf,
                        "Content-Type": "multipart/form-data; boundary=" + boundary,
                    },
                )
            )
        )


sql("UPDATE bookings SET created_at=now() WHERE status='confirmed'")
stamp = str(time.time_ns())


def user(name, role):
    c = Client()
    uid = c.call(
        "register",
        dict(
            fullName={
                "admin": "Trần Quốc Huy",
                "staff": "Lê Hoàng Nam",
                "worker": "Lê Hoàng Nam",
                "owner": "Nguyễn Minh An",
                "customer": "Nguyễn Minh An",
                "outsider": "Phạm Quang Minh",
            }.get(name, "Nguyễn Minh An"),
            email=name + stamp + "@example.com",
            phone="09" + str(time.time_ns() // 1000000)[-8:],
            password="PolicyTest123",
        ),
        201,
    )["user"]["id"]
    sql(f"UPDATE users SET role='{role}' WHERE id={uid}")
    return c, uid


a, aid = user("admin", "admin")
o, oid = user("owner", "customer")
w, wid = user("worker", "staff")
fixture = json.loads(Path(__file__).with_name("DuLieuKiemThu.json").read_text())
for kind, rate in [("car", 20000), ("motorbike", 10000)]:
    v = {
        **fixture,
        "id": "policy-" + kind + "-" + stamp,
        "vehicleType": kind,
        "pricePerDay": 500000,
        "delivery": True,
    }
    sql(
        "INSERT INTO vehicles(id,data) VALUES('"
        + v["id"]
        + "','"
        + json.dumps(v).replace("'", "''")
        + "')"
    )
    p = dict(
        carId=v["id"],
        pickupDate="2088-01-01",
        returnDate="2088-01-02",
        pickupTime="08:00",
        returnTime="10:00",
        renterName="Nguyễn Minh An",
        renterPhone="0909123456",
        renterEmail="nguyenminhan@example.com",
        paymentMethod="VietQR",
        deliveryMode="pickup",
    )
    for price, extra, expected in [(150000, 12, 375000), (680000, 2, 736667)]:
        sql(
            "UPDATE vehicles SET data=jsonb_set(data,'{pricePerDay}','"
            + str(price)
            + "'::jsonb) WHERE id='"
            + v["id"]
            + "'"
        )
        check = {
            **p,
            "returnDate": "2088-01-03" if extra == 12 else "2088-01-02",
            "returnTime": "20:00" if extra == 12 else "10:00",
        }
        priced = o.call("quote", check)["quote"]
        assert priced["subtotal"] == expected, (kind, priced)
    sql(
        "UPDATE vehicles SET data=jsonb_set(data,'{pricePerDay}','500000'::jsonb) WHERE id='"
        + v["id"]
        + "'"
    )
    q = o.call("quote", p)["quote"]
    assert (q["days"], q["rentalHours"], q["hourFee"], q["subtotal"], q["depositAmount"]) == (
        1,
        2,
        41667,
        541667,
        162500,
    ), q
    for at in ["22:00", "04:59"]:
        o.call("quote", {**p, "deliveryMode": "delivery", "pickupTime": at}, 422)
    for at in ["05:00", "21:59"]:
        assert o.call("quote", {**p, "deliveryMode": "delivery", "pickupTime": at})["quote"]
    o.call("quote", {**p, "deliveryMode": "delivery", "returnTime": "22:00"}, 422)
    bid = o.call("createBooking", {**p, **q}, 201)["booking"]["id"]
    o.call("reportPayment", {"id": bid})
    get = lambda: next(b for b in a.call("deliveryFlow")["items"] if b["id"] == bid)
    op = lambda c, name, **data: c.call("deliveryFlow", dict(operation=name, **data))
    b = get()
    assert (
        b["feePolicy"]["version"] == 2
        and b["feePolicy"]["fuelRate"] == rate
        and b["feePolicy"]["pricePerDay"] == 500000
    )
    tid = b["tasks"][0]["id"]
    op(a, "assign", taskId=tid, employeeId=wid)
    # Named test task is AT_STORE; move only its schedule to now, keep policy v2 intact.
    from HoTroThietLapThoiGian import prepare_task

    prepare_task(tid)
    op(w, "start", taskId=tid)

    def inspect(task, fuel):
        w.call(
            "logistics",
            dict(
                operation="inspection",
                taskId=task,
                odometerKm=100,
                fuelPercent=fuel,
                conditionNote="Xe vận hành bình thường",
                accessoriesNote="Đủ chìa khóa và giấy tờ xe",
                damageNote="Không có",
            ),
        )
        w.photo(task)

    inspect(tid, 80)
    op(w, "submit", taskId=tid)
    op(o, "customerConfirm", taskId=tid)
    assert (
        next(car for car in o.call("bootstrap")["catalog"]["vehicles"] if car["id"] == v["id"])[
            "isRented"
        ]
        is True
    )
    now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7)))
    for mode in ["AT_ADDRESS"]:
        start = (now + datetime.timedelta(days=1)).replace(hour=23, minute=0)
        o.call(
            "logistics",
            dict(
                operation="requestReturn",
                bookingId=bid,
                mode=mode,
                address="85 Trần Thái Tông, Cầu Giấy, Hà Nội",
                scheduledStart=start.strftime("%Y-%m-%dT%H:%M"),
                scheduledEnd=(start + datetime.timedelta(hours=1)).strftime("%Y-%m-%dT%H:%M"),
            ),
            422,
        )
    sql(
        f"UPDATE bookings SET pickup_at=now()-interval '52 hours',return_at=now()-interval '26 hours' WHERE id='{bid}'"
    )
    op(a, "planReturn", bookingId=bid)
    pt = get()["tasks"][-1]["id"]
    op(a, "assign", taskId=pt, employeeId=wid)
    # At a real forbidden current hour, even a daytime AT_ADDRESS schedule must not start.
    hour = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))).hour
    if hour < 5 or hour >= 22:
        daytime = (now - datetime.timedelta(days=1)).replace(hour=10, minute=0)
        sql(
            f"UPDATE logistics_tasks SET mode='AT_ADDRESS',scheduled_start='{daytime.isoformat()}',scheduled_end='{(daytime+datetime.timedelta(hours=1)).isoformat()}' WHERE id={pt}"
        )
        w.call("deliveryFlow", dict(operation="start", taskId=pt), 422)
        sql(f"UPDATE logistics_tasks SET mode='AT_STORE' WHERE id={pt}")
    op(w, "start", taskId=pt)
    inspect(pt, 40)
    op(w, "submit", taskId=pt, condition="READY")
    b = get()
    f = b["feeAssessment"]
    assert (
        f["chargedDays"],
        f["chargedHours"],
        f["timeFee"],
        f["fuelLoss"],
        f["fuelFee"],
        f["total"],
    ) == (1, 2, 700000, 40, 40 * rate, 700000 + 40 * rate), f
    op(o, "customerConfirm", taskId=pt, expectedFeeTotal=f["total"])
    op(
        a,
        "balance",
        bookingId=bid,
        expectedAmount=q["totalAmount"] - q["depositAmount"] + f["total"],
    )
    assert get()["status"] == "completed"
    assert (
        next(car for car in o.call("bootstrap")["catalog"]["vehicles"] if car["id"] == v["id"])[
            "isRented"
        ]
        is False
    )
    print(
        "PASS POLICY-V2 "
        + kind
        + ": 26h quote, night booking/return guard, versioned price/fuel, 26h late + full 40-point fuel loss, customer approval and settlement.",
        flush=True,
    )
