"""Payment report regression tests; isolated test database only."""

from ApiTichHopHeThong import Client, b, staff, data, pg_port, pg_database, base, suffix
import subprocess, json

a = Client()
a.call(
    "register",
    dict(
        fullName="Nguyễn Minh An",
        email="pay" + suffix + "@example.com",
        phone="05" + suffix[-8:],
        password="Paymenttest123",
    ),
    201,
)
car_id = "payment-" + suffix
subprocess.run(
    [
        "psql",
        "-w",
        "-h",
        "/tmp",
        "-p",
        pg_port,
        pg_database,
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        "INSERT INTO vehicles(id,data) SELECT '"
        + car_id
        + "',jsonb_set(data,'{id}','\""
        + car_id
        + "\"'::jsonb) FROM vehicles WHERE id='vios-2023'",
    ],
    check=True,
    stdout=subprocess.DEVNULL,
)
payload = dict(data, carId=car_id, pickupDate="2034-06-01", returnDate="2034-06-03")
booking = a.call("createBooking", payload, 201)["booking"]
bank = booking["paymentInstructions"]
assert (
    bank["account"] == "07999999991"
    and bank["bankBin"] == "970422"
    and bank["accountName"] == "TRAN VAN TU"
)
assert bank["content"] == booking["id"].replace("-", "")
b.call("reportPayment", {"id": booking["id"]}, 404)
a.call("reportPayment", {"id": booking["id"]})
a.call("reportPayment", {"id": booking["id"]})
state = next(row for row in a.call("bookings")["bookings"] if row["id"] == booking["id"])
assert (
    state["paymentReportedAt"]
    and state["status"] == "pending"
    and state["paymentStatus"] == "unpaid"
)
assert state["expiresAt"] == booking["expiresAt"]
events = json.load(a.http.open(base + "bookingEvents&id=" + booking["id"]))
assert len([e for e in events["events"] if e["action"] == "payment_reported"]) == 1
print(
    "PASS payment recipient/content, ownership, idempotency, no auto-confirmation and no hold extension."
)
staff.call("staffUpdate", {"id": booking["id"], "operation": "confirm"})
a.call("reportPayment", {"id": booking["id"]}, 409)
assert (
    next(row for row in a.call("bookings")["bookings"] if row["id"] == booking["id"])[
        "paymentStatus"
    ]
    == "paid"
)
print("PASS staff manual confirmation and rejection of reports after confirmation.")
second = a.call(
    "createBooking", {**payload, "pickupDate": "2034-07-01", "returnDate": "2034-07-03"}, 201
)["booking"]
sql = "UPDATE bookings SET expires_at=now()-interval '1 second' WHERE id='" + second["id"] + "'"
subprocess.run(
    ["psql", "-w", "-h", "/tmp", "-p", pg_port, pg_database, "-c", sql],
    check=True,
    stdout=subprocess.DEVNULL,
)
a.call("reportPayment", {"id": second["id"]}, 409)
print("PASS expired payment reports rejected.")
