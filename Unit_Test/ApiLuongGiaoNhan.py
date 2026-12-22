"""Simplified demo flow. Only localhost isolated PostgreSQL/test server allowed."""

import os, json, subprocess, urllib.request, urllib.error, http.cookiejar, time, datetime, base64, concurrent.futures
from pathlib import Path

BASE = os.environ.get("MICAR_TEST_URL", "http://127.0.0.1:8098") + "/api/index.php?action="
HOST = os.environ.get("MICAR_TEST_PG_HOST", "/tmp")
PORT = os.environ.get("MICAR_TEST_PG_PORT", "55439")
DB = os.environ.get("MICAR_TEST_DATABASE", "micar")
assert BASE.startswith("http://127.0.0.1:8098/") and PORT != "5432"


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
        req = urllib.request.Request(
            BASE + action,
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

    def photo(self, tid, status=200):
        png = base64.b64decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1sAAAAASUVORK5CYII="
        )
        boundary = "DemoFlowTest"
        body = (
            f'--{boundary}\r\nContent-Disposition: form-data; name="taskId"\r\n\r\n{tid}\r\n--{boundary}\r\nContent-Disposition: form-data; name="photo"; filename="tinh-trang-xe.png"\r\nContent-Type: image/png\r\n\r\n'.encode()
            + png
            + f"\r\n--{boundary}--\r\n".encode()
        )
        req = urllib.request.Request(
            BASE + "logisticsPhoto",
            data=body,
            headers={
                "Content-Type": "multipart/form-data; boundary=" + boundary,
                "X-CSRF-Token": self.csrf,
            },
        )
        try:
            r = self.http.open(req)
        except urllib.error.HTTPError as e:
            r = e
        out = json.load(r)
        assert r.status == status, (r.status, out)
        return out


# Reset only stale demo-fixture deadlines so prior local runs do not consume new test staff.
sql("UPDATE bookings SET created_at=now() WHERE data->>'flowVersion'='2' AND status='confirmed'")
STAMP = str(time.time_ns())


def account(name, role="customer"):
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
            email=name + STAMP + "@example.com",
            phone="09" + str(time.time_ns() // 1000000)[-8:],
            password="Flowtestpass123",
        ),
        201,
    )["user"]
    sql(f"UPDATE users SET role='{role}' WHERE id={u['id']}")
    return c, u["id"]


admin, aid = account("admin", "admin")
owner, oid = account("owner")
worker, wid = account("worker", "staff")
other, xid = account("other")
fixture = json.loads(Path(__file__).with_name("DuLieuKiemThu.json").read_text())
cars = []
for n in range(3):
    car = {**fixture, "id": f"flow-{STAMP}-{n}", "name": f"Toyota Vios {n}"}
    encoded = json.dumps(car).replace("'", "''")
    sql(f"INSERT INTO vehicles(id,data) VALUES('{car['id']}','{encoded}')")
    cars.append(car["id"])
payload = dict(
    pickupDate="2049-03-01",
    returnDate="2049-03-03",
    pickupTime="08:00",
    returnTime="20:00",
    renterName="Nguyễn Minh An",
    renterPhone="0909123456",
    renterEmail="nguyenminhan@example.com",
    paymentMethod="VietQR",
    carId=cars[0],
)


def create(car, day="2049-03-01", end="2049-03-03"):
    p = {**payload, "carId": car, "pickupDate": day, "returnDate": end}
    p.update(owner.call("quote", p)["quote"])
    return owner.call("createBooking", p, 201)["booking"]


b = create(cars[0])
bid = b["id"]
other.call("reportPayment", {"id": bid}, 404)
owner.call("reportPayment", {"id": bid})
owner.call("reportPayment", {"id": bid})
get = lambda: next(i for i in admin.call("deliveryFlow")["items"] if i["id"] == bid)
b = get()
assert b["status"] == "confirmed" and b["paymentStatus"] == "paid" and b["demoPayment"]
assert len(b["tasks"]) == 1
assert sql(f"SELECT count(*) FROM payments WHERE booking_id='{bid}' AND kind='deposit'") == "1"
t = b["tasks"][0]
tid = t["id"]
assert t["address"] == fixture["address"] and t["scheduled_start"].startswith("2049-03-01")
print(
    "PASS FLOW-01 demo confirmation idempotent, deposit recorded once, fixed schedule/address created automatically.",
    flush=True,
)
other.call("deliveryFlow", {"operation": "assign", "taskId": tid, "employeeId": wid}, 403)
admin.call("deliveryFlow", {"operation": "assign", "taskId": tid, "employeeId": wid})
worker.call("deliveryFlow", {"operation": "start", "taskId": tid})
worker.call("deliveryFlow", {"operation": "submit", "taskId": tid}, 409)
inspection = dict(
    operation="inspection",
    taskId=tid,
    odometerKm=1000,
    fuelPercent=80,
    conditionNote="Bình thường",
    accessoriesNote="Đủ",
    damageNote="Không có",
)
worker.call("logistics", inspection)
worker.photo(tid)
worker.call("deliveryFlow", {"operation": "submit", "taskId": tid})
worker.call("logistics", {**inspection, "fuelPercent": 70}, 409)
worker.photo(tid, 409)
other.call("deliveryFlow", {"operation": "customerConfirm", "taskId": tid}, 403)
owner.call(
    "deliveryFlow", {"operation": "review", "taskId": tid, "reason": "Kiểm tra lại xước cửa"}
)
b = get()
old = b["tasks"][0]
new = b["tasks"][-1]
assert (
    old["status"] == "FAILED"
    and old["inspection"]["fuel_percent"] == 80
    and len(old["photos"]) == 1
)
assert new["status"] == "IN_PROGRESS" and not new["confirmations"]
tid = new["id"]
worker.call("logistics", {**inspection, "taskId": tid, "damageNote": "Xước cửa"})
worker.photo(tid)
worker.call("deliveryFlow", {"operation": "submit", "taskId": tid})
owner.call("deliveryFlow", {"operation": "customerConfirm", "taskId": tid})
owner.call("deliveryFlow", {"operation": "customerConfirm", "taskId": tid})
assert get()["status"] == "ongoing" and get()["receivedAt"]
worker.call("logistics", {"operation": "transition", "taskId": tid, "status": "COMPLETED"}, 409)
print(
    "PASS FLOW-02 one staff submit, customer revision preserves prior snapshot, customer confirm automatically completes delivery.",
    flush=True,
)
# Remaining money can be collected at return, not needed to receive the vehicle.
owner.call(
    "logistics",
    dict(
        operation="requestReturn",
        bookingId=bid,
        mode="AT_STORE",
        address=fixture["address"],
        scheduledStart="2049-03-02T10:00",
        scheduledEnd="2049-03-02T11:00",
    ),
)
admin.call("deliveryFlow", {"operation": "planReturn", "bookingId": bid})
b = get()
pt = b["tasks"][-1]["id"]
admin.call("deliveryFlow", {"operation": "assign", "taskId": pt, "employeeId": wid})
worker.call("deliveryFlow", {"operation": "start", "taskId": pt})
worker.call("logistics", {**inspection, "taskId": pt, "odometerKm": 1100})
worker.photo(pt)
worker.call("deliveryFlow", {"operation": "submit", "taskId": pt, "condition": "READY"})
owner.call("deliveryFlow", {"operation": "customerConfirm", "taskId": pt})
b = get()
assert b["status"] == "ongoing" and b["returnedAt"] and b["tasks"][-1]["status"] == "COMPLETED"
worker.call("deliveryFlow", {"operation": "balance", "bookingId": bid})
worker.call("deliveryFlow", {"operation": "balance", "bookingId": bid})
assert get()["status"] == "completed"
assert sql(f"SELECT count(*) FROM payments WHERE booking_id='{bid}' AND kind='balance'") == "1"
print(
    "PASS FLOW-03 customer return and store receipt without extra completion button; settlement automatic when balance collected once.",
    flush=True,
)
# Worker must be free; first 59 minutes leave unassigned, minute 60 runs background assignment.
b2 = create(cars[1])
id2 = b2["id"]
owner.call("reportPayment", {"id": id2})
sql(f"UPDATE bookings SET created_at=now()-interval '59 minutes' WHERE id='{id2}'")
admin.call("deliveryFlow")
assert sql(f"SELECT status FROM logistics_tasks WHERE booking_id='{id2}'") == "PLANNED"
sql(f"UPDATE bookings SET created_at=now()-interval '61 minutes' WHERE id='{id2}'")
# isolate available staff to our worker for deterministic assignment; production never executes this fixture.
saved_active = sql(
    "SELECT string_agg(id::text,',') FROM users WHERE role='staff' AND logistics_active"
)
import atexit

atexit.register(
    lambda: (
        sql("UPDATE users SET logistics_active=true WHERE id IN (" + saved_active + ")")
        if saved_active
        else None
    )
)
sql(f"UPDATE users SET logistics_active=false WHERE id<>{wid} AND role='staff'")
env = {
    **os.environ,
    "MICAR_DSN": f"pgsql:host={HOST};port={PORT};dbname={DB}",
    "MICAR_DB_USER": os.environ.get("PGUSER", os.environ.get("USER", "postgres")),
    "MICAR_DB_PASSWORD": os.environ.get("PGPASSWORD", ""),
}
subprocess.run(
    ["php", str(Path(__file__).resolve().parents[1] / "backend" / "dispatch.php")],
    env=env,
    check=True,
    stdout=subprocess.DEVNULL,
)
assert sql(f"SELECT status FROM logistics_tasks WHERE booking_id='{id2}'") == "ASSIGNED"
b3 = create(cars[2])
id3 = b3["id"]
owner.call("reportPayment", {"id": id3})
sql(f"UPDATE bookings SET created_at=now()-interval '61 minutes' WHERE id='{id3}'")
admin.call("deliveryFlow")
assert sql(f"SELECT status FROM logistics_tasks WHERE booking_id='{id3}'") == "PLANNED"
# invalid candidate can't be forced even manually
admin.call(
    "deliveryFlow",
    {
        "operation": "assign",
        "taskId": sql(f"SELECT id FROM logistics_tasks WHERE booking_id='{id3}'"),
        "employeeId": wid,
    },
    409,
)
print(
    "PASS FLOW-04 automatic dispatch after 60 minutes, no assignment at 59, no duplicate or overlapping forced assignment.",
    flush=True,
)
# expires before payment, can't revive with demo click
expired = create(cars[0], "2050-01-01", "2050-01-03")
sql(f"UPDATE bookings SET expires_at=now()-interval '1 second' WHERE id='{expired['id']}'")
owner.call("reportPayment", {"id": expired["id"]}, 409)
print("PASS FLOW-05 expired holds cannot be resurrected by payment button.", flush=True)
# Address pickup separates customer receipt from depot receipt, with money collected at delivery.
x = create(cars[0], "2052-01-01", "2052-01-03")
xidb = x["id"]
owner.call("reportPayment", {"id": xidb})
xs = next(i for i in admin.call("deliveryFlow")["items"] if i["id"] == xidb)
xt = xs["tasks"][0]["id"]
admin.call("staffUpdate", {"id": xidb, "operation": "confirm"}, 409)
admin.call("logistics", {"operation": "ready", "bookingId": xidb, "ready": True}, 409)
admin.call("deliveryFlow", {"operation": "assign", "taskId": xt, "employeeId": wid})
worker.call("deliveryFlow", {"operation": "start", "taskId": xt})
worker.call("logistics", {**inspection, "taskId": xt})
worker.photo(xt)
worker.call("deliveryFlow", {"operation": "submit", "taskId": xt})
worker.call("deliveryFlow", {"operation": "submit", "taskId": xt})  # no duplicate report events
assert (
    sql(
        f"SELECT count(*) FROM booking_events WHERE booking_id='{xidb}' AND action='report_submitted'"
    )
    == "1"
)
owner.call("deliveryFlow", {"operation": "customerConfirm", "taskId": xt})
other.call("deliveryFlow", {"operation": "balance", "bookingId": xidb}, 403)
worker.call("deliveryFlow", {"operation": "balance", "bookingId": xidb})
owner.call(
    "logistics",
    dict(
        operation="requestReturn",
        bookingId=xidb,
        mode="AT_ADDRESS",
        address="Địa chỉ thu hồi theo đề nghị",
        scheduledStart="2052-01-02T10:00",
        scheduledEnd="2052-01-02T11:00",
    ),
)
admin.call("deliveryFlow", {"operation": "planReturn", "bookingId": xidb})
xs = next(i for i in admin.call("deliveryFlow")["items"] if i["id"] == xidb)
pt = xs["tasks"][-1]["id"]
assert xs["tasks"][-1]["address"] == "Địa chỉ thu hồi theo đề nghị"
admin.call("deliveryFlow", {"operation": "assign", "taskId": pt, "employeeId": wid})
worker.call("deliveryFlow", {"operation": "start", "taskId": pt})
worker.call("logistics", {**inspection, "taskId": pt, "odometerKm": 1100})
worker.photo(pt)
worker.call("deliveryFlow", {"operation": "submit", "taskId": pt})
owner.call("deliveryFlow", {"operation": "customerConfirm", "taskId": pt})
xs = next(i for i in admin.call("deliveryFlow")["items"] if i["id"] == xidb)
assert xs["status"] == "ongoing" and xs["customerReturnedAt"] and not xs.get("returnedAt")
other.call("deliveryFlow", {"operation": "depot", "taskId": pt, "condition": "READY"}, 403)
worker.call("deliveryFlow", {"operation": "depot", "taskId": pt, "condition": "NEEDS_INSPECTION"})
xs = next(i for i in admin.call("deliveryFlow")["items"] if i["id"] == xidb)
assert xs["status"] == "completed" and xs["returnedAt"]
owner.call(
    "quote",
    {**payload, "carId": cars[0], "pickupDate": "2053-01-01", "returnDate": "2053-01-03"},
    409,
)
admin.call("logistics", {"operation": "vehicleReady", "carId": cars[0]})
print(
    "PASS FLOW-06 collect at delivery or return, read-only report locks, address pickup/depot separation, auto-close and maintenance guards.",
    flush=True,
)
# Two independent customer sessions confirming the same pending QR cannot duplicate the deposit/task.
z = create(cars[0], "2054-01-01", "2054-01-03")
zid = z["id"]


def pay(_):
    c = Client()
    c.call("login", {"identifier": "owner" + STAMP + "@example.com", "password": "Flowtestpass123"})
    return c.call("reportPayment", {"id": zid})


with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    list(pool.map(pay, range(2)))
assert sql(f"SELECT count(*) FROM payments WHERE booking_id='{zid}' AND kind='deposit'") == "1"
assert sql(f"SELECT count(*) FROM logistics_tasks WHERE booking_id='{zid}'") == "1"
print(
    "PASS FLOW-07 simultaneous payment clicks create exactly one confirmation, deposit and scheduled task.",
    flush=True,
)
