"""Condition evidence permissions and persistence; isolated DB only."""

from ApiTichHopHeThong import Client, staff, data, base, suffix
import json, urllib.request, urllib.error, base64

png = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1sAAAAASUVORK5CYII="
)
owner = Client()
owner.call(
    "register",
    dict(
        fullName="Nguyễn Minh An",
        email="evidence" + suffix + "@example.com",
        phone="05" + suffix[-8:],
        password="Conditiontest123",
    ),
    201,
)
other = Client()
other.call(
    "register",
    dict(
        fullName="Nguyễn Minh An",
        email="other-evidence" + suffix + "@example.com",
        phone="07" + suffix[-8:],
        password="Conditiontest123",
    ),
    201,
)
worker = Client()
registered = worker.call(
    "register",
    dict(
        fullName="Nguyễn Minh An",
        email="evidence-worker" + suffix + "@example.com",
        phone="03" + suffix[-8:],
        password="Conditiontest123",
    ),
    201,
)
staff.call("adminRole", {"id": registered["user"]["id"], "role": "staff"})
booking = owner.call(
    "createBooking", {**data, "pickupDate": "2036-01-01", "returnDate": "2036-01-03"}, 201
)["booking"]


def upload(client, stage="handover", expected=200, content=png):
    boundary = "MiCarEvidenceBoundary"
    body = b""
    for name, value in [
        ("bookingId", booking["id"]),
        ("stage", stage),
        ("note", "Xước nhẹ cản trước"),
    ]:
        body += f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode()
    body += (
        f'--{boundary}\r\nContent-Disposition: form-data; name="photo"; filename="condition.png"\r\nContent-Type: image/png\r\n\r\n'.encode()
        + content
        + f"\r\n--{boundary}--\r\n".encode()
    )
    request = urllib.request.Request(
        base + "conditionPhotos",
        data=body,
        headers={
            "Content-Type": "multipart/form-data; boundary=" + boundary,
            "X-CSRF-Token": client.csrf,
        },
    )
    try:
        response = client.http.open(request)
    except urllib.error.HTTPError as error:
        response = error
    result = json.load(response)
    assert response.status == expected, (response.status, result)
    return result


upload(owner, expected=403)
upload(worker, expected=403)
upload(staff, expected=409)
staff.call(
    "staffUpdate", {"id": booking["id"], "operation": "assign", "staffId": registered["user"]["id"]}
)
staff.call("staffUpdate", {"id": booking["id"], "operation": "confirm"})
upload(worker, "return", 409)
upload(worker, content=b"not an image", expected=422)
result = upload(worker)
photo = result["photos"][0]
url = base + "conditionPhotos&bookingId=" + booking["id"] + "&photoId=" + photo["id"]
assert owner.http.open(url).read() == png
try:
    other.http.open(url)
    raise AssertionError("Other customer read private photo")
except urllib.error.HTTPError as error:
    assert error.code == 403
staff.call("staffUpdate", {"id": booking["id"], "operation": "start"})
upload(worker, "return")
for _ in range(9):
    upload(worker)
upload(worker, expected=409)
state = next(b for b in owner.call("bookings")["bookings"] if b["id"] == booking["id"])
assert len(state["conditionPhotos"]) == 11 and all(
    p["actorId"] == registered["user"]["id"] for p in state["conditionPhotos"]
)
owner.call("receiveBooking", {"id": booking["id"]})
staff.call("staffUpdate", {"id": booking["id"], "operation": "balance"})
staff.call("staffUpdate", {"id": booking["id"], "operation": "complete"})
upload(worker, "return", 409)
assert owner.http.open(url).read() == png
print(
    "PASS private evidence, owner read-only, assigned staff upload, stage guards, invalid image rejection, 10-photo cap, metadata persistence and append-only completed-trip evidence."
)
