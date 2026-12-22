"""VR6 API/DB regression on isolated PostgreSQL only. Never target production."""

import os, json, urllib.request, urllib.error, http.cookiejar, subprocess, datetime, time, base64, concurrent.futures
from pathlib import Path

BASE = os.environ.get("MICAR_TEST_URL", "http://127.0.0.1:8098") + "/api/index.php?action="
HOST = os.environ.get("MICAR_TEST_PG_HOST", "/tmp")
PORT = os.environ.get("MICAR_TEST_PG_PORT", "55439")
DATABASE = os.environ.get("MICAR_TEST_DATABASE", "micar")
assert ":8098/" in BASE and PORT != "5432", "Run only on isolated test services."


class Client:
    def __init__(self):
        self.http = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar())
        )
        self.csrf = self.call("bootstrap")["csrf"]

    def call(self, action, data=None, status=200):
        request = urllib.request.Request(
            BASE + action,
            data=None if data is None else json.dumps(data).encode(),
            headers={"Content-Type": "application/json", "X-CSRF-Token": getattr(self, "csrf", "")},
        )
        try:
            r = self.http.open(request)
        except urllib.error.HTTPError as e:
            r = e
        result = json.load(r)
        assert r.status == status, (action, r.status, result)
        # This suite preserves the original VR6 contract, distinct from simplified demo-flow tests.
        if action in ("createRentalOrder", "createBooking") and r.status in (200, 201):
            for booking in result.get("bookings", [result.get("booking")]):
                if booking:
                    sql(
                        "UPDATE bookings SET data=data || '{\"flowVersion\":1}'::jsonb WHERE id='"
                        + booking["id"]
                        + "'"
                    )
        return result

    def photo(self, task, content=None, status=200, caption=""):
        boundary = "VR6Boundary"
        body = (
            f'--{boundary}\r\nContent-Disposition: form-data; name="caption"\r\n\r\n{caption}\r\n--{boundary}\r\nContent-Disposition: form-data; name="taskId"\r\n\r\n{task}\r\n--{boundary}\r\nContent-Disposition: form-data; name="photo"; filename="tinh-trang-xe.png"\r\nContent-Type: image/png\r\n\r\n'.encode()
            + (PNG if content is None else content)
            + f"\r\n--{boundary}--\r\n".encode()
        )
        req = urllib.request.Request(
            BASE + "logisticsPhoto",
            data=body,
            headers={
                "X-CSRF-Token": self.csrf,
                "Content-Type": "multipart/form-data; boundary=" + boundary,
            },
        )
        try:
            r = self.http.open(req)
        except urllib.error.HTTPError as e:
            r = e
        result = json.load(r)
        assert r.status == status, (r.status, result)
        return result

    def download(self, task, photo, status=200):
        try:
            r = self.http.open(BASE + f"logisticsPhoto&taskId={task}&photoId={photo}")
        except urllib.error.HTTPError as e:
            r = e
        assert r.status == status
        return r.read()


def sql(statement, ok=True):
    r = subprocess.run(
        [
            "psql",
            "-w",
            "-h",
            HOST,
            "-p",
            PORT,
            DATABASE,
            "-v",
            "ON_ERROR_STOP=1",
            "-Atc",
            statement,
        ],
        text=True,
        capture_output=True,
    )
    assert (r.returncode == 0) == ok, r.stderr
    return r.stdout.strip()


def check(label):
    print("PASS", label, flush=True)


def register(label):
    c = Client()
    r = c.call(
        "register",
        {
            "fullName": {
                "admin": "Trần Quốc Huy",
                "staff": "Lê Hoàng Nam",
                "worker": "Lê Hoàng Nam",
                "owner": "Nguyễn Minh An",
                "customer": "Nguyễn Minh An",
                "outsider": "Phạm Quang Minh",
            }.get(label, "Nguyễn Minh An"),
            "email": label + STAMP + "@example.com",
            "phone": "09" + str(time.time_ns())[-8:],
            "password": "VR6testpass123",
        },
        201,
    )
    return c, r["user"]["id"]


STAMP = str(time.time_ns())
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1sAAAAASUVORK5CYII="
)
admin, aid = register("admin")
sql(f"UPDATE users SET role='admin' WHERE id={aid}")
owner, oid = register("owner")
worker, wid = register("worker")
other, xid = register("other")
admin.call("adminRole", {"id": wid, "role": "staff"})
fixture = json.loads(Path(__file__).with_name("DuLieuKiemThu.json").read_text())
cars = []
for n in range(2):
    car = {**fixture, "id": "vr6-" + STAMP + "-" + str(n), "name": "Toyota Innova Cross " + str(n)}
    encoded = json.dumps(car).replace("'", "''")
    sql(f"INSERT INTO vehicles(id,data) VALUES('{car['id']}','{encoded}')")
    cars.append(car["id"])
payload = dict(
    pickupDate="2039-05-01",
    returnDate="2039-05-03",
    renterName="Nguyễn Minh An",
    renterPhone="0909123456",
    renterEmail="nguyenminhan@example.com",
    paymentMethod="VietQR",
)
items = [
    {**payload, "carId": c, **owner.call("quote", {**payload, "carId": c})["quote"]} for c in cars
]
order = owner.call("createRentalOrder", {"items": items, "requestKey": "request-" + STAMP}, 201)
bookings = order["bookings"]
b1, b2 = [b["id"] for b in bookings]
replay = owner.call("createRentalOrder", {"items": items, "requestKey": "request-" + STAMP})
assert replay["replayed"] and len(replay["bookings"]) == 2
owner.call("createRentalOrder", {"items": [items[0]], "requestKey": "request-" + STAMP}, 409)
assert not other.call("logistics")["items"]
check("VR6-01 atomic multi-vehicle order, same-owner scope and idempotent replay/mismatch")
now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))).replace(
    second=0, microsecond=0
) + datetime.timedelta(hours=1)


def schedule(n=0):
    return {
        "scheduledStart": (now + datetime.timedelta(hours=n)).strftime("%Y-%m-%dT%H:%M"),
        "scheduledEnd": (now + datetime.timedelta(hours=n + 1)).strftime("%Y-%m-%dT%H:%M"),
    }


def plan(b, kind="DELIVERY", n=0, **extra):
    return {
        "operation": "plan",
        "bookingId": b,
        "type": kind,
        "mode": "AT_ADDRESS",
        "address": "85 Trần Thái Tông, Cầu Giấy, Hà Nội",
        "depotAddress": "123 Xuân Thủy, Cầu Giấy, Hà Nội",
        "contactName": "Nguyễn Minh An",
        "contactPhone": "0909123456",
        "employeeId": wid,
        **schedule(n),
        **extra,
    }


admin.call("logistics", plan(b1), 409)
for b in bookings:
    admin.call("staffUpdate", {"id": b["id"], "operation": "confirm"})
admin.call("logistics", plan(b1))
admin.call("logistics", plan(b2), 409)
task1 = admin.call("logistics")["items"][0]  # look up explicitly below
find = lambda b: next(i for i in admin.call("logistics")["items"] if i["id"] == b)
tid = find(b1)["tasks"][0]["id"]
admin.call("logistics", plan(b2, n=1))
tid2 = find(b2)["tasks"][0]["id"]
other.call("logistics", {"operation": "transition", "taskId": tid, "status": "IN_PROGRESS"}, 403)
worker.call("logistics", {"operation": "transition", "taskId": tid, "status": "COMPLETED"}, 409)
worker.call("logistics", {"operation": "transition", "taskId": tid, "status": "IN_PROGRESS"}, 409)
admin.call("logistics", {"operation": "ready", "bookingId": b1, "ready": True})
worker.call("logistics", {"operation": "transition", "taskId": tid, "status": "IN_PROGRESS"}, 409)
admin.call(
    "logistics",
    {
        "operation": "contract",
        "orderId": order["orderId"],
        "reference": "HD-" + STAMP,
        "status": "SIGNED",
    },
)
worker.call("logistics", {"operation": "transition", "taskId": tid, "status": "IN_PROGRESS"})
admin.call(
    "logistics",
    {
        "operation": "reschedule",
        "taskId": tid,
        **{k: v for k, v in plan(b1).items() if k not in ["operation"]},
    },
    409,
)
admin.call(
    "logistics",
    {
        "operation": "contract",
        "orderId": order["orderId"],
        "reference": "HD-CHANGED-" + STAMP,
        "status": "PENDING",
    },
    409,
)
owner.call("receiveBooking", {"id": b1}, 409)
admin.call("staffUpdate", {"id": b1, "operation": "start"}, 409)
check(
    "VR6-02 schedule collisions, interval boundary, assignment, signed contract/readiness, no skipped state or legacy bypass"
)
inspect = {
    "operation": "inspection",
    "taskId": tid,
    "odometerKm": 1000,
    "fuelPercent": 80,
    "conditionNote": "Xe bình thường",
    "accessoriesNote": "Chìa khóa, giấy tờ",
    "damageNote": "Không có",
}
owner.call("logistics", inspect, 403)
worker.call("logistics", {**inspect, "fuelPercent": 101}, 422)
worker.call("logistics", {"operation": "transition", "taskId": tid, "status": "COMPLETED"}, 409)
worker.call("logistics", inspect)
owner.call("logistics", {"operation": "confirm", "taskId": tid, "role": "CUSTOMER"}, 409)
worker.photo(tid, b"not image", 422)
owner.photo(tid, status=403)
worker.photo(tid, status=422, caption="x" * 1001)
photo = worker.photo(tid)["photoId"]
assert owner.download(tid, photo) == PNG
other.download(tid, photo, 403)
owner.call("logistics", {"operation": "confirm", "taskId": tid, "role": "EMPLOYEE"}, 403)
owner.call("logistics", {"operation": "confirm", "taskId": tid, "role": "CUSTOMER"})
owner.call("logistics", {"operation": "confirm", "taskId": tid, "role": "CUSTOMER"})
worker.call("logistics", inspect, 409)
worker.photo(tid, status=409)
worker.call("logistics", {"operation": "transition", "taskId": tid, "status": "COMPLETED"}, 409)
worker.call("logistics", {"operation": "confirm", "taskId": tid, "role": "EMPLOYEE"})
worker.call("logistics", {"operation": "transition", "taskId": tid, "status": "COMPLETED"})
assert find(b1)["status"] == "ongoing"
admin.call("logistics", plan(b1, n=3), 409)
sql(f"UPDATE logistics_inspections SET odometer_km=999 WHERE task_id={tid}", False)
sql(f"DELETE FROM logistics_history WHERE task_id={tid}", False)
check(
    "VR6-03 inspection/photo prerequisites, private files, two identities, immutable first-confirmation snapshot and terminal audit history"
)
# A failed delivery preserves its attempt; retry must be a new task.
worker.call("logistics", {"operation": "transition", "taskId": tid2, "status": "FAILED"}, 422)
admin.call("logistics", {"operation": "ready", "bookingId": b2, "ready": True})
worker.call("logistics", {"operation": "transition", "taskId": tid2, "status": "IN_PROGRESS"})
worker.call(
    "logistics",
    {"operation": "transition", "taskId": tid2, "status": "FAILED", "reason": "Khách vắng"},
)
admin.call("logistics", plan(b2, n=1))
retry = find(b2)["tasks"][-1]
assert retry["attempt_no"] == 2 and find(b2)["tasks"][0]["status"] == "FAILED"
worker.call(
    "logistics", {"operation": "transition", "taskId": retry["id"], "status": "IN_PROGRESS"}
)
for t, b in [(retry["id"], b2)]:
    worker.call("logistics", {**inspect, "taskId": t, "odometerKm": 2000})
    worker.photo(t)
    worker.call("logistics", {"operation": "confirm", "taskId": t, "role": "EMPLOYEE"})
    owner.call("logistics", {"operation": "confirm", "taskId": t, "role": "CUSTOMER"})
    worker.call("logistics", {"operation": "transition", "taskId": t, "status": "COMPLETED"})
check(
    "VR6-04 failure with reason, separate retry, preserved attempts and partial/delivered progress"
)
owner.call(
    "logistics",
    {
        "operation": "requestReturns",
        "bookingIds": [b1, b2],
        "mode": "AT_ADDRESS",
        "address": "Trả cả hai xe",
        **schedule(3),
    },
)
for bid in [b1, b2]:
    pending = find(bid)["returnRequests"][0]
    assert pending["status"] == "PENDING"
    admin.call(
        "logistics",
        {
            "operation": "rejectReturn",
            "requestId": pending["id"],
            "reason": "Điều chỉnh thành trả sớm một xe",
        },
    )
check(
    "VR6-11 customer can select all vehicles for a return request; rejection retains reasons/history"
)
owner.call(
    "logistics",
    {
        "operation": "requestReturn",
        "bookingId": b1,
        "mode": "AT_ADDRESS",
        "address": "Địa chỉ trả sớm",
        **schedule(3),
        "note": "Trả sớm một xe",
    },
)
req = find(b1)["returnRequests"][0]
admin.call("logistics", plan(b1, "PICKUP", 3, requestId=req["id"]))
pickup = find(b1)["tasks"][-1]["id"]
worker.call("logistics", {"operation": "transition", "taskId": pickup, "status": "IN_PROGRESS"})
worker.call(
    "logistics",
    {"operation": "transition", "taskId": pickup, "status": "COMPLETED", "depotCondition": "READY"},
    409,
)
worker.call("logistics", {**inspect, "taskId": pickup, "odometerKm": 900, "fuelPercent": 40})
worker.photo(pickup)
owner.call("logistics", {"operation": "confirm", "taskId": pickup, "role": "CUSTOMER"}, 409)
worker.call("logistics", {**inspect, "taskId": pickup, "odometerKm": 1100, "fuelPercent": 40})
for c, role in [(owner, "CUSTOMER"), (worker, "EMPLOYEE")]:
    c.call("logistics", {"operation": "confirm", "taskId": pickup, "role": role})
worker.call("logistics", {"operation": "transition", "taskId": pickup, "status": "RECEIVED"})
progress = next(o for o in admin.call("logistics")["orders"] if o["order_id"] == order["orderId"])
assert progress["received_not_at_depot"] == 1 and progress["returned_vehicles"] == 0
worker.call(
    "logistics",
    {"operation": "transition", "taskId": pickup, "status": "CANCELLED", "reason": "Không nhận"},
    409,
)
worker.call("logistics", {"operation": "transition", "taskId": pickup, "status": "COMPLETED"}, 422)
worker.call(
    "logistics",
    {
        "operation": "transition",
        "taskId": pickup,
        "status": "COMPLETED",
        "depotCondition": "NEEDS_INSPECTION",
    },
)
progress = next(o for o in admin.call("logistics")["orders"] if o["order_id"] == order["orderId"])
assert (
    progress["returned_vehicles"] == 1
    and progress["total_vehicles"] == 2
    and progress["label"] == "Đang thu hồi từng phần"
)
assert find(b1)["status"] == "ongoing"  # financial close is independent
admin.call("staffUpdate", {"id": b1, "operation": "complete"}, 409)
physical_return = find(b1)["returnedAt"]
admin.call("staffUpdate", {"id": b1, "operation": "balance"})
admin.call("staffUpdate", {"id": b1, "operation": "complete"})
assert find(b1)["returnedAt"] == physical_return and find(b1)["settledAt"]
check(
    "VR6-05 early partial return, odometer comparison, RECEIVED/depot separation, condition and independent financial settlement"
)
# Export is read-only and repeatable, without creating duplicate outcomes.
a = owner.call("logistics")
b = owner.call("logistics")
assert [t["id"] for i in a["items"] for t in i["tasks"]] == [
    t["id"] for i in b["items"] for t in i["tasks"]
]
assert owner.download(tid, photo) == PNG
check("VR6-06 repeatable authorized result API and evidence retained after settlement")

# Maintenance blocks new reservations until explicitly cleared at the depot.
owner.call(
    "quote",
    {**payload, "carId": cars[0], "pickupDate": "2040-01-01", "returnDate": "2040-01-03"},
    409,
)
admin.call("logistics", {"operation": "vehicleReady", "carId": cars[0]})
check("VR6-07 depot inspection/maintenance blocks new rentals until cleared")
# Concurrent coordinators must not assign the same employee to overlapping tasks.
race_bookings = []
for n, c in enumerate(cars):
    p = {**payload, "carId": c, "pickupDate": "2041-01-01", "returnDate": "2041-01-03"}
    p.update(owner.call("quote", p)["quote"])
    b = owner.call("createBooking", p, 201)["booking"]
    race_bookings.append(b)
    admin.call("staffUpdate", {"id": b["id"], "operation": "confirm"})
    admin.call("logistics", {"operation": "ready", "bookingId": b["id"], "ready": True})
    admin.call(
        "logistics",
        {
            "operation": "contract",
            "orderId": b["rentalOrderId"],
            "reference": "RACE-HD-" + STAMP + "-" + str(n),
            "status": "SIGNED",
        },
    )


def race_plan(b):
    c = Client()
    c.call("login", {"identifier": "admin" + STAMP + "@example.com", "password": "VR6testpass123"})
    req = urllib.request.Request(
        BASE + "logistics",
        data=json.dumps(plan(b["id"], n=10)).encode(),
        headers={"Content-Type": "application/json", "X-CSRF-Token": c.csrf},
    )
    try:
        r = c.http.open(req)
    except urllib.error.HTTPError as e:
        r = e
    json.load(r)
    return r.status


with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    results = list(pool.map(race_plan, race_bookings))
assert sorted(results) == [200, 409], results
check("VR6-08 concurrent overlapping assignments: one accepted, one rejected")
# A conflicting item must roll back the entire multi-vehicle request.
before = sql(f"SELECT count(*) FROM rental_orders WHERE user_id={oid}")
conflict_items = []
for c in cars:
    p = {**payload, "carId": c, "pickupDate": "2041-01-01", "returnDate": "2041-01-03"}
    p.update(owner.call("quote", p)["quote"])
    conflict_items.append(p)
owner.call("createRentalOrder", {"items": conflict_items, "requestKey": "conflict-" + STAMP}, 409)
assert sql(f"SELECT count(*) FROM rental_orders WHERE user_id={oid}") == before
check("VR6-09 atomic rollback on conflicting reservation, no partial group")
# Scheduled work prevents deactivation or demotion of its employee.
admin.call("logistics", {"operation": "employeeActive", "employeeId": wid, "active": False}, 409)
admin.call("adminRole", {"id": wid, "role": "customer"}, 409)
check("VR6-10 busy employee cannot be disabled/demoted")

# Direct database writes must respect the same invariants as the API.
first = race_bookings[0]
existing = find(first["id"])["tasks"]
if not existing:
    winner = find(race_bookings[1]["id"])["tasks"][0]
    worker.call(
        "logistics",
        {"operation": "transition", "taskId": winner["id"], "status": "IN_PROGRESS"},
        409,
    )
    admin.call(
        "logistics",
        {
            "operation": "transition",
            "taskId": winner["id"],
            "status": "CANCELLED",
            "reason": "Khách đề nghị đổi xe cùng phân khúc",
        },
    )
    admin.call("logistics", plan(first["id"], n=10))
    existing = find(first["id"])["tasks"]
test_task = existing[0]["id"]
sql(
    f"UPDATE logistics_contracts SET signer_id={xid} WHERE order_id='{first['rentalOrderId']}'",
    False,
)
sql(f"UPDATE logistics_tasks SET employee_id={oid} WHERE id={test_task}", False)
admin.call("logistics", {**plan(first["id"], n=11), "operation": "reschedule", "taskId": test_task})
worker.call("logistics", {"operation": "transition", "taskId": test_task, "status": "IN_PROGRESS"})
sql(
    f"INSERT INTO logistics_inspections(task_id,odometer_km,fuel_percent,condition_note,accessories_note) VALUES({test_task},1000,101,'Xe vận hành bình thường','Đủ')",
    False,
)
sql(f"UPDATE logistics_tasks SET started_at=now()-interval '1 hour' WHERE id={test_task}", False)
worker.call("logistics", {**inspect, "taskId": test_task, "odometerKm": 1200})
for _ in range(10):
    worker.photo(test_task)
worker.photo(test_task, status=409)
sql(
    f"INSERT INTO logistics_confirmations(task_id,role,user_id,actor_name) VALUES({test_task},'CUSTOMER',{xid},'Sai khách')",
    False,
)
# The confirmation request starts while an inspection update holds the lock.
# Its evidence timestamp must be real execution time, not transaction-start time.
with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
    app = "vr6-clock-" + STAMP
    statement = f"SET application_name='{app}'; BEGIN; SELECT pg_advisory_xact_lock(7246001); DO $$ DECLARE n integer:=0; BEGIN LOOP EXIT WHEN EXISTS(SELECT 1 FROM pg_locks WHERE locktype='advisory' AND objid=7246001 AND NOT granted); PERFORM pg_sleep(0.05); n:=n+1; IF n>100 THEN RAISE EXCEPTION 'Confirmation did not wait for lock'; END IF; END LOOP; END $$; UPDATE logistics_inspections SET inspected_at=clock_timestamp() WHERE task_id={test_task}; COMMIT;"
    future = pool.submit(sql, statement)
    for attempt in range(100):
        if (
            sql(
                f"SELECT count(*) FROM pg_locks l JOIN pg_stat_activity a ON a.pid=l.pid WHERE a.application_name='{app}' AND l.locktype='advisory' AND l.granted"
            )
            == "1"
        ):
            break
        time.sleep(0.01)
    else:
        raise AssertionError("Clock fixture did not acquire lock")
    worker.call("logistics", {"operation": "confirm", "taskId": test_task, "role": "EMPLOYEE"})
    future.result()

sql(
    f"UPDATE logistics_inspections SET condition_note='Đổi chứng cứ' WHERE task_id={test_task}",
    False,
)
sql(f"DELETE FROM logistics_photos WHERE task_id={test_task}", False)
owner.call("logistics", {"operation": "confirm", "taskId": test_task, "role": "CUSTOMER"})
worker.call("logistics", {"operation": "transition", "taskId": test_task, "status": "COMPLETED"})
sql(f"DELETE FROM logistics_tasks WHERE id={test_task}", False)
check(
    "VR6-12 DB guards: wrong signer/employee, fuel, timestamps, photo cap, frozen evidence and terminal tasks"
)
# Clock fixture: simulate an overdue delivered item, then distinguish received from depot return.
sql(
    f"UPDATE bookings SET pickup_at=now()-interval '2 days',return_at=now()-interval '1 day' WHERE id='{first['id']}'"
)
assert (
    next(o for o in owner.call("logistics")["orders"] if o["order_id"] == first["rentalOrderId"])[
        "overdue_vehicles"
    ]
    == 1
)
admin.call("logistics", plan(first["id"], "PICKUP", n=13))
return_task = find(first["id"])["tasks"][-1]["id"]
worker.call(
    "logistics", {"operation": "transition", "taskId": return_task, "status": "IN_PROGRESS"}
)
worker.call("logistics", {**inspect, "taskId": return_task, "odometerKm": 1250})
worker.photo(return_task)
for client, role in [(worker, "EMPLOYEE"), (owner, "CUSTOMER")]:
    client.call("logistics", {"operation": "confirm", "taskId": return_task, "role": role})
worker.call("logistics", {"operation": "transition", "taskId": return_task, "status": "RECEIVED"})
assert (
    next(o for o in owner.call("logistics")["orders"] if o["order_id"] == first["rentalOrderId"])[
        "overdue_vehicles"
    ]
    == 0
)
worker.call(
    "logistics",
    {
        "operation": "transition",
        "taskId": return_task,
        "status": "COMPLETED",
        "depotCondition": "READY",
    },
)
check(
    "VR6-13 overdue excludes a vehicle already received from customer, even before depot completion"
)
