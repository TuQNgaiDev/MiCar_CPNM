"""Exception paths on isolated PostgreSQL; never target the operating database."""

import os, json, time, subprocess, urllib.request, urllib.error, http.cookiejar, base64, concurrent.futures, datetime
from pathlib import Path

BASE = os.getenv("MICAR_TEST_URL", "http://127.0.0.1:8098")
HOST = os.getenv("MICAR_TEST_PG_HOST", "/tmp")
PORT = os.getenv("MICAR_TEST_PG_PORT", "55439")
DB = os.getenv("MICAR_TEST_DATABASE", "micar")
assert BASE == "http://127.0.0.1:8098" and PORT != "5432"


def sql(statement):
    return subprocess.check_output(
        ["psql", "-w", "-h", HOST, "-p", PORT, DB, "-At", "-v", "ON_ERROR_STOP=1", "-c", statement],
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
            BASE + "/api/index.php?action=" + action,
            data=None if data is None else json.dumps(data).encode(),
            headers={"Content-Type": "application/json", "X-CSRF-Token": getattr(self, "csrf", "")},
        )
        try:
            r = self.http.open(req)
        except urllib.error.HTTPError as e:
            r = e
        out = json.load(r)
        if status is not None:
            assert r.status == status, (action, r.status, out)
        return out if status is not None else (r.status, out)

    def photo(self, tid):
        boundary = "ExceptionPhoto"
        png = base64.b64decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1sAAAAASUVORK5CYII="
        )
        data = (
            f'--{boundary}\r\nContent-Disposition: form-data; name="taskId"\r\n\r\n{tid}\r\n--{boundary}\r\nContent-Disposition: form-data; name="photo"; filename="tinh-trang-xe.png"\r\nContent-Type: image/png\r\n\r\n'.encode()
            + png
            + f"\r\n--{boundary}--\r\n".encode()
        )
        return json.load(
            self.http.open(
                urllib.request.Request(
                    BASE + "/api/index.php?action=logisticsPhoto",
                    data=data,
                    headers={
                        "X-CSRF-Token": self.csrf,
                        "Content-Type": "multipart/form-data; boundary=" + boundary,
                    },
                )
            )
        )


STAMP = str(time.time_ns())
PASS = "Exceptionpass123"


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
            password=PASS,
        ),
        201,
    )["user"]
    sql(f"UPDATE users SET role='{role}' WHERE id={u['id']}")
    return c, u["id"]


a, aid = account("admin", "admin")
o, oid = account("owner")
w, wid = account("worker", "staff")
x, xid = account("outsider")


def clone(name):
    c = Client()
    c.call("login", {"identifier": name + STAMP + "@example.com", "password": PASS})
    return c


fixture = json.loads(Path(__file__).with_name("DuLieuKiemThu.json").read_text())
counter = 0
# Prevent older isolated fixtures from consuming newly created staff through GET dispatch.
sql("UPDATE bookings SET created_at=now() WHERE data->>'flowVersion'='2' AND status='confirmed'")


def create(paid=True):
    global counter
    counter += 1
    car = "exceptions-" + STAMP + "-" + str(counter)
    v = {**fixture, "id": car, "name": "Toyota Fortuner " + str(counter)}
    sql(
        "INSERT INTO vehicles(id,data) VALUES('"
        + car
        + "','"
        + json.dumps(v).replace("'", "''")
        + "')"
    )
    p = dict(
        carId=car,
        pickupDate="2060-06-01",
        returnDate="2060-06-04",
        pickupTime="08:00",
        returnTime="20:00",
        renterName="Nguyễn Minh An",
        renterPhone="0909123456",
        renterEmail="nguyenminhan@example.com",
        paymentMethod="VietQR",
        deliveryMode="delivery",
        deliveryAddress="85 Trần Thái Tông, Cầu Giấy, Hà Nội",
    )
    b = o.call("createBooking", {**p, **o.call("quote", p)["quote"]}, 201)["booking"]
    bid = b["id"]
    if paid:
        o.call("reportPayment", {"id": bid})
    return bid


get = lambda bid: next(b for b in a.call("deliveryFlow")["items"] if b["id"] == bid)


def op(c, name, **data):
    return c.call("deliveryFlow", dict(operation=name, **data))


def delivery(bid):
    tid = get(bid)["tasks"][0]["id"]
    op(a, "assign", taskId=tid, employeeId=wid)
    op(w, "start", taskId=tid)
    inspect(tid)
    op(w, "submit", taskId=tid)
    op(o, "customerConfirm", taskId=tid)
    return tid


def inspect(tid, km=100):
    w.call(
        "logistics",
        dict(
            operation="inspection",
            taskId=tid,
            odometerKm=km,
            fuelPercent=80,
            conditionNote="Xe vận hành bình thường",
            accessoriesNote="Đủ chìa khóa và giấy tờ xe",
            damageNote="Không có hư hỏng",
        ),
    )
    w.photo(tid)


request = lambda bid, **extra: o.call(
    "logistics",
    dict(
        operation="requestReturn",
        bookingId=bid,
        mode="AT_ADDRESS",
        address="36 Duy Tân, Cầu Giấy, Hà Nội",
        scheduledStart="2060-06-03T10:00",
        scheduledEnd="2060-06-03T11:00",
        **extra,
    ),
)
# Immediate cancellation before demo confirmation.
bid = create(False)
x.call("deliveryFlow", dict(operation="requestCancel", bookingId=bid, reason="Not owner"), 403)
o.call("deliveryFlow", dict(operation="requestCancel", bookingId=bid, reason="  "), 422)
op(o, "requestCancel", bookingId=bid, reason="Change of plan")
assert get(bid)["status"] == "cancelled"
o.call("reportPayment", {"id": bid}, 409)
print(
    "PASS EX-01 pending cancellation, reason/ownership validation and QR blocked after cancellation.",
    flush=True,
)
# Confirmed cancellation waits for admin; assignment/start freeze until resolution.
bid = create()
tid = get(bid)["tasks"][0]["id"]
op(a, "assign", taskId=tid, employeeId=wid)
op(o, "requestCancel", bookingId=bid, reason="Cannot travel")
before = get(bid)["cancelRequestedAt"]
op(o, "requestCancel", bookingId=bid, reason="Retry request")
assert get(bid)["cancelRequestedAt"] == before
w.call("deliveryFlow", dict(operation="start", taskId=tid), 409)
a.call("deliveryFlow", dict(operation="balance", bookingId=bid), 409)
x.call(
    "deliveryFlow",
    dict(operation="cancelDecision", bookingId=bid, decision="approve", reason="Bad actor"),
    403,
)
op(a, "cancelDecision", bookingId=bid, decision="reject", reason="Khách đồng ý tiếp tục thuê xe")
assert not get(bid)["cancelRequested"]
op(o, "requestCancel", bookingId=bid, reason="Cancel again")
a.call(
    "deliveryFlow",
    dict(
        operation="cancelDecision",
        bookingId=bid,
        decision="approve",
        reason="Stale decision",
        cancelRequestedAt=before,
    ),
    409,
)
op(a, "cancelDecision", bookingId=bid, decision="approve", reason="Approved before delivery")
b = get(bid)
assert b["status"] == "cancelled" and all(t["status"] == "CANCELLED" for t in b["tasks"])
assert b["refundAmount"] == b["depositAmount"]
op(a, "refund", bookingId=bid)
op(a, "refund", bookingId=bid)
assert sql(f"SELECT count(*) FROM payments WHERE booking_id='{bid}' AND kind='refund'") == "1"
queued = create()
op(o, "requestCancel", bookingId=queued, reason="Waiting cancellation")
sql(f"UPDATE bookings SET created_at=now()-interval '61 minutes' WHERE id='{queued}'")
assert get(queued)["tasks"][0]["employee_id"] is None
op(a, "cancelDecision", bookingId=queued, decision="approve", reason="Approved waiting request")
print(
    "PASS EX-02 request/reject/approve cancellation, task cancellation, dispatch freeze and idempotent audited refund.",
    flush=True,
)
# Once an attempt started, both new and old cancellation APIs reject it.
bid = create()
dt = delivery(bid)
o.call("cancelBooking", {"id": bid, "reason": "Too late"}, 409)
o.call("deliveryFlow", dict(operation="requestCancel", bookingId=bid, reason="Too late"), 409)
print(
    "PASS EX-03 cancellation cannot bypass delivery-start restriction through legacy API.",
    flush=True,
)
# Pending return edit/withdrawal and protected owner-only history.
request(bid)
initial = get(bid)["returnRequests"][0]
rid = initial["id"]
data = dict(
    operation="editReturn",
    requestId=rid,
    mode="AT_ADDRESS",
    address="12 Thành Thái, Cầu Giấy, Hà Nội",
    scheduledStart="2060-06-03T12:00",
    scheduledEnd="2060-06-03T13:00",
    note="Updated",
)
x.call("deliveryFlow", data, 403)
o.call("deliveryFlow", data)
assert get(bid)["returnRequests"][0]["address"] == "12 Thành Thái, Cầu Giấy, Hà Nội"
a.call(
    "deliveryFlow",
    dict(
        operation="planReturn", bookingId=bid, requestId=rid, requestUpdatedAt=initial["updated_at"]
    ),
    409,
)
o.call("deliveryFlow", {**data, "requestUpdatedAt": initial["updated_at"]}, 409)
op(o, "withdrawReturn", requestId=rid)
a.call("deliveryFlow", dict(operation="planReturn", bookingId=bid, requestId=rid), 409)
assert get(bid)["returnRequests"][0]["status"] == "WITHDRAWN"
o.call("deliveryFlow", data, 409)
request(bid)
op(a, "planReturn", bookingId=bid)
pt = get(bid)["tasks"][-1]
op(a, "assign", taskId=pt["id"], employeeId=wid)
request(bid)
pending = get(bid)["returnRequests"][0]
w.call("deliveryFlow", dict(operation="start", taskId=pt["id"]), 409)
op(o, "withdrawReturn", requestId=pending["id"])
assert get(bid)["tasks"][-1]["id"] == pt["id"]
# New request changes an assigned pickup only after admin approval.
request(bid)
pending = get(bid)["returnRequests"][0]
edited = {
    **data,
    "requestId": pending["id"],
    "address": "68 Nguyễn Phong Sắc, Cầu Giấy, Hà Nội",
    "scheduledStart": "2060-06-02T14:00",
    "scheduledEnd": "2060-06-02T15:00",
}
o.call("deliveryFlow", edited)
op(a, "planReturn", bookingId=bid)
b = get(bid)
pt = b["tasks"][-1]
assert (
    b["tasks"][-2]["status"] == "CANCELLED"
    and pt["address"] == "68 Nguyễn Phong Sắc, Cầu Giấy, Hà Nội"
    and datetime.datetime.fromisoformat(pt["scheduled_start"])
    == datetime.datetime.fromisoformat("2060-06-02T14:00:00+07:00")
)
o.call("deliveryFlow", edited, 409)
print(
    "PASS EX-04 owner edit/withdraw, immutable processed requests, assigned-return change approval and start blocked while awaiting decision.",
    flush=True,
)
# Failure retry preserves approved return, including store/depot and contact details.
op(a, "assign", taskId=pt["id"], employeeId=wid)
op(w, "start", taskId=pt["id"])
pt = get(bid)["tasks"][-1]
op(w, "failed", taskId=pt["id"], reason="Chưa liên hệ được khách tại địa điểm nhận xe")
a.call("deliveryFlow", dict(operation="retry", taskId=get(bid)["tasks"][-2]["id"]), 409)
op(a, "retry", taskId=pt["id"])
new = get(bid)["tasks"][-1]
for key in [
    "mode",
    "address",
    "depot_address",
    "scheduled_start",
    "scheduled_end",
    "contact_name",
    "contact_phone",
]:
    assert pt[key] == new[key], (key, pt[key], new[key])
a.call("deliveryFlow", dict(operation="retry", taskId=pt["id"]), 409)
print(
    "PASS EX-05 failed pickup retry preserves approved address/time/mode/contact/depot and rejects duplicate active retry.",
    flush=True,
)
# Admin can collect without being the assigned worker, exactly once, closes after return.
op(a, "assign", taskId=new["id"], employeeId=wid)
op(w, "start", taskId=new["id"])
inspect(new["id"], 150)
op(w, "submit", taskId=new["id"])
op(o, "customerConfirm", taskId=new["id"])
op(w, "depot", taskId=new["id"], condition="READY")
assert get(bid)["status"] == "ongoing"
op(a, "balance", bookingId=bid)
op(a, "balance", bookingId=bid)
assert get(bid)["status"] == "completed"
assert sql(f"SELECT actor_id FROM payments WHERE booking_id='{bid}' AND kind='balance'") == aid
print(
    "PASS EX-06 unassigned admin balance collection, actor audit, single payment and automatic completion.",
    flush=True,
)
# Availability flags apply to both manual and automatic dispatch.
op2 = lambda active: a.call(
    "logistics", dict(operation="employeeActive", employeeId=wid, active=active)
)
op2(False)
bid = create()
sql(f"UPDATE bookings SET created_at=now()-interval '61 minutes' WHERE id='{bid}'")
assert get(bid)["assignedTo"] != str(wid)
sql(f"UPDATE bookings SET created_at=now() WHERE id='{bid}'")
tid = get(bid)["tasks"][0]["id"]
assert str(wid) not in [str(e["id"]) for e in get(bid)["tasks"][0]["availableEmployees"]]
a.call("deliveryFlow", dict(operation="assign", taskId=tid, employeeId=wid), 409)
op2(True)
op(a, "assign", taskId=tid, employeeId=wid)
a.call("logistics", dict(operation="employeeActive", employeeId=wid, active=False), 409)
x.call("logistics", dict(operation="employeeActive", employeeId=wid, active=False), 403)
assert sql(f"SELECT logistics_active FROM users WHERE id={wid}") == "t"
print(
    "PASS EX-07 employee inactive excluded, admin-only availability toggle and busy-worker protection.",
    flush=True,
)
# Competing start/cancel: only one can win; pending cancellation must never coexist with a started task.
o2 = clone("owner")
w2 = clone("worker")
with concurrent.futures.ThreadPoolExecutor() as pool:
    futures = [
        pool.submit(
            o2.call,
            "deliveryFlow",
            dict(operation="requestCancel", bookingId=bid, reason="Concurrent cancel"),
            None,
        ),
        pool.submit(w2.call, "deliveryFlow", dict(operation="start", taskId=tid), None),
    ]
    results = [f.result()[0] for f in futures]
assert sorted(results) == [200, 409], results
b = get(bid)
assert not (b["cancelRequested"] and b["tasks"][-1]["started_at"])
print(
    "PASS EX-08 concurrent cancellation/start serialized with one accepted operation and no contradictory state.",
    flush=True,
)

# A customer edit racing an admin approval must not silently approve outdated details.
if b["cancelRequested"]:
    op(a, "cancelDecision", bookingId=bid, decision="reject", reason="Continue race fixture")
if get(bid)["tasks"][-1]["status"] == "ASSIGNED":
    op(w, "start", taskId=tid)
inspect(tid)
op(w, "submit", taskId=tid)
op(o, "customerConfirm", taskId=tid)
request(bid)
pending = get(bid)["returnRequests"][0]
o3 = clone("owner")
a3 = clone("admin")
edit = dict(
    operation="editReturn",
    requestId=pending["id"],
    requestUpdatedAt=pending["updated_at"],
    mode="AT_ADDRESS",
    address="12 Thành Thái, Cầu Giấy, Hà Nội",
    scheduledStart="2060-06-02T12:00",
    scheduledEnd="2060-06-02T13:00",
)
approve = dict(
    operation="planReturn",
    bookingId=bid,
    requestId=pending["id"],
    requestUpdatedAt=pending["updated_at"],
)
with concurrent.futures.ThreadPoolExecutor() as pool:
    results = list(
        pool.map(
            lambda pair: pair[0].call("deliveryFlow", pair[1], None)[0], [(o3, edit), (a3, approve)]
        )
    )
assert sorted(results) == [200, 409], results
print(
    "PASS EX-09 concurrent return edit/approval rejects stale versions; withdrawn/stale requests cannot create an unintended pickup.",
    flush=True,
)
