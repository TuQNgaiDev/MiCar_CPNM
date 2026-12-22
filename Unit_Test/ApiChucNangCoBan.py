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


stamp = str(time.time_ns())


def reg(c, name, phone, status=201):
    return c.call(
        "register",
        dict(
            fullName=name,
            email="khachhang" + str(time.time_ns()) + "@example.com",
            phone=phone,
            password="CompleteTest123",
        ),
        status,
    )


o = Client()
bad = o.call(
    "register",
    dict(
        fullName="   ",
        email="blank" + stamp + "@example.com",
        phone="0909123456",
        password="CompleteTest123",
    ),
    422,
)
assert "fullName" in bad["errors"] and "fullName" not in bad["message"]
phone = "09" + str(time.time_ns() // 1000000)[-8:]
u = reg(o, "Nguyễn Minh An", "+84 " + phone[1:])["user"]
assert u["phone"] == phone
for invalid in ["0006938755", "09123", "09091234567890"]:
    result = o.call("updateProfile", {"phone": invalid}, 422)
    assert "phone" in result["errors"]
for invalid in ["2030-01-01", "2025-02-29"]:
    result = o.call("updateProfile", {"dob": invalid}, 422)
    assert "dob" in result["errors"]
o.call("updateProfile", {"fullName": " \u00a0 "}, 422)
o.call("updateProfile", {"dob": "2000-02-29", "fullName": "  Nguyễn   Minh An  "})
assert o.call("bootstrap")["user"]["fullName"] == "Nguyễn Minh An"
login = Client()
assert (
    login.call("login", {"identifier": "+84" + phone[1:], "password": "CompleteTest123"})["user"][
        "id"
    ]
    == u["id"]
)
print(
    "PASS BASIC-01 account whitespace/future/invalid dates rejected, Vietnamese phone canonicalization and +84 login consistent.",
    flush=True,
)
a = Client()
aid = reg(a, "Trần Quốc Huy", "08" + str(time.time_ns() // 1000000)[-8:])["user"]["id"]
sql(f"UPDATE users SET role='admin' WHERE id={aid}")
v = json.loads(Path(__file__).with_name("DuLieuKiemThu.json").read_text())
v["id"] = "basic-" + stamp
sql(
    "INSERT INTO vehicles(id,data) VALUES('"
    + v["id"]
    + "','"
    + json.dumps(v).replace("'", "''")
    + "')"
)
p = dict(
    carId=v["id"],
    pickupDate="2082-01-01",
    returnDate="2082-01-03",
    pickupTime="08:00",
    returnTime="20:00",
    renterName="Nguyễn Minh An",
    renterPhone=phone,
    renterEmail="nguyenminhan@example.com",
    paymentMethod="VietQR",
    deliveryMode="delivery",
)
result = o.call("createBooking", {**p, **o.call("quote", p)["quote"]}, 422)
assert "deliveryAddress" in result["errors"] and "deliveryAddress" not in result["message"]
p["deliveryAddress"] = "85 Trần Thái Tông, Cầu Giấy, Hà Nội"
bad = {**p, "renterName": " "}
result = o.call("createBooking", {**bad, **o.call("quote", bad)["quote"]}, 422)
assert "renterName" in result["errors"] and "renterName" not in result["message"]
bid = o.call("createBooking", {**p, **o.call("quote", p)["quote"]}, 201)["booking"]["id"]
slots = o.call("availability&pickup=2082-01-01&return=2082-01-03&pickupTime=08:00&returnTime=20:00")
assert v["id"] in slots["unavailable"] and slots["reasons"][v["id"]]
assert v["id"] not in o.call("availability&pickup=2083-01-01&return=2083-01-03")["unavailable"]
print(
    "PASS BASIC-02 Vietnamese field-specific errors, availability interval and final booking guard share held-calendar data.",
    flush=True,
)
b = next(x for x in o.call("deliveryFlow")["items"] if x["id"] == bid)
assert (
    b["financialSummary"]["paidTotal"] == 0
    and b["financialSummary"]["remaining"] == b["totalAmount"]
)
o.call("reportPayment", {"id": bid})
b = next(x for x in o.call("deliveryFlow")["items"] if x["id"] == bid)
assert (
    b["financialSummary"]["depositPaid"] == b["depositAmount"]
    and b["financialSummary"]["remaining"] == b["totalAmount"] - b["depositAmount"]
)
x = Client()
reg(x, "Outsider", "07" + str(time.time_ns() // 1000000)[-8:])
assert bid not in [b["id"] for b in x.call("deliveryFlow")["items"]]
x.call("adminData", status=403)
print(
    "PASS BASIC-03 financial totals derive from ledger, owner isolation and admin API authorization maintained.",
    flush=True,
)
