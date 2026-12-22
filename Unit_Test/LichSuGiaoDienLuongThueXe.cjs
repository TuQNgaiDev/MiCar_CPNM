// Historical UI journey; current UI is covered by browser-demo-flow and browser-rental-polish.
console.log("SKIP historical UI journey; see Unit_Test/README.md.");
process.exit(0);
const { chromium } = require("playwright");
const BASE = process.env.MICAR_TEST_URL || "http://127.0.0.1:8098";
const adminEmail = process.env.MICAR_TEST_ADMIN_EMAIL;
const adminPassword = process.env.MICAR_TEST_ADMIN_PASSWORD;
const staffEmail = process.env.MICAR_TEST_STAFF_EMAIL;
const staffPassword = process.env.MICAR_TEST_STAFF_PASSWORD;
if (!adminEmail || !adminPassword || !staffEmail || !staffPassword)
  throw new Error("Cần cấu hình tài khoản Admin và Nhân viên kiểm thử trong biến môi trường.");
(async () => {
  const browser = await chromium.launch({
    ...(process.env.MICAR_TEST_CHROME ? { executablePath: process.env.MICAR_TEST_CHROME } : {}),
    headless: true,
  });
  const contexts = await Promise.all([
    browser.newContext(),
    browser.newContext(),
    browser.newContext(),
  ]);
  const [admin, staff, customer] = await Promise.all(contexts.map((context) => context.newPage()));
  const errors = [];
  for (const page of [admin, staff, customer]) {
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (dialog) => dialog.accept());
  }
  async function login(page, email, password) {
    await page.goto(BASE + "/login.html?redirect=staff.html");
    await page.waitForTimeout(300);
    await page.locator("#login-id").fill(email);
    await page.locator("#login-password").fill(password);
    await page.locator("#login-form button[type=submit]").click();
    await page.waitForURL("**/staff.html*");
    await page.waitForSelector("#navigation a");
  }
  await login(admin, adminEmail, adminPassword);
  await login(staff, staffEmail, staffPassword);
  const carId = "e2e-" + Date.now();
  await admin.evaluate(async (id) => {
    const original = MICAR_DATA.vehicles.find((car) => car.id === "vios-2023");
    const { owner, reviews, features, ...fields } = original;
    await MiCar.api("adminCreateVehicle", {
      ...fields,
      features: features.join(", "),
      id,
      name: "Toyota Vios 1.5G",
      ownerName: "MiCar",
      active: true,
    });
  }, carId);
  await customer.goto(BASE + "/register.html");
  await customer.waitForTimeout(300);
  const stamp = Date.now();
  for (const [key, value] of Object.entries({
    "reg-name": "Nguyễn Minh An",
    "reg-email": stamp + "@example.com",
    "reg-phone": "03" + String(stamp).slice(-8),
    "reg-pw": "Customerpass123",
    "reg-pw2": "Customerpass123",
  }))
    await customer.locator("#" + key).fill(value);
  await customer.locator("#reg-terms").check();
  await customer.locator("#register-form button[type=submit]").click();
  await customer.waitForURL("**/profile.html");
  await customer.goto(BASE + "/booking.html?id=" + carId + "&pickup=2028-04-01&return=2028-04-03");
  await customer.waitForTimeout(300);
  await customer.locator("#renter-cccd").fill("079196004821");
  await customer.locator("#renter-gplx").fill("790196002415");
  await customer.locator("#agree-terms").check();
  await customer.locator("#booking-form button[type=submit]").click();
  await customer.waitForFunction(() => document.body.innerText.includes("Giữ xe còn"));
  const bookingId = await customer.evaluate(() => MiCar.getBookings()[0].id);
  async function openBooking() {
    await staff.locator("#refresh").click();
    await staff.locator('[data-action=booking][data-id="' + bookingId + '"]').click();
    await staff.waitForSelector("#detail[open]");
  }
  async function operation(action) {
    await staff.locator("#detail [data-action=" + action + "]").click();
    await staff.waitForFunction(() => !document.getElementById("detail").open);
  }
  await openBooking();
  await operation("accept");
  await openBooking();
  await operation("confirm");
  await openBooking();
  await operation("start");
  await customer.goto(BASE + "/my-bookings.html");
  await customer.locator('[data-receive-id="' + bookingId + '"]').click();
  await customer.waitForFunction(() => document.body.innerText.includes("Đã xác nhận nhận xe"));
  await openBooking();
  await operation("balance");
  await openBooking();
  await operation("complete");
  await customer.reload();
  await customer.waitForFunction(() => document.body.innerText.includes("Hoàn thành"));
  await admin.evaluate(async (id) => {
    const car =
      MICAR_DATA.vehicles.find((car) => car.id === id) ||
      (await MiCar.api("adminData")).vehicles.find((car) => car.id === id);
    await MiCar.api("adminVehicle", {
      id,
      name: car.name,
      pricePerDay: car.pricePerDay,
      active: false,
    });
  }, carId);
  if (errors.length) throw Error(errors.join("\n"));
  console.log(
    "PASS browser three-role lifecycle: customer booking, staff acceptance/deposit/handover, customer receipt, balance collection, completion. Test car disabled.",
  );
  await browser.close();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
