"""Pricing and expiry regressions on isolated local PostgreSQL only."""

import os, json, time, subprocess, datetime, urllib.request, urllib.error, http.cookiejar, base64, concurrent.futures
from pathlib import Path

BASE = os.getenv("MICAR_TEST_URL", "http://127.0.0.1:8098")
PORT = os.getenv("MICAR_TEST_PG_PORT", "55439")
HOST = os.getenv("MICAR_TEST_PG_HOST", "/tmp")
DB = os.getenv("MICAR_TEST_DATABASE", "micar")
assert BASE == "http://127.0.0.1:8098" and PORT != "5432"


def sql(s):
    return subprocess.check_output(
        ["psql", "-w", "-h", HOST, "-p", PORT, DB, "-At", "-v", "ON_ERROR_STOP=1", "-c", s],
        text=True,
    ).strip()


from HoTroThietLapThoiGian import prepare_historical_task as prepare_task


class Client:
    def __init__(self):
        self.http = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar())
        )
        self.csrf = self.call("bootstrap")["csrf"]

    def call(self, action, data=None, status=200):
        if (
            action == "deliveryFlow"
            and data
            and data.get("operation") == "start"
            and status in (200, None)
        ):
            prepare_task(data["taskId"])
        if (
            action == "deliveryFlow"
            and data
            and data.get("operation") == "submit"
            and status == 200
            and "condition" not in data
        ):
            data = {**data, "condition": "READY"}
        r = urllib.request.Request(
            BASE + "/api/index.php?action=" + action,
            data=None if data is None else json.dumps(data).encode(),
            headers={
                "Content-Type": "application/json",
                "X-CSRF-Token": self.csrf if hasattr(self, "csrf") else "",
            },
        )
        try:
            response = self.http.open(r)
        except urllib.error.HTTPError as e:
            response = e
        out = json.load(response)
        assert response.status == status, (action, response.status, out)
        return out

    def photo(self, tid):
        boundary = "PolishPhoto"
        png = base64.b64decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1sAAAAASUVORK5CYII="
        )
        body = (
            f'--{boundary}\r\nContent-Disposition: form-data; name="taskId"\r\n\r\n{tid}\r\n--{boundary}\r\nContent-Disposition: form-data; name="photo"; filename="tinh-trang-xe.png"\r\nContent-Type: image/png\r\n\r\n'.encode()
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


stamp = str(time.time_ns())


def user(name, role):
    c = Client()
    u = c.call(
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
            password="Polishpass123",
        ),
        201,
    )["user"]
    sql(f"UPDATE users SET role='{role}' WHERE id={u['id']}")
    return c, u["id"]


a, aid = user("admin", "admin")
o, oid = user("owner", "customer")
w, wid = user("worker", "staff")
sql("UPDATE bookings SET created_at=now() WHERE data->>'flowVersion'='2' AND status='confirmed'")
v = json.loads(Path(__file__).with_name("DuLieuKiemThu.json").read_text())
v["id"] = "polish-" + stamp
v["name"] = "Toyota Corolla Cross 1.8V"
sql(
    "INSERT INTO vehicles(id,data) VALUES('"
    + v["id"]
    + "','"
    + json.dumps(v).replace("'", "''")
    + "')"
)
p = dict(
    carId=v["id"],
    pickupDate="2066-01-01",
    returnDate="2066-01-02",
    pickupTime="08:00",
    returnTime="20:00",
    renterName="Nguyễn Minh An",
    renterPhone="0909123456",
    renterEmail="nguyenminhan@example.com",
    paymentMethod="VietQR",
    note="Vui lòng giao xe tại cổng số 2",
)
bid = o.call("createBooking", {**p, **o.call("quote", p)["quote"]}, 201)["booking"]["id"]
sql(f"UPDATE bookings SET expires_at=now()-interval '1 minute' WHERE id='{bid}'")
assert next(b for b in o.call("deliveryFlow")["items"] if b["id"] == bid)["status"] == "expired"
print(
    "PASS POLISH-01 delivery-flow polling expires holds without bootstrap or navigation.",
    flush=True,
)
code = "POLISH" + stamp[-8:]
promo = dict(
    code=code,
    title="Ưu đãi thuê xe cuối tuần",
    desc="Giảm giá cho đơn thuê đáp ứng điều kiện của chương trình.",
    validUntil="31/12/2066",
    discountPercent=10,
    discountFixed=0,
    maxDiscount=0,
    minDays=1,
    active=True,
)
w.call("adminPromotion", promo, 403)
a.call("adminPromotion", promo)
q = o.call("quote", {**p, "promoCode": code})["quote"]
assert q["discountAmount"] == round(q["subtotal"] * 0.1)
a.call("adminPromotion", {**promo, "active": False})
o.call("quote", {**p, "promoCode": code}, 422)
a.call("adminPromotion", promo)
print(
    "PASS POLISH-02 promotion description/discount, public catalog, disabled codes and admin authorization.",
    flush=True,
)
bid = o.call("createBooking", {**p, "promoCode": code, **q}, 201)["booking"]["id"]
o.call("reportPayment", {"id": bid})
get = lambda: next(b for b in a.call("deliveryFlow")["items"] if b["id"] == bid)
op = lambda c, name, **data: c.call("deliveryFlow", dict(operation=name, **data))
b = get()
assert (
    b["feePolicy"]["dailyKm"] == 500
    and b["feePolicy"]["cleaningFee"] == 200000
    and b["note"] == "Vui lòng giao xe tại cổng số 2"
)
dt = b["tasks"][0]["id"]
op(a, "assign", taskId=dt, employeeId=wid)
op(w, "start", taskId=dt)


def inspect(tid, km, damage="No damage"):
    w.call(
        "logistics",
        dict(
            operation="inspection",
            taskId=tid,
            odometerKm=km,
            fuelPercent=70,
            conditionNote="Xe vận hành bình thường",
            accessoriesNote="Đủ chìa khóa và giấy tờ xe",
            damageNote=damage,
        ),
    )
    w.photo(tid)


inspect(dt, 100)
op(w, "submit", taskId=dt)
op(o, "customerConfirm", taskId=dt)
op(a, "balance", bookingId=bid)
# Controlled fixture emulates a real overdue one-day trip. No production database is touched.
sql(
    f"UPDATE bookings SET pickup_at=now()-interval '27 hours',return_at=now()-interval '3 hours' WHERE id='{bid}'"
)
op(a, "planReturn", bookingId=bid)
pt = get()["tasks"][-1]["id"]
op(a, "assign", taskId=pt, employeeId=wid)
op(w, "start", taskId=pt)
inspect(pt, 612, "New scratches on left door")
w.call("deliveryFlow", dict(operation="submit", taskId=pt, condition="READY", damageFee=-1), 422)
op(w, "submit", taskId=pt, condition="READY", dirty=True, damageFee=150000)
b = get()
f = b["feeAssessment"]
assert (f["kmFee"], f["timeFee"], f["cleaningFee"], f["damageFee"], f["total"]) == (
    240000,
    300000,
    200000,
    150000,
    890000,
), f
op(a, "balance", bookingId=bid)
assert sql(f"SELECT count(*) FROM payments WHERE booking_id='{bid}' AND kind='surcharge'") == "0"
receipt = f["receivedAt"]
op(o, "review", taskId=pt, reason="Damage quote too high")
pt = get()["tasks"][-1]["id"]
inspect(pt, 612, "New scratches on left door, corrected quote")
op(w, "submit", taskId=pt, condition="READY", dirty=True, damageFee=100000)
b = get()
assert b["feeAssessment"]["receivedAt"] == receipt and b["feeAssessment"]["total"] == 840000
o.call("deliveryFlow", dict(operation="customerConfirm", taskId=pt), 409)
op(o, "customerConfirm", taskId=pt, expectedFeeTotal=840000)
assert get()["status"] == "ongoing"
collectors = [Client(), Client()]
for c in collectors:
    c.call("login", dict(identifier="admin" + stamp + "@example.com", password="Polishpass123"))
a.call("deliveryFlow", dict(operation="balance", bookingId=bid), 409)
with concurrent.futures.ThreadPoolExecutor() as pool:
    list(pool.map(lambda c: op(c, "balance", bookingId=bid, expectedAmount=840000), collectors))
op(a, "balance", bookingId=bid)
b = get()
assert b["status"] == "completed" and b["surchargePaid"]
assert sql(f"SELECT count(*) FROM payments WHERE booking_id='{bid}' AND kind='surcharge'") == "1"
assert (
    int(sql(f"SELECT sum(amount) FROM payments WHERE booking_id='{bid}'"))
    == b["totalAmount"] + 840000
)
assert sql(f"SELECT actor_id FROM payments WHERE booking_id='{bid}' AND kind='surcharge'") == aid
print(
    "PASS POLISH-03 full excess km/hours, dirty/damage fees, customer revision, fixed receipt time, paid rental preserved, single surcharge and settlement gating.",
    flush=True,
)
# Existing orders keep the old contract instead of receiving a new monetary obligation.
p2 = {**p, "pickupDate": "2067-01-01", "returnDate": "2067-01-02"}
old = o.call("createBooking", {**p2, **o.call("quote", p2)["quote"]}, 201)["booking"]["id"]
sql(f"UPDATE bookings SET data=data-'feePolicy' WHERE id='{old}'")
assert "feePolicy" not in next(b for b in o.call("bookings")["bookings"] if b["id"] == old)
bid = old
o.call("reportPayment", {"id": bid})
dt = get()["tasks"][0]["id"]
op(a, "assign", taskId=dt, employeeId=wid)
op(w, "start", taskId=dt)
inspect(dt, 100)
op(w, "submit", taskId=dt)
op(o, "customerConfirm", taskId=dt)
op(a, "planReturn", bookingId=bid)
pt = get()["tasks"][-1]["id"]
op(a, "assign", taskId=pt, employeeId=wid)
op(w, "start", taskId=pt)
inspect(pt, 612, "Legacy unchanged")
op(w, "submit", taskId=pt, condition="READY", dirty=True, damageFee=100000)
assert "feeAssessment" not in get()
op(o, "customerConfirm", taskId=pt)
op(a, "balance", bookingId=bid)
assert get()["status"] == "completed"
assert (
    sql(
        "SELECT data_type FROM information_schema.columns WHERE table_name='payments' AND column_name='amount'"
    )
    == "bigint"
)

print(
    "PASS POLISH-04 fee terms snapshot is server controlled; pre-policy orders retain agreed amounts.",
    flush=True,
)
