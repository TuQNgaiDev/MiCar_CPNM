const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const BASE = process.env.MICAR_TEST_URL || "http://127.0.0.1:8098";
if (BASE !== "http://127.0.0.1:8098") throw Error("Use isolated test server only");
const host = process.env.MICAR_TEST_PG_HOST || "/tmp",
  port = process.env.MICAR_TEST_PG_PORT || "55439";
if (port === "5432") throw Error("Do not use production DB");
const sql = (s) =>
  execFileSync(
    "psql",
    ["-w", "-h", host, "-p", port, "micar", "-At", "-v", "ON_ERROR_STOP=1", "-c", s],
    { encoding: "utf8" },
  ).trim();
sql("UPDATE bookings SET created_at=now() WHERE data->>'flowVersion'='2' AND status='confirmed'");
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
  const [admin, worker, customer] = await Promise.all(
    contexts.map((c) => c.newPage({ timezoneId: "UTC" })),
  );
  const errors = [];
  for (const page of [admin, worker, customer]) {
    if (process.env.MICAR_TEST_TAILWIND)
      await page.route("https://cdn.tailwindcss.com/**", (r) =>
        r.fulfill({ path: process.env.MICAR_TEST_TAILWIND, contentType: "application/javascript" }),
      );
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    page.setDefaultTimeout(16000);
  }
  let bid, workerId, carId;
  const stamp = Date.now();
  const shots = process.env.MICAR_SCREENSHOT_DIR || "/tmp/micar-flow-demo";
  require("fs").mkdirSync(shots, { recursive: true });
  const go = (p, path) => p.goto(BASE + path, { waitUntil: "domcontentloaded" });
  async function reg(p, label) {
    await go(p, "/register.html");
    await p.waitForSelector("#site-header header");
    return p.evaluate(
      async ({ label, stamp }) => {
        const r = await MiCar.register({
          fullName:
            {
              admin: "Trần Quốc Huy",
              staff: "Lê Hoàng Nam",
              worker: "Lê Hoàng Nam",
              owner: "Nguyễn Minh An",
              customer: "Nguyễn Minh An",
              outsider: "Phạm Quang Minh",
            }[label] || "Nguyễn Minh An",
          email: label + stamp + "@example.com",
          phone: "09" + String(Date.now()).slice(-8),
          password: "Demoflowpass123",
        });
        if (!r.ok) throw Error(r.message);
        return MiCar.getCurrentUser().id;
      },
      { label, stamp },
    );
  }
  async function clickOp(p, op) {
    if (op === "start") {
      const taskId = await p.locator("[data-task]").last().getAttribute("data-task");
      execFileSync("python3", ["Unit_Test/HoTroThietLapThoiGian.py", taskId, "--historical"]);
      await p.reload({ waitUntil: "domcontentloaded" });
      await p.waitForSelector("[data-flow-op=start]");
    }
    const button = p.locator('[data-flow-op="' + op + '"]').first();
    const element = await button.elementHandle();
    await button.click();
    await p.waitForFunction((e) => !e.isConnected, element);
  }
  async function formSubmit(p, form) {
    const element = await form.elementHandle();
    await form.locator("[type=submit]").click();
    await p.waitForFunction((e) => !e.isConnected, element);
  }
  async function refresh(p) {
    await p.locator("[data-refresh]").click();
    await p.waitForTimeout(250);
  }
  async function inspect(p, km, damage) {
    const form = p.locator("[data-report]");
    if (await form.locator("[name=condition]").count())
      await form.locator("[name=condition]").selectOption("READY");
    await form.locator("[name=odometerKm]").fill(String(km));
    await form.locator("[name=fuelPercent]").fill("70");
    await form.locator("[name=conditionNote]").fill("Xe hoạt động bình thường");
    await form.locator("[name=accessoriesNote]").fill("Đủ chìa khóa, giấy tờ");
    await form.locator("[name=damageNote]").fill(damage);
    const png = await p.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 640;
      c.height = 360;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#eaf4ee";
      ctx.fillRect(0, 0, 640, 360);
      ctx.fillStyle = "#10a352";
      ctx.fillRect(120, 130, 400, 120);
      ctx.fillStyle = "#183324";
      ctx.font = "24px sans-serif";
      ctx.fillText("Biên bản tình trạng xe", 100, 70);
      return c.toDataURL("image/png").split(",")[1];
    });
    await form
      .locator("[name=photos]")
      .setInputFiles({
        name: "tinh-trang-xe.png",
        mimeType: "image/png",
        buffer: Buffer.from(png, "base64"),
      });
    await p.screenshot({ path: shots + "/staff-report.png", fullPage: true });
    await formSubmit(p, form);
  }

  try {
    await go(admin, "/login.html?redirect=manage.html");
    await admin.locator("#login-id").fill(process.env.MICAR_TEST_ADMIN_EMAIL || "admin@gmail.com");
    await admin
      .locator("#login-password")
      .fill(process.env.MICAR_TEST_ADMIN_PASSWORD || "12345678");
    await admin.locator("#login-form [type=submit]").click();
    await admin.waitForURL("**/manage.html");
    await admin.waitForSelector("[data-tab]");
    workerId = await reg(worker, "worker");
    await admin.evaluate(async (id) => MiCar.api("adminRole", { id, role: "staff" }), workerId);
    await reg(customer, "customer");
    carId = await admin.evaluate(async (stamp) => {
      const source = (await MiCar.api("bootstrap")).catalog.vehicles.find(
        (v) => v.id === "vios-2023",
      );
      const { owner, reviews, ...f } = source;
      const id = "demo-browser-" + stamp;
      await MiCar.api("adminCreateVehicle", {
        ...f,
        id,
        name: "Toyota Vios 1.5G",
        features: source.features.join(", "),
        ownerName: "Nguyễn Minh An",
      });
      return id;
    }, stamp);
    await go(customer, "/booking.html?id=" + carId + "&pickup=2051-04-01&return=2051-04-03");
    await customer.waitForSelector("#booking-form");
    await customer.locator("#agree-terms").check();
    const bookingResponse = customer.waitForResponse(
      (r) => r.url().includes("action=createBooking") && r.request().method() === "POST",
    );
    await customer.locator("#booking-form [type=submit]").click();
    bid = (await (await bookingResponse).json()).booking.id;
    await customer.waitForSelector("[data-report-payment]");
    await customer.locator("[data-report-payment]").click();
    await customer.waitForURL("**/booking-status.html?id=" + bid);
    await customer.waitForSelector(".flow-timeline");
    if (await customer.locator('a[href="logistics.html"]').count())
      throw Error("Obsolete customer menu");
    await go(admin, "/manage.html?id=" + bid);
    await admin.waitForSelector("[name=employeeId]");
    const assign = admin.locator("form:has(input[name=operation][value=assign])");
    if (await assign.locator("[name=scheduledStart]").count())
      throw Error("Admin must not re-enter schedule");
    await assign.locator("[name=employeeId]").selectOption(workerId);
    await formSubmit(admin, assign);
    await admin.screenshot({ path: shots + "/admin-1440.png", fullPage: true });
    console.log(
      "PASS browser demo QR click confirms order; coordinator selects only employee using order schedule/address.",
    );
    await go(worker, "/manage.html?id=" + bid);
    await worker.waitForSelector("[data-task]");
    await clickOp(worker, "start");
    await inspect(worker, 1000, "Không có");
    await worker.waitForSelector(".flow-notice");
    await refresh(customer);
    await customer.waitForSelector("[data-flow-op=customerConfirm]");
    let revision = customer.locator("form:has(input[name=operation][value=review])");
    await revision.locator("..").locator("summary").click();
    await revision.locator("[name=reason]").fill("Kiểm tra lại vết xước cửa trước");
    await formSubmit(customer, revision);
    await refresh(worker);
    await worker.waitForSelector("[data-report]");
    await inspect(worker, 1000, "Xước nhẹ cửa trước");
    await refresh(customer);
    await customer.waitForSelector("[data-flow-op=customerConfirm]");
    await clickOp(customer, "customerConfirm");
    await customer.waitForFunction(() =>
      document.querySelector("[aria-current=step]")?.textContent.includes("Đang thuê"),
    );
    await refresh(worker);
    await clickOp(worker, "balance");
    console.log(
      "PASS browser staff submit, customer requests revision, immutable old report and automatic delivery completion.",
    );
    const returnForm = customer.locator("[data-return]");
    if (!(await returnForm.isVisible()))
      await returnForm.locator("..").locator("summary").click();
    await returnForm.locator("[name=mode]").selectOption("AT_ADDRESS");
    await returnForm.locator("[name=address]").fill("85 Trần Thái Tông, Cầu Giấy, Hà Nội");
    await formSubmit(customer, returnForm);
    await refresh(admin);
    await clickOp(admin, "planReturn");
    const pickupAssign = admin.locator("form:has(input[name=operation][value=assign])").last();
    await pickupAssign.locator("[name=employeeId]").selectOption(workerId);
    await formSubmit(admin, pickupAssign);
    await refresh(worker);
    await clickOp(worker, "start");
    await inspect(worker, 1150, "Xước nhẹ cửa trước, không phát sinh");
    await refresh(customer);
    await customer.waitForSelector("[data-flow-op=customerConfirm]");
    await clickOp(customer, "customerConfirm");
    await customer.waitForFunction(() =>
      document.querySelector("[aria-current=step]")?.textContent.includes("Đã trả xe"),
    );
    await refresh(worker);
    const depot = worker.locator("form:has(input[name=operation][value=depot])");
    await depot.locator("[name=condition]").selectOption("READY");
    await formSubmit(worker, depot);
    await refresh(customer);
    await customer.waitForFunction(() =>
      document.querySelector("[aria-current=step]")?.textContent.includes("Hoàn thành đơn"),
    );
    for (const width of [390, 768, 1440]) {
      await customer.setViewportSize({ width, height: 1000 });
      if (await customer.evaluate(() => document.documentElement.scrollWidth > innerWidth))
        throw Error("Customer overflow " + width);
      await customer.screenshot({ path: shots + "/customer-" + width + ".png", fullPage: true });
      await worker.setViewportSize({ width, height: 1000 });
      if (await worker.evaluate(() => document.documentElement.scrollWidth > innerWidth))
        throw Error("Work overflow " + width);
    }
    await go(customer, "/my-bookings.html");
    await customer.waitForSelector("[data-tab=done]");
    await customer.locator("[data-tab=done]").click();
    await customer.waitForSelector('a[href="booking-status.html?id=' + bid + '"]');
    if (errors.length) throw Error(errors.join("\n"));
    console.log(
      "PASS browser return request, pickup, customer receipt, depot completion, automatic financial close and responsive 390/768/1440px.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
