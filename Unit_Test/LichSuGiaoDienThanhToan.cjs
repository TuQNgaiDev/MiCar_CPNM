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
    const page = await browser.newPage();
    await page.goto((process.env.MICAR_TEST_URL || "http://127.0.0.1:8098") + "/register.html");
    await page.waitForFunction(() => window.MiCar?.register);
    await page.evaluate(async () => {
      const t = Date.now();
      await MiCar.register({
        fullName: "Nguyễn Minh An",
        email: "qr" + t + "@example.com",
        phone: "03" + String(t).slice(-8),
        password: "Paymenttest123",
      });
    });
    await page.goto(
      (process.env.MICAR_TEST_URL || "http://127.0.0.1:8098") +
        "/booking.html?id=vios-2023&pickup=2035-05-01&return=2035-05-03",
    );
    await page.locator("#renter-cccd").fill("123456789012");
    await page.locator("#renter-gplx").fill("123456789012");
    await page.locator("#agree-terms").check();
    await page.locator("#booking-form [type=submit]").click();
    await page.waitForSelector("[data-payment-panel]");
    const qr = await page.locator("[data-payment-panel] img").getAttribute("src");
    const url = new URL(qr);
    if (
      !url.pathname.includes("970422-07999999991") ||
      url.searchParams.get("accountName") !== "TRAN VAN TU"
    )
      throw Error("Wrong recipient");
    const before = await page.evaluate(() => MiCar.getBookings()[0]);
    if (Number(url.searchParams.get("amount")) !== before.depositAmount)
      throw Error("Wrong amount");
    await page.locator("[data-report-payment]").click();
    await page.waitForFunction(() =>
      document.querySelector("[data-report-payment]").textContent.includes("Chờ xác nhận"),
    );
    await page.goto((process.env.MICAR_TEST_URL || "http://127.0.0.1:8098") + "/my-bookings.html");
    await page.locator('[data-detail-id="' + before.id + '"]').click();
    await page.waitForSelector("[data-report-payment]:disabled");
    const state = await page.evaluate(async () => (await MiCar.api("bookings")).bookings[0]);
    if (state.status !== "pending" || state.paymentStatus !== "unpaid" || !state.paymentReportedAt)
      throw Error("Incorrect state");
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
        throw Error("Overflow");
    }
    console.log(
      "PASS browser QR recipient/amount, report action, persisted pending confirmation and responsive details.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
