"""Kiểm tra hợp đồng HTTP, phiên/CSRF và biên dung lượng ảnh trên local riêng."""

import base64
import http.cookiejar
import json
import os
from pathlib import Path
import subprocess
import time
import urllib.error
import urllib.request
from HoTroThietLapThoiGian import prepare_task

BASE = os.getenv("MICAR_TEST_URL", "http://127.0.0.1:8098")
PORT = os.getenv("MICAR_TEST_PG_PORT", "55439")
HOST = os.getenv("MICAR_TEST_PG_HOST", "/tmp")
assert (
    BASE == "http://127.0.0.1:8098"
    and PORT != "5432"
    and HOST in ("/tmp", "localhost", "127.0.0.1")
)
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1sAAAAASUVORK5CYII="
)
LIMIT = 5 * 1024 * 1024


class Client:
    def __init__(self):
        self.http = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar())
        )
        self.csrf = self.request("bootstrap")["csrf"]

    def request(
        self,
        action,
        data=None,
        status=200,
        method=None,
        csrf=True,
        raw=None,
        content_type="application/json",
    ):
        headers = {"Content-Type": content_type}
        if csrf:
            headers["X-CSRF-Token"] = getattr(self, "csrf", "") if csrf is True else csrf
        body = raw if raw is not None else (None if data is None else json.dumps(data).encode())
        req = urllib.request.Request(
            BASE + "/api/index.php?action=" + action, data=body, headers=headers, method=method
        )
        try:
            r = self.http.open(req)
        except urllib.error.HTTPError as error:
            r = error
        result = json.load(r)
        assert r.status == status, (action, r.status, result)
        return result

    def upload(self, action, content, fields=None, status=200, field="photo", csrf=True):
        boundary = "MicarUploadBoundary"
        body = b""
        for name, value in (fields or {}).items():
            body += f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode()
        body += (
            f'--{boundary}\r\nContent-Disposition: form-data; name="{field}"; filename="tinh-trang-xe.png"\r\nContent-Type: image/png\r\n\r\n'.encode()
            + content
            + f"\r\n--{boundary}--\r\n".encode()
        )
        return self.request(
            action,
            status=status,
            raw=body,
            csrf=csrf,
            content_type="multipart/form-data; boundary=" + boundary,
        )


def sql(statement):
    return subprocess.check_output(
        [
            "psql",
            "-w",
            "-h",
            HOST,
            "-p",
            PORT,
            os.getenv("MICAR_TEST_DATABASE", "micar"),
            "-Atc",
            statement,
        ],
        text=True,
    ).strip()


stamp = str(time.time_ns())
owner = Client()
uid = owner.request(
    "register",
    dict(
        fullName="Nguyễn Minh An",
        email="nguyenminhan" + stamp + "@example.com",
        phone="0909123456",
        password="MicarKhach2026!",
    ),
    201,
)["user"]["id"]
worker = Client()
wid = worker.request(
    "register",
    dict(
        fullName="Lê Hoàng Nam",
        email="lehoangnam" + stamp + "@example.com",
        phone="0987654321",
        password="MicarNhanVien2026!",
    ),
    201,
)["user"]["id"]
other = Client()
other.request(
    "register",
    dict(
        fullName="Phạm Quang Minh",
        email="phamquangminh" + stamp + "@example.com",
        phone="0912345678",
        password="MicarKhach2026!",
    ),
    201,
)
admin = Client()
admin.request(
    "login",
    dict(
        identifier=os.getenv("MICAR_TEST_ADMIN_EMAIL", "admin@gmail.com"),
        password=os.getenv("MICAR_TEST_ADMIN_PASSWORD", "12345678"),
    ),
)
admin.request("adminRole", dict(id=wid, role="staff"))
anonymous = Client()
anonymous.request("adminData", status=401)
anonymous.request("bookings", status=401)
before = owner.request("bootstrap")["user"]["fullName"]
for token in (False, "khong-hop-le"):
    owner.request("updateProfile", {"fullName": "Nguyễn Minh Anh"}, 403, csrf=token)
assert owner.request("bootstrap")["user"]["fullName"] == before
owner.request("updateProfile", status=400, raw=b"{")
owner.request("updateProfile", status=422, raw=b"[1,2]")
owner.request("updateProfile", status=413, raw=json.dumps({"fullName": "a" * 1048576}).encode())
owner.request("bootstrap", method="PUT", status=405)
owner.request("documents", method="DELETE", status=405)
owner.request("documents", method="PUT", status=405)
admin.request("vehiclePhoto", status=405)
owner.request("logisticsPhoto", method="PUT", status=405)
owner.request("khongTonTai", status=404)
print(
    "PASS HTTP-01 invalid/missing CSRF, malformed/array/oversized JSON, unsupported methods and unknown route rejected without profile changes.",
    flush=True,
)

# Đúng 5 MiB được nhận, vượt một byte bị từ chối; ảnh giả MIME bị chặn.
large = PNG + b"\0" * (LIMIT - len(PNG))
for token in (False, "khong-hop-le"):
    owner.upload("documents", PNG, {"kind": "identity"}, 403, field="document", csrf=token)
    admin.upload("vehiclePhoto", PNG, status=403, csrf=token)
owner.upload("documents", b"khong-phai-anh", {"kind": "identity"}, 422, field="document")
owner.upload("documents", large, {"kind": "identity"}, field="document")
document = Path("backend/storage/documents") / (str(uid) + "-identity")
assert document.stat().st_size == LIMIT
owner.upload("documents", large + b"\0", {"kind": "identity"}, 422, field="document")
assert document.stat().st_size == LIMIT
other.request("documents&kind=identity&userId=" + str(uid), status=403)
vehicle_before = set(Path("frontend/uploads/vehicles").glob("*"))
admin.upload("vehiclePhoto", b"khong-phai-anh", status=422)
admin.upload("vehiclePhoto", large + b"\0", status=422)
assert set(Path("frontend/uploads/vehicles").glob("*")) == vehicle_before
created = admin.upload("vehiclePhoto", large, status=201)
assert (Path("frontend") / created["url"]).stat().st_size == LIMIT
worker.upload("vehiclePhoto", PNG, status=403)
print(
    "PASS HTTP-02 document and vehicle images accept 5MiB, reject 5MiB+1/fake content, preserve prior files and enforce roles.",
    flush=True,
)

fixture = json.loads(Path(__file__).with_name("DuLieuKiemThu.json").read_text())
p = dict(
    carId="vios-2023",
    pickupDate="2089-01-01",
    returnDate="2089-01-02",
    pickupTime="08:00",
    returnTime="10:00",
    renterName="Nguyễn Minh An",
    renterPhone="0909123456",
    renterEmail="nguyenminhan@example.com",
    deliveryMode="pickup",
    paymentMethod="VietQR",
)
q = owner.request("quote", p)["quote"]
assert q["totalAmount"] == 736667 and q["depositAmount"] == 221000
bid = owner.request("createBooking", {**p, **q}, 201)["booking"]["id"]
owner.request("reportPayment", {"id": bid})
owner.request("reportPayment", {"id": bid})
bundle = owner.request("deliveryFlow")
booking = next(b for b in bundle["items"] if b["id"] == bid)
assert (
    booking["depositAmount"] == 221000
    and sql("SELECT count(*) FROM payments WHERE booking_id='" + bid + "' AND kind='deposit'")
    == "1"
)
tid = booking["tasks"][0]["id"]
admin.request("deliveryFlow", dict(operation="assign", taskId=tid, employeeId=wid))
prepare_task(tid)
worker.request("deliveryFlow", dict(operation="start", taskId=tid))
worker.request(
    "logistics",
    dict(
        operation="inspection",
        taskId=tid,
        odometerKm=1000,
        fuelPercent=80,
        conditionNote="Xe vận hành bình thường",
        accessoriesNote="Đủ chìa khóa và giấy tờ",
        damageNote="Không có hư hỏng",
    ),
)
for token in (False, "khong-hop-le"):
    worker.upload("logisticsPhoto", PNG, {"taskId": tid}, 403, csrf=token)
worker.upload("logisticsPhoto", large + b"\0", {"taskId": tid}, 422)
assert sql(f"SELECT count(*) FROM logistics_photos WHERE task_id={int(tid)}") == "0"
photo = worker.upload("logisticsPhoto", large, {"taskId": tid})
assert sql(f"SELECT count(*) FROM logistics_photos WHERE task_id={int(tid)}") == "1"
other.request("logisticsPhoto&taskId=" + str(tid) + "&photoId=" + photo["photoId"], status=403)
worker.request("deliveryFlow", dict(operation="submit", taskId=tid))
worker.upload("logisticsPhoto", PNG, {"taskId": tid}, 409)
assert sql(f"SELECT count(*) FROM logistics_photos WHERE task_id={int(tid)}") == "1"
print(
    "PASS HTTP-03 current 26h quote/deposit30%, single payment, report photo 5MiB boundary, private access and frozen evidence.",
    flush=True,
)

expected = {
    "users",
    "vehicles",
    "bookings",
    "booking_events",
    "payments",
    "promotions",
    "site_content",
    "rental_orders",
    "logistics_contracts",
    "logistics_tasks",
    "logistics_inspections",
    "logistics_photos",
    "logistics_confirmations",
    "logistics_history",
    "logistics_return_requests",
}
tables = lambda: set(sql("SELECT tablename FROM pg_tables WHERE schemaname='public'").splitlines())
assert tables() == expected, tables()
before = sql("SELECT md5(string_agg(to_jsonb(u)::text,'' ORDER BY id)) FROM users u")
for table in ["reviews", "contact_messages", "employee_activity_events"]:
    sql("CREATE TABLE " + table + " (id bigint PRIMARY KEY)")
    sql("INSERT INTO " + table + " VALUES (1)")
for _ in range(2):
    subprocess.run(
        [
            "psql",
            "-w",
            "-h",
            HOST,
            "-p",
            PORT,
            os.getenv("MICAR_TEST_DATABASE", "micar"),
            "-v",
            "ON_ERROR_STOP=1",
            "-f",
            "backend/database/giam-con-15-bang.sql",
        ],
        check=True,
        stdout=subprocess.DEVNULL,
    )
assert tables() == expected
assert before == sql("SELECT md5(string_agg(to_jsonb(u)::text,'' ORDER BY id)) FROM users u")
for action in ["contact", "contacts", "review", "staffContacts"]:
    owner.request(action, {} if action in ["contact", "review"] else None, status=404)
admin.request("adminContact", {}, 404)
admin.request("adminReview", {}, 404)
assert admin.request("adminData")["users"]
print(
    "PASS HTTP-04 exactly 15 tables, repeatable legacy-table migration preserves users, retired APIs reject and dashboard still loads.",
    flush=True,
)
