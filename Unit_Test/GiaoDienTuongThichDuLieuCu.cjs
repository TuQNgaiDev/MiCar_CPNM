const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
(async () => {
  const browser = await chromium.launch({
    ...(process.env.MICAR_TEST_CHROME ? { executablePath: process.env.MICAR_TEST_CHROME } : {}),
    headless: true,
  });
  try {
    const [admin, owner] = await Promise.all([browser.newPage(), browser.newPage()]);
    for (const p of [admin, owner]) p.on("dialog", (d) => d.accept());
    await admin.goto("http://127.0.0.1:8098/login.html?redirect=manage.html");
    await admin.locator("#login-id").fill(process.env.MICAR_TEST_ADMIN_EMAIL || "admin@gmail.com");
    await admin
      .locator("#login-password")
      .fill(process.env.MICAR_TEST_ADMIN_PASSWORD || "12345678");
    await admin.locator("#login-form [type=submit]").click();
    await admin.waitForURL("**/manage.html");
    await admin.waitForSelector("[data-tab]");
    const stamp = Date.now();
    const car = await admin.evaluate(async (stamp) => {
      const source = (await MiCar.api("bootstrap")).catalog.vehicles.find(
        (v) => v.id === "vios-2023",
      );
      const { owner, reviews, ...f } = source;
      const id = "historic-browser-" + stamp;
      await MiCar.api("adminCreateVehicle", {
        ...f,
        id,
        name: "Toyota Vios 1.5E",
        features: source.features.join(", "),
        ownerName: "Nguyễn Minh An",
      });
      return id;
    }, stamp);
    await owner.goto("http://127.0.0.1:8098/register.html");
    await owner.waitForSelector("#site-header header");
    const id = await owner.evaluate(
      async ({ stamp, car }) => {
        await MiCar.register({
          fullName: "Phạm Quang Minh",
          email: "historic" + stamp + "@example.com",
          phone: "08" + String(stamp).slice(-8),
          password: "Historicpass123",
        });
        const p = {
          carId: car,
          pickupDate: "2058-01-01",
          returnDate: "2058-01-03",
          renterName: "Nguyễn Minh An",
          renterPhone: "0909123456",
          renterEmail: "nguyenminhan@example.com",
          paymentMethod: "VietQR",
        };
        return (await MiCar.api("createBooking", { ...p, ...(await MiCar.api("quote", p)).quote }))
          .booking.id;
      },
      { stamp, car },
    );
    execFileSync("psql", [
      "-w",
      "-h",
      process.env.MICAR_TEST_PG_HOST || "/tmp",
      "-p",
      process.env.MICAR_TEST_PG_PORT || "55439",
      process.env.MICAR_TEST_DATABASE || "micar",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      `SET session_replication_role=replica; UPDATE bookings SET logistics_enabled=false,data=data || '{"flowVersion":1}'::jsonb WHERE id='${id}'; SET session_replication_role=origin;`,
    ]);
    await admin.evaluate(async (id) => {
      await MiCar.api("staffUpdate", { id, operation: "confirm" });
      await MiCar.api("staffUpdate", { id, operation: "start" });
    }, id);
    await owner.goto("http://127.0.0.1:8098/booking-status.html?id=" + id);
    await owner.locator("[data-flow-op=legacyReceive]").click();
    await owner.waitForFunction(() => !document.querySelector("[data-flow-op=legacyReceive]"));
    await admin.goto("http://127.0.0.1:8098/manage.html?id=" + id);
    await admin.locator("[data-flow-op=legacyBalance]").click();
    await admin.waitForSelector("[data-flow-op=legacyComplete]");
    await admin.locator("[data-flow-op=legacyComplete]").click();
    await admin.waitForFunction(() =>
      document.querySelector(".flow-top .flow-pill")?.textContent.includes("Hoàn thành"),
    );
    console.log(
      "PASS legacy ongoing booking can still be received and closed without fabricated VR6 evidence.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
