"""Regression checks for the six business regression scenarios, isolated database only."""

import base64, json, urllib.request
from ApiTichHopHeThong import Client, staff as admin, b as customer, data, base, suffix

find = lambda bid: next(row for row in customer.call("bookings")["bookings"] if row["id"] == bid)


def order(month, **changes):
    payload = dict(
        data, pickupDate=f"2032-{month:02d}-01", returnDate=f"2032-{month:02d}-03", **changes
    )
    return customer.call("createBooking", payload, 201)["booking"]


booking = order(1)
for operation in ["confirm", "balance", "cancel", "refund"]:
    admin.call("staffUpdate", {"id": booking["id"], "operation": operation})
state = find(booking["id"])
assert state["refundAmount"] == state["totalAmount"] == 1360000
assert state["depositRefund"] == 408000 and state["balanceRefund"] == 952000
print("PASS REG-01 full prepayment refund includes balance and deposit.")

car = next(
    row for row in customer.call("bootstrap")["catalog"]["vehicles"] if row["id"] == "vios-2023"
)
payload = dict(data, pickupDate="2032-02-01", returnDate="2032-02-03")
old = customer.call("quote", payload)["quote"]
try:
    admin.call(
        "adminVehicle",
        {"id": car["id"], "name": car["name"], "pricePerDay": car["pricePerDay"] + 100000},
    )
    changed = customer.call("createBooking", {**payload, **old}, 409)
    assert (
        changed["code"] == "QUOTE_CHANGED"
        and changed["quote"]["totalAmount"] == old["totalAmount"] + 200000
    )
    accepted = customer.call("createBooking", {**payload, **changed["quote"]}, 201)["booking"]
    assert accepted["totalAmount"] == changed["quote"]["totalAmount"]
    customer.call("cancelBooking", {"id": accepted["id"], "reason": "Khách thay đổi lịch trình"})
finally:
    admin.call(
        "adminVehicle", {"id": car["id"], "name": car["name"], "pricePerDay": car["pricePerDay"]}
    )
print("PASS REG-02 stale price rejected, updated quote must be accepted.")

booking = order(3, deliveryMode="delivery", deliveryAddress="123 Xuân Thủy, Cầu Giấy, Hà Nội")
bid = booking["id"]
admin.call("staffUpdate", {"id": bid, "operation": "confirm"})
admin.call("staffUpdate", {"id": bid, "operation": "start"}, 409)
for status in ["delivering", "delivered"]:
    admin.call("staffUpdate", {"id": bid, "operation": "delivery", "deliveryStatus": status})
admin.call("staffUpdate", {"id": bid, "operation": "start"})
admin.call("staffUpdate", {"id": bid, "operation": "complete"}, 409)
admin.call("staffUpdate", {"id": bid, "operation": "balance"})
admin.call("staffUpdate", {"id": bid, "operation": "complete"}, 409)
customer.call("receiveBooking", {"id": bid})
admin.call("staffUpdate", {"id": bid, "operation": "complete"})
state = find(bid)
assert (
    state["status"] == "completed"
    and state["deliveryStatus"] == "delivered"
    and state["receivedAt"]
)
print("PASS REG-03 delivery, handover, customer receipt and settlement guards.")

person = Client()
person.call(
    "register",
    dict(
        fullName="Nguyễn Minh An",
        email="verify" + suffix + "@example.com",
        phone="07" + suffix[-8:],
        password="Verifypass123",
    ),
    201,
)
uid = person.call("bootstrap")["user"]["id"]
admin.call("adminVerify", {"id": uid, "status": "verified", "note": "Nguyễn Minh An"}, 422)
person.call("updateProfile", {"cccd": "123456789012", "licenseNumber": "123456789"})
admin.call("adminVerify", {"id": uid, "status": "verified", "note": "Nguyễn Minh An"}, 422)
png = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1sAAAAASUVORK5CYII="
)
for kind in ["identity", "license"]:
    boundary = "MiCarVerification"
    body = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="kind"\r\n\r\n{kind}\r\n--{boundary}\r\nContent-Disposition: form-data; name="document"; filename="photo.png"\r\nContent-Type: image/png\r\n\r\n'.encode()
        + png
        + f"\r\n--{boundary}--\r\n".encode()
    )
    request = urllib.request.Request(
        base + "documents",
        data=body,
        headers={
            "Content-Type": "multipart/form-data; boundary=" + boundary,
            "X-CSRF-Token": person.csrf,
        },
    )
    assert person.http.open(request).status == 200
admin.call("adminVerify", {"id": uid, "status": "verified", "note": "Kiểm tra đầy đủ giấy tờ"})
assert person.call("bootstrap")["user"]["licenseVerified"]
print("PASS REG-04 identity numbers and both document photos required.")

booking = order(4)
bid = booking["id"]
admin.call("staffUpdate", {"id": bid, "operation": "confirm"})
customer.call("cancelBooking", {"id": bid, "reason": "Lần một"})
admin.call("staffUpdate", {"id": bid, "operation": "rejectCancel", "reason": "Phản hồi lần một"})
customer.call("cancelBooking", {"id": bid, "reason": "Lần hai"})
state = find(bid)
assert (
    state["cancelRequested"]
    and state["cancelReason"] == "Lần hai"
    and not state.get("cancelResolution")
)
admin.call("staffUpdate", {"id": bid, "operation": "cancel"})
print("PASS REG-05 new cancellation request clears the previous response.")
# Admin delay must not move a customer's request into a less favorable refund tier.
import datetime, subprocess

now = datetime.datetime.now(datetime.timezone.utc)
pickup = (now + datetime.timedelta(days=3)).date()
return_date = pickup + datetime.timedelta(days=2)
request_time = (now - datetime.timedelta(days=5)).isoformat()
request_order = customer.call(
    "createBooking",
    {**data, "pickupDate": pickup.isoformat(), "returnDate": return_date.isoformat()},
    201,
)["booking"]
bid = request_order["id"]
admin.call("staffUpdate", {"id": bid, "operation": "confirm"})
customer.call("cancelBooking", {"id": bid, "reason": "Yêu cầu gửi từ trước"})
from ApiTichHopHeThong import pg_port, pg_database

payload = json.dumps({"cancelRequestedAt": request_time}).replace("'", "''")
subprocess.run(
    [
        "psql",
        "-w",
        "-h",
        "/tmp",
        "-p",
        pg_port,
        pg_database,
        "-c",
        "UPDATE bookings SET data=data || '" + payload + "'::jsonb WHERE id='" + bid + "'",
    ],
    check=True,
    stdout=subprocess.DEVNULL,
)
admin.call("staffUpdate", {"id": bid, "operation": "cancel"})
state = find(bid)
assert state["refundAmount"] == state["depositAmount"]
events = customer.call("bookingEvents&id=" + bid)["events"]
assert any("Yêu cầu gửi từ trước" in str(event.get("data", "")) for event in events)
print("PASS REG-06 refund tier uses request time and cancellation reasons remain in history.")
