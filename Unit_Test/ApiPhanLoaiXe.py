"""Vehicle categories API regression; isolated local server only."""

import os, json, time, urllib.request, urllib.error, http.cookiejar, subprocess
from pathlib import Path

BASE = os.environ.get("MICAR_TEST_URL", "http://127.0.0.1:8098")
assert BASE == "http://127.0.0.1:8098", "Use isolated local server only"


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
        result = json.load(r)
        assert r.status == status, (action, r.status, result)
        return result


stamp = str(time.time_ns())
admin = Client()
port = os.getenv("MICAR_TEST_PG_PORT", "55439")
assert port != "5432"
uid = admin.call(
    "register",
    {
        "fullName": "Trần Quốc Huy",
        "email": "category-admin" + stamp + "@example.com",
        "phone": "08" + stamp[-8:],
        "password": "Categorypass123",
    },
    201,
)["user"]["id"]
assert str(uid).isdigit()
subprocess.run(
    [
        "psql",
        "-w",
        "-h",
        os.getenv("MICAR_TEST_PG_HOST", "/tmp"),
        "-p",
        port,
        os.getenv("MICAR_TEST_DATABASE", "micar"),
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        "UPDATE users SET role='admin' WHERE id=" + str(uid),
    ],
    check=True,
    stdout=subprocess.DEVNULL,
)
source = next(
    v for v in admin.call("adminData")["vehicles"] if v.get("vehicleType", "car") == "car"
)
base = {
    **{
        k: source[k]
        for k in [
            "brand",
            "bodyType",
            "year",
            "seats",
            "transmission",
            "fuel",
            "pricePerDay",
            "cityId",
            "district",
            "address",
            "images",
            "deliveryFee",
            "kmLimit",
            "overKmFee",
            "overTimeFee",
            "cleaningFee",
            "consumption",
            "description",
        ]
        if k in source
    },
    "id": "category-car-" + stamp,
    "name": "Toyota Vios 1.5G",
    "ownerName": source["owner"]["name"],
    "features": ", ".join(source["features"]),
    "active": True,
}
base.pop("vehicleType", None)
car = admin.call("adminCreateVehicle", base, 201)["vehicle"]
assert car["vehicleType"] == "car"
bike = {
    **base,
    "id": "category-bike-" + stamp,
    "name": "Honda Vision Tiêu chuẩn",
    "vehicleType": "motorbike",
    "bodyType": "Xe tay ga",
    "transmission": "Tay ga",
    "seats": 2,
    "pricePerDay": 150000,
}
admin.call("adminCreateVehicle", {**bike, "vehicleType": "truck"}, 422)
admin.call("adminCreateVehicle", {**bike, "seats": 5}, 422)
admin.call("adminCreateVehicle", {**bike, "bodyType": "Sedan"}, 422)
admin.call("adminCreateVehicle", {**bike, "transmission": "Số sàn"}, 422)
admin.call("adminCreateVehicle", bike, 201)
for body, trans in [("Xe số", "Số"), ("Xe côn tay", "Côn tay"), ("Xe tay ga", "Tay ga")]:
    bike.update(bodyType=body, transmission=trans)
    assert admin.call("adminSaveVehicle", bike)["vehicle"]["vehicleType"] == "motorbike"
omitted = {**bike}
omitted.pop("vehicleType")
assert admin.call("adminSaveVehicle", omitted)["vehicle"]["vehicleType"] == "motorbike"
public = Client()
vehicles = public.call("bootstrap")["catalog"]["vehicles"]
assert next(v for v in vehicles if v["id"] == bike["id"])["vehicleType"] == "motorbike"
public.call("adminCreateVehicle", bike, 401)
public.call(
    "register",
    {
        "fullName": "Nguyễn Minh An",
        "email": "category" + stamp + "@example.com",
        "phone": "09" + stamp[-8:],
        "password": "Categorypass123",
    },
    201,
)
public.call("adminCreateVehicle", bike, 403)
request = {
    "carId": bike["id"],
    "pickupDate": "2059-03-01",
    "returnDate": "2059-03-03",
    "pickupTime": "08:00",
    "returnTime": "20:00",
    "renterName": "Nguyễn Minh An",
    "renterPhone": "0909123456",
    "renterEmail": "nguyenminhan@example.com",
    "paymentMethod": "VietQR",
}
quote = public.call("quote", request)["quote"]
assert quote["pricePerDay"] == 150000
booking = public.call("createBooking", {**request, **quote}, 201)["booking"]
assert (
    next(b for b in public.call("bookings")["bookings"] if b["id"] == booking["id"])["vehicle"][
        "vehicleType"
    ]
    == "motorbike"
)
public.call("cancelBooking", {"id": booking["id"], "reason": "Khách thay đổi kế hoạch di chuyển"})
Path("/tmp/micar-vehicle-types.json").write_text(json.dumps({"car": car["id"], "bike": bike["id"]}))
print(
    "PASS car default, motorcycle create/edit/retain type, 3 bike styles, reject invalid type/seats/body/transmission, role protection, public catalog and motorcycle quote/booking."
)
