"""Timing and vehicle recovery regressions on isolated local PostgreSQL only."""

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


class Client:
    def __init__(self):
        self.http = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar())
        )
        self.csrf = self.call("bootstrap")["csrf"]

    def call(self, action, data=None, status=200):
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


sql("UPDATE bookings SET created_at=now() WHERE data->>'flowVersion'='2' AND status='confirmed'")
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
            phone="08" + str(time.time_ns() // 1000000)[-8:],
            password="GuardTestpass123",
        ),
        201,
    )["user"]
    sql(f"UPDATE users SET role='{role}' WHERE id={u['id']}")
    return c, str(u["id"])


a, aid = user("admin", "admin")
o, oid = user("owner", "customer")
w, wid = user("staff", "staff")
v = json.loads(Path(__file__).with_name("DuLieuKiemThu.json").read_text())
v["id"] = "guard-" + stamp
v["name"] = "Toyota Innova Cross 2.0V"
sql(
    "INSERT INTO vehicles(id,data) VALUES('"
    + v["id"]
    + "','"
    + json.dumps(v).replace("'", "''")
    + "')"
)
p = dict(
    carId=v["id"],
    pickupDate="2073-06-01",
    returnDate="2073-06-03",
    pickupTime="08:00",
    returnTime="20:00",
    renterName="Nguyễn Minh An",
    renterPhone="0909123456",
    renterEmail="nguyenminhan@example.com",
    paymentMethod="VietQR",
)
bid = o.call("createBooking", {**p, **o.call("quote", p)["quote"]}, 201)["booking"]["id"]
o.call("reportPayment", {"id": bid})
get = lambda: next(b for b in a.call("deliveryFlow")["items"] if b["id"] == bid)
op = lambda c, name, **data: c.call("deliveryFlow", dict(operation=name, **data))
tid = get()["tasks"][0]["id"]
op(a, "assign", taskId=tid, employeeId=wid)
w.call("deliveryFlow", dict(operation="start", taskId=tid), 409)
assert get()["tasks"][0]["status"] == "ASSIGNED" and not get().get("receivedAt")
print("PASS GUARD-01 future delivery rejected without changing task/booking.", flush=True)
from HoTroThietLapThoiGian import prepare_task

prepare_task(tid)
sql(f"UPDATE bookings SET pickup_at=now()+interval '2 hours 1 minute' WHERE id='{bid}'")
w.call('deliveryFlow', dict(operation='start',taskId=tid),409)
sql(f"UPDATE bookings SET pickup_at=now()+interval '1 hour' WHERE id='{bid}'")
previous='previous-'+stamp
sql(f"INSERT INTO bookings(id,user_id,car_id,pickup_at,return_at,status,data) SELECT '{previous}',user_id,car_id,now()-interval '1 hour',now()+interval '30 minutes','confirmed',data FROM bookings WHERE id='{bid}'")
w.call('deliveryFlow',dict(operation='start',taskId=tid),409)
sql(f"UPDATE bookings SET status='cancelled' WHERE id='{previous}'")
op(w, "start", taskId=tid)


def inspect(task, km):
    w.call(
        "logistics",
        dict(
            operation="inspection",
            taskId=task,
            odometerKm=km,
            fuelPercent=80,
            conditionNote="Xe vận hành bình thường",
            accessoriesNote="Đủ chìa khóa và giấy tờ xe",
            damageNote="Existing small scratch",
        ),
    )
    w.photo(task)


inspect(tid, 100)
sql(f"UPDATE bookings SET pickup_at=now()+interval '2 hours 1 minute' WHERE id='{bid}'")
w.call("deliveryFlow", dict(operation="submit", taskId=tid), 409)
# A one-hour-early handover must now succeed and preserve the scheduled price.
sql(f"UPDATE bookings SET pickup_at=now()+interval '1 hour' WHERE id='{bid}'")
locked_total = get()['totalAmount']

op(w, "submit", taskId=tid)
op(o, "customerConfirm", taskId=tid)
assert get()['status']=='ongoing' and get()['receivedAt'] and get()['totalAmount']==locked_total
assert sql(f"SELECT pickup_at>now() FROM bookings WHERE id='{bid}'")=='t'

early = (
    datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7)))
    + datetime.timedelta(days=1)
).replace(hour=10, minute=0)
o.call(
    "logistics",
    dict(
        operation="requestReturn",
        bookingId=bid,
        mode="AT_ADDRESS",
        address="36 Duy Tân, Cầu Giấy, Hà Nội",
        scheduledStart=early.strftime("%Y-%m-%dT%H:%M"),
        scheduledEnd=(early + datetime.timedelta(hours=1)).strftime("%Y-%m-%dT%H:%M"),
    ),
)
early_request = get()["returnRequests"][0]
op(o, "withdrawReturn", requestId=early_request["id"], requestUpdatedAt=early_request["updated_at"])
assert get()["status"] == "ongoing"
# A later existing order is not allowed to physically depart while the first still has the car.
p2 = {**p, "pickupDate": "2074-06-01", "returnDate": "2074-06-03"}
q2 = o.call("quote", p2)["quote"]
second = o.call("createBooking", {**p2, **q2}, 201)["booking"]["id"]
o.call("reportPayment", {"id": second})
next_task = next(b for b in a.call("deliveryFlow")["items"] if b["id"] == second)["tasks"][0]["id"]
op(a, "assign", taskId=next_task, employeeId=wid)
prepare_task(next_task)
w.call("deliveryFlow", dict(operation="start", taskId=next_task), 409)
sql(
    f"UPDATE bookings SET pickup_at='2074-06-01T08:00+07',return_at='2074-06-03T20:00+07',data=data || '{{\"pickupDate\":\"2074-06-01\",\"pickupTime\":\"08:00\"}}'::jsonb WHERE id='{second}'; UPDATE logistics_tasks SET scheduled_start='2074-06-01T08:00+07',scheduled_end='2074-06-01T09:00+07' WHERE id={next_task}"
)
sql(
    f"UPDATE bookings SET pickup_at=now()-interval '2 days',return_at=now()-interval '10 minutes' WHERE id='{bid}'"
)
o.call("quote", p2, 409)
o.call("createBooking", {**p2, **q2}, 409)
assert next(b for b in a.call("deliveryFlow")["items"] if b["id"] == second)["availabilityWarning"]
print(
    "PASS GUARD-02 overdue without an approved recovery blocks future quotes/creation; existing next order warned and physical start blocked.",
    flush=True,
)
eta = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))) + datetime.timedelta(
    hours=3
)
w.call(
    "deliveryFlow",
    dict(operation="recoveryEta", bookingId=bid, recoveryExpectedAt=eta.strftime("%Y-%m-%dT%H:%M")),
    403,
)
op(
    a,
    "recoveryEta",
    bookingId=bid,
    recoveryExpectedAt=eta.strftime("%Y-%m-%dT%H:%M"),
    expectedVersion="none",
)
a.call(
    "deliveryFlow",
    dict(
        operation="recoveryEta",
        bookingId=bid,
        recoveryExpectedAt=eta.strftime("%Y-%m-%dT%H:%M"),
        expectedVersion="none",
    ),
    409,
)
assert o.call("quote", p2)["quote"]
sql(f"UPDATE bookings SET data=data-'recoveryExpectedAt' WHERE id='{bid}'")

now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7)))
start = (now + datetime.timedelta(days=1)).replace(hour=10, minute=0)
end = start + datetime.timedelta(hours=1)
r = dict(
    operation="requestReturn",
    bookingId=bid,
    mode="AT_STORE",
    address="Forged store address",
    scheduledStart=start.strftime("%Y-%m-%dT%H:%M"),
    scheduledEnd=end.strftime("%Y-%m-%dT%H:%M"),
)
o.call("logistics", r)
req = get()["returnRequests"][0]
assert req["address"] == v["address"]
edit = dict(
    operation="editReturn",
    requestId=req["id"],
    requestUpdatedAt=req["updated_at"],
    mode="AT_ADDRESS",
    address="36 Duy Tân, Cầu Giấy, Hà Nội",
    scheduledStart=r["scheduledStart"],
    scheduledEnd=r["scheduledEnd"],
)
op(o, "editReturn", **{k: value for k, value in edit.items() if k != "operation"})
req = get()["returnRequests"][0]
assert req["address"] == "36 Duy Tân, Cầu Giấy, Hà Nội"
edit.update(mode="AT_STORE", address="Another forged store", requestUpdatedAt=req["updated_at"])
o.call("deliveryFlow", edit)
assert get()["returnRequests"][0]["address"] == v["address"]
op(a, "planReturn", bookingId=bid)
pt = get()["tasks"][-1]["id"]
op(a, "assign", taskId=pt, employeeId=wid)
# A doorstep collection must still wait for the approved schedule.
sql(f"UPDATE logistics_tasks SET mode='AT_ADDRESS' WHERE id={pt}")
w.call("deliveryFlow", dict(operation="start", taskId=pt), 409)
sql(f"UPDATE logistics_tasks SET mode='AT_STORE' WHERE id={pt}")
# The customer has arrived at the store early; only the assigned employee can receive.
o.call("deliveryFlow", dict(operation="start", taskId=pt), 403)
original_return = get()["returnDate"], get()["returnTime"]
original_total = get()["totalAmount"]


def quote_at(at):
    return {
        **p,
        "pickupDate": at.strftime("%Y-%m-%d"),
        "pickupTime": at.strftime("%H:%M"),
        "returnDate": (at + datetime.timedelta(days=1)).strftime("%Y-%m-%d"),
        "returnTime": at.strftime("%H:%M"),
    }


o.call("quote", quote_at(start), 409)
assert o.call("quote", quote_at(end + datetime.timedelta(minutes=10)))["quote"]
print(
    "PASS GUARD-03 authoritative store/custom addresses, approved early-return schedule, pre-schedule doorstep pickup rejected, future bookings allowed after approved ETA.",
    flush=True,
)
op(w, "start", taskId=pt)
inspect(pt, 120)
w.call("deliveryFlow", dict(operation="submit", taskId=pt), 422)
assert not get()["tasks"][-1]["confirmations"]
op(w, "submit", taskId=pt, condition="NEEDS_INSPECTION")
op(o, "customerConfirm", taskId=pt)
b = get()
assert b["returnedAt"] and b["depotCondition"] == "NEEDS_INSPECTION" and b["status"] == "ongoing"
assert (b["returnDate"], b["returnTime"]) == original_return
assert b["totalAmount"] == original_total
assert b["feeAssessment"]["timeFee"] == 0
events = b["events"]
customer = next(e for e in events if e["action"] == "customer_returned")
assert customer["actor"] == "Nguyễn Minh An"
depot = next(e for e in events if e["action"] == "depot_received")
info = depot["data"]
info = json.loads(info) if isinstance(info, str) else info
assert (
    depot["actor"] is None
    and str(info["receivedBy"]) == wid
    and str(info["triggeredBy"]) == oid
    and info["receiverName"] == "Lê Hoàng Nam"
)
o.call("quote", quote_at(end + datetime.timedelta(minutes=10)), 409)
a.call("logistics", dict(operation="vehicleReady", carId=v["id"]))
assert o.call("quote", quote_at(end + datetime.timedelta(minutes=10)))["quote"]
op(a, "balance", bookingId=bid)
assert get()["status"] == "completed"
print(
    "PASS GUARD-04 explicit condition required; review state blocks re-rental until admin clears; customer/staff/system provenance retained; settlement only after physical return and balance.",
    flush=True,
)
