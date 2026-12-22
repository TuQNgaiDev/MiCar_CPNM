// Historical UI journey; current UI is covered by browser-demo-flow and browser-rental-polish.
console.log("SKIP historical UI journey; see Unit_Test/README.md.");
process.exit(0);
const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch({
    ...(process.env.MICAR_TEST_CHROME ? { executablePath: process.env.MICAR_TEST_CHROME } : {}),
    headless: true,
  });
  try {
    const admin = await browser.newPage();
    await admin.goto(
      (process.env.MICAR_TEST_URL || "http://127.0.0.1:8098") + "/login.html?redirect=staff.html",
    );
    await admin.locator("#login-id").fill(process.env.MICAR_TEST_ADMIN_EMAIL || "");
    await admin.locator("#login-password").fill(process.env.MICAR_TEST_ADMIN_PASSWORD || "");
    await admin.locator("#login-form [type=submit]").click();
    await admin.waitForURL("**/staff.html*");
    await admin.waitForSelector("#navigation a");
    const customer = await browser.newPage();
    await customer.goto((process.env.MICAR_TEST_URL || "http://127.0.0.1:8098") + "/register.html");
    await customer.waitForFunction(() => window.MiCar?.register);
    const id = await customer.evaluate(async () => {
      const t = Date.now();
      await MiCar.register({
        fullName: "Nguyễn Minh An",
        email: "evidence-ui" + t + "@example.com",
        phone: "05" + String(t).slice(-8),
        password: "Conditiontest123",
      });
      const payload = {
        carId: "vios-2023",
        pickupDate: "2038-01-01",
        returnDate: "2038-01-03",
        renterName: "Nguyễn Minh An",
        renterPhone: "0909123456",
        renterEmail: "nguyenminhan@example.com",
        paymentMethod: "VietQR",
      };
      const quote = (await MiCar.api("quote", payload)).quote;
      return (await MiCar.api("createBooking", { ...payload, ...quote })).booking.id;
    });
    await admin.evaluate(async (id) => MiCar.api("staffUpdate", { id, operation: "confirm" }), id);
    await admin.goto(
      (process.env.MICAR_TEST_URL || "http://127.0.0.1:8098") + "/staff.html#bookings",
    );
    await admin.reload();
    await admin.locator('[data-action=booking][data-id="' + id + '"]').click();
    await admin.waitForSelector("#condition-upload");
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1sAAAAASUVORK5CYII=",
      "base64",
    );
    async function upload(stage) {
      await admin.locator("#condition-upload [name=stage]").selectOption(stage);
      await admin
        .locator("#condition-upload [name=photos]")
        .setInputFiles({ name: "evidence.png", mimeType: "image/png", buffer: png });
      await admin.locator("#condition-upload [name=note]").fill("Xước nhẹ cản trước");
      await admin.locator("#condition-upload [type=submit]").click();
      await admin.waitForFunction(() =>
        document.getElementById("condition-feedback").textContent.includes("Đã lưu 1 ảnh"),
      );
    }
    await upload("handover");
    await admin.evaluate(async (id) => MiCar.api("staffUpdate", { id, operation: "start" }), id);
    await admin.locator("#close-dialog").click();
    await admin.locator("#refresh").click();
    await admin.locator('[data-action=booking][data-id="' + id + '"]').click();
    await upload("return");
    if ((await admin.locator(".condition-evidence img").count()) !== 2)
      throw Error("Missing evidence");
    await customer.goto(
      (process.env.MICAR_TEST_URL || "http://127.0.0.1:8098") + "/my-bookings.html",
    );
    await customer.locator('[data-detail-id="' + id + '"]').click();
    await customer.waitForSelector(".condition-evidence img");
    if ((await customer.locator(".condition-evidence img").count()) !== 2)
      throw Error("Customer missing evidence");
    for (const width of [390, 1440]) {
      await customer.setViewportSize({ width, height: 900 });
      if (await customer.evaluate(() => document.documentElement.scrollWidth > innerWidth))
        throw Error("Overflow");
    }
    console.log(
      "PASS browser handover/return uploads, gallery refresh, customer comparison and responsive dialog.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
