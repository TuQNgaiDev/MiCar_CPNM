// Historical UI journey; superseded by GiaoDienLuongGiaoNhan.cjs and browser-flow-exceptions.cjs.
console.log("SKIP historical UI test; use current demo-flow and exception browser suites.");
process.exit(0);
const { chromium } = require("playwright");
const BASE = process.env.MICAR_TEST_URL || "http://127.0.0.1:8098";
const adminEmail = process.env.MICAR_TEST_ADMIN_EMAIL;
const adminPassword = process.env.MICAR_TEST_ADMIN_PASSWORD;
if (!adminEmail || !adminPassword)
  throw new Error("Cần cấu hình tài khoản Admin kiểm thử trong biến môi trường.");
(async () => {
  const browser = await chromium.launch({
    ...(process.env.MICAR_TEST_CHROME ? { executablePath: process.env.MICAR_TEST_CHROME } : {}),
    headless: true,
  });
  const admin = await browser.newPage();
  await admin.goto(BASE + "/login.html?redirect=staff.html");
  await admin.waitForTimeout(200);
  await admin.locator("#login-id").fill(adminEmail);
  await admin.locator("#login-password").fill(adminPassword);
  await admin.locator("#login-form [type=submit]").click();
  await admin.waitForURL("**/staff.html");
  await admin.waitForSelector("#navigation a");
  const id = "consent-" + Date.now();
  await admin.evaluate(async (id) => {
    const original = MICAR_DATA.vehicles.find((car) => car.id === "vios-2023");
    const { owner, reviews, features, ...car } = original;
    await MiCar.api("adminCreateVehicle", {
      ...car,
      id,
      name: "Toyota Corolla Cross 1.8V",
      pricePerDay: 680000,
      ownerName: "MiCar Hà Nội",
      features: features.join(", "),
      active: true,
    });
  }, id);
  const context = await browser.newContext();
  const customer = await context.newPage();
  await customer.goto(BASE + "/register.html");
  await customer.waitForTimeout(200);
  await customer.evaluate(async () => {
    const stamp = Date.now();
    const result = await MiCar.register({
      fullName: "Nguyễn Minh An",
      email: "consent" + stamp + "@example.com",
      phone: "05" + String(stamp).slice(-8),
      password: "Consentpass123",
    });
    if (!result.ok) throw Error(result.message);
  });
  await customer.goto(BASE + "/booking.html?id=" + id + "&pickup=2032-07-01&return=2032-07-03");
  await customer.waitForTimeout(250);
  await customer.locator("#renter-cccd").fill("123456789012");
  await customer.locator("#renter-gplx").fill("123456789");
  await customer.locator("#agree-terms").check();
  await admin.evaluate(
    async (id) =>
      MiCar.api("adminVehicle", { id, name: "Toyota Corolla Cross 1.8V", pricePerDay: 780000 }),
    id,
  );
  await customer.locator("#booking-form [type=submit]").click();
  await customer.waitForFunction(() => document.body.innerText.includes("Báo giá đã thay đổi"));
  if ((await customer.evaluate(() => MiCar.getBookings().length)) !== 0)
    throw Error("Stale quote silently created a booking");
  if (!(await customer.locator("#order-summary").innerText()).includes("1.560.000"))
    throw Error("Updated quote not shown");
  await customer.locator("#booking-form [type=submit]").click();
  await customer.waitForFunction(
    () => !document.getElementById("success-view").classList.contains("hidden"),
  );
  await customer.evaluate(async () => {
    const booking = MiCar.getBookings()[0];
    if (booking.totalAmount !== 1560000) throw Error("Wrong accepted total");
    await MiCar.cancelBooking(booking.id, "Test cleanup");
  });
  await admin.evaluate(
    async (id) =>
      MiCar.api("adminVehicle", {
        id,
        name: "Toyota Corolla Cross 1.8V",
        pricePerDay: 780000,
        active: false,
      }),
    id,
  );
  console.log(
    "PASS browser stale-price warning, updated summary, second explicit confirmation and correct booking total.",
  );
  await browser.close();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
