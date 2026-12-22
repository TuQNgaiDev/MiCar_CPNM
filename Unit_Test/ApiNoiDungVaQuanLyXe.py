"""Additional content and vehicle CRUD checks on the isolated test server."""

import base64
import urllib.request
from ApiTichHopHeThong import staff, worker, b, base, suffix

original = staff.call("adminData")
content = original["content"]
try:
    worker.call("adminContent", {"site": {}, "faqs": []}, 403)
    staff.call(
        "adminContent",
        {
            "site": {
                "companyName": "MiCar Hà Nội",
                "phone": "0909123456",
                "email": "support@example.com",
            },
            "faqs": [
                {
                    "q": "Tôi có thể nhận xe tại cửa hàng không?",
                    "a": "Bạn có thể chọn nhận xe tại cửa hàng khi đặt xe.",
                }
            ],
        },
    )
    public = b.call("bootstrap")["catalog"]
    assert public["site"]["companyName"] == "MiCar Hà Nội"
    assert public["faqs"][0]["q"] == "Tôi có thể nhận xe tại cửa hàng không?"
    staff.call("adminContent", {"site": {"email": "invalid"}, "faqs": []}, 422)
    staff.call("adminContent", {"site": {}, "faqs": [{"q": "", "a": "invalid"}]}, 422)
finally:
    staff.call("adminContent", {"site": content["site"], "faqs": content["faqs"]})

png = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1sAAAAASUVORK5CYII="
)
boundary = "MiCarBoundary"
body = (
    f'--{boundary}\r\nContent-Disposition: form-data; name="photo"; filename="car.png"\r\nContent-Type: image/png\r\n\r\n'.encode()
    + png
    + f"\r\n--{boundary}--\r\n".encode()
)
request = urllib.request.Request(
    base + "vehiclePhoto",
    data=body,
    headers={
        "Content-Type": "multipart/form-data; boundary=" + boundary,
        "X-CSRF-Token": staff.csrf,
    },
)
import json

photo = json.load(staff.http.open(request))["url"]
assert staff.http.open(base.split("/api/")[0] + "/" + photo).read() == png
payload = dict(
    id="crud-" + suffix,
    name="Toyota Fortuner 2.4AT",
    brand="Toyota",
    bodyType="SUV/CUV",
    year=2025,
    seats=7,
    transmission="Tự động",
    fuel="Dầu",
    pricePerDay=850000,
    cityId="hn",
    district="Cầu Giấy",
    address="123 Xuân Thủy, Cầu Giấy, Hà Nội",
    images=[photo],
    ownerName="MiCar Hà Nội",
    deliveryFee=100000,
    kmLimit=300,
    overKmFee=4000,
    overTimeFee=80000,
    cleaningFee=120000,
    delivery=True,
    active=True,
    features="Camera lùi, Bluetooth",
)
worker.call("adminCreateVehicle", payload, 403)
staff.call("adminCreateVehicle", payload, 201)
staff.call("adminCreateVehicle", payload, 409)
payload.update(
    name="Xe đã sửa",
    cityId="dn",
    pricePerDay=950000,
    description="Mô tả sau chỉnh sửa",
    features="Camera lùi, Bluetooth, USB",
)
staff.call("adminSaveVehicle", payload)
car = next(car for car in b.call("bootstrap")["catalog"]["vehicles"] if car["id"] == payload["id"])
assert car["city"] == "Đà Nẵng" and car["pricePerDay"] == 950000 and len(car["features"]) == 3
assert car["rating"] == 0 and car["trips"] == 0 and not car["reviews"]
payload["active"] = False
staff.call("adminSaveVehicle", payload)
assert not any(car["id"] == payload["id"] for car in b.call("bootstrap")["catalog"]["vehicles"])
print(
    "PASS content settings round-trip, FAQ validation, role protection, local photo upload, vehicle create/edit/archive and computed statistics."
)
b.call("contact", {}, 404)
b.call("contacts", expected=404)
staff.call("adminContact", {}, 404)
staff.call("adminReview", {}, 404)
booking = b.call(
    "createBooking",
    dict(
        carId="vios-2023",
        pickupDate="2028-06-01",
        returnDate="2028-06-03",
        renterName="Nguyễn Minh An",
        renterPhone="0909123456",
        renterEmail="nguyenminhan@example.com",
        paymentMethod="VietQR",
    ),
    201,
)["booking"]
staff.call("staffUpdate", {"id": booking["id"], "operation": "confirm"})
b.call("cancelBooking", {"id": booking["id"], "reason": "Đổi lịch"})
worker.call(
    "staffUpdate", {"id": booking["id"], "operation": "rejectCancel", "reason": "Từ chối"}, 403
)
staff.call(
    "staffUpdate",
    {"id": booking["id"], "operation": "rejectCancel", "reason": "Đã trao đổi với khách"},
)
reloaded = next(row for row in b.call("bookings")["bookings"] if row["id"] == booking["id"])
assert not reloaded["cancelRequested"] and reloaded["cancelResolution"] == "Đã trao đổi với khách"
assert b.call("bookingEvents&id=" + booking["id"])["events"]
worker.call("bookingEvents&id=" + booking["id"], expected=404)
staff.call("staffUpdate", {"id": booking["id"], "operation": "cancel"})
print("PASS retired support/review routes, cancellation rejection and authorized booking history.")
from ApiTichHopHeThong import Client

reset = Client()
reset_email = "9" + suffix + "@example.com"
reset.call(
    "register",
    dict(
        fullName="Nguyễn Minh An",
        email=reset_email,
        phone="03" + suffix[-8:],
        password="Beforepass123",
    ),
    201,
)
reset_id = reset.call("bootstrap")["user"]["id"]
worker.call(
    "adminResetPassword",
    {"id": reset_id, "currentAdminPassword": "staffpass123", "newPassword": "Afterpass123"},
    403,
)
staff.call(
    "adminResetPassword",
    {"id": reset_id, "currentAdminPassword": "wrong", "newPassword": "Afterpass123"},
    403,
)
staff.call(
    "adminResetPassword",
    {"id": reset_id, "currentAdminPassword": "staffpass123", "newPassword": "Afterpass123"},
)
reset.call("bookings", expected=401)
reset.call("login", {"identifier": reset_email, "password": "Beforepass123"}, 401)
reset.call("login", {"identifier": reset_email, "password": "Afterpass123"})
second = Client()
second.call("login", {"identifier": reset_email, "password": "Afterpass123"})
reset.call("changePassword", {"currentPassword": "Afterpass123", "newPassword": "Finalpass123"})
second.call("bookings", expected=401)
assert reset.call("bootstrap")["user"]["id"] == reset_id
print(
    "PASS administrator reauthentication for reset, old-password rejection and session revocation after password reset/change."
)
code = "CHECK" + suffix
promo = dict(
    code=code,
    title="Ưu đãi cuối tuần",
    validUntil="31/12/2028",
    discountPercent=10,
    maxDiscount=100000,
    minDays=2,
    active=True,
)
staff.call("adminPromotion", promo)
quote_data = dict(
    carId="vios-2023",
    pickupDate="2028-07-01",
    returnDate="2028-07-03",
    pickupTime="08:00",
    returnTime="08:00",
    promoCode=code,
)
quoted = b.call("quote", quote_data)["quote"]
assert quoted["discountAmount"] == 100000 and quoted["totalAmount"] == 1260000
promo["active"] = False
staff.call("adminPromotion", promo)
b.call("quote", quote_data, 422)
print("PASS backend promotion lookup, minimum days, discount cap and disabled-code rejection.")
promo.update(active=True, maxDiscount=0)
staff.call("adminPromotion", promo)
assert b.call("quote", quote_data)["quote"]["discountAmount"] == 136000
promo["discountFixed"] = 10000
staff.call("adminPromotion", promo, 422)
promo.update(discountFixed=0, active=False)
staff.call("adminPromotion", promo)
print(
    "PASS unlimited discount cap matches frontend preview and conflicting discount types are rejected."
)
