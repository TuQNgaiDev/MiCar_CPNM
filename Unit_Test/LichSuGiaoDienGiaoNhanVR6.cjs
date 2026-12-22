// Historical UI journey; superseded by GiaoDienLuongGiaoNhan.cjs and browser-flow-exceptions.cjs.
console.log("SKIP historical UI test; use current demo-flow and exception browser suites.");
process.exit(0);
// Full VR6 browser journey. Run only against the isolated test server.
const { chromium } = require("playwright");
const BASE = process.env.MICAR_TEST_URL || "http://127.0.0.1:8098";
if (!BASE.startsWith("http://127.0.0.1:8098")) throw Error("Use the isolated test server only.");
(async () => {
  const browser = await chromium.launch({
    ...(process.env.MICAR_TEST_CHROME ? { executablePath: process.env.MICAR_TEST_CHROME } : {}),
    headless: true,
  });
  const errors = [];
  const contexts = await Promise.all([
    browser.newContext(),
    browser.newContext(),
    browser.newContext(),
  ]);
  const [admin, worker, customer] = await Promise.all(contexts.map((c) => c.newPage()));
  for (const p of [admin, worker, customer]) {
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => d.accept());
    p.setDefaultTimeout(18000);
  }
  const goto = (p, url) => p.goto(BASE + url, { waitUntil: "domcontentloaded" });
  const stamp = Date.now(),
    password = "VR6Browserpass123";
  let order, ids, workerId;
  const screenshotDir = process.env.MICAR_SCREENSHOT_DIR || "/tmp/micar-vr6-browser";
  require("fs").mkdirSync(screenshotDir, { recursive: true });
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1sAAAAASUVORK5CYII=",
    "base64",
  );
  async function register(page, name) {
    await goto(page, "/register.html");
    await page.waitForFunction(() => window.MiCar?.register);
    return page.evaluate(
      async ({ name, stamp, password }) => {
        const result = await MiCar.register({
          fullName:
            {
              admin: "Trần Quốc Huy",
              staff: "Lê Hoàng Nam",
              worker: "Lê Hoàng Nam",
              owner: "Nguyễn Minh An",
              customer: "Nguyễn Minh An",
              outsider: "Phạm Quang Minh",
            }[name] || "Nguyễn Minh An",
          email: name + stamp + "@example.com",
          phone: "09" + String(Date.now()).slice(-8),
          password,
        });
        if (!result.ok) throw Error(result.message);
        return MiCar.getCurrentUser().id;
      },
      { name, stamp, password },
    );
  }
  async function submitted(page, form) {
    const element = await form.elementHandle();
    await form.locator("[type=submit]").click();
    await page.waitForFunction((e) => !e.isConnected, element);
  }
  async function clicked(page, selector) {
    const element = await page.locator(selector).elementHandle();
    await page.locator(selector).click();
    await page.waitForFunction((e) => !e.isConnected, element);
  }
  function item(page, id) {
    return page.locator("#item-" + id);
  }
  function formOp(scope, op) {
    return scope.locator('form:has(input[name=operation][value="' + op + '"])');
  }
  async function openForm(page, form) {
    const parent = form.locator("..");
    if (await parent.evaluate((e) => e.tagName === "DETAILS" && !e.open))
      await parent.locator(":scope > summary").click();
  }
  function local(date) {
    return new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }
  try {
    await goto(admin, "/login.html?redirect=staff.html");
    await admin.locator("#login-id").fill(process.env.MICAR_TEST_ADMIN_EMAIL || "admin@gmail.com");
    await admin
      .locator("#login-password")
      .fill(process.env.MICAR_TEST_ADMIN_PASSWORD || "12345678");
    await admin.locator("#login-form [type=submit]").click();
    await admin.waitForURL("**/staff.html*");
    await admin.waitForSelector("#navigation a");
    workerId = await register(worker, "worker");
    await admin.evaluate(async (id) => MiCar.api("adminRole", { id, role: "staff" }), workerId);
    await register(customer, "customer");
    const cars = await admin.evaluate(async (stamp) => {
      const source = MICAR_DATA.vehicles.find((v) => v.id === "vios-2023");
      if (!source) throw Error("Run API fixtures first");
      const ids = [];
      for (let n = 0; n < 2; n++) {
        const { owner, reviews, ...fields } = source;
        const car = {
          ...fields,
          id: "browser-vr6-" + stamp + "-" + n,
          name: "Toyota Innova Cross " + n,
          features: source.features.join(", "),
          ownerName: "MiCar Hà Nội",
          active: true,
        };
        await MiCar.api("adminCreateVehicle", car);
        ids.push(car.id);
      }
      return ids;
    }, stamp);
    await goto(customer, "/rent-multiple.html");
    await customer.waitForSelector("#multiple-form");
    for (const id of cars) await customer.locator('input[name=cars][value="' + id + '"]').check();
    await customer.locator("[name=pickupDate]").fill("2048-06-01");
    await customer.locator("[name=returnDate]").fill("2048-06-03");
    await customer.locator("#multiple-terms").check();
    await customer.locator("#multiple-quote").click();
    await customer.waitForFunction(() => !document.getElementById("multiple-submit").disabled);
    const booked = customer.waitForResponse(
      (r) => r.url().includes("action=createRentalOrder") && r.request().method() === "POST",
    );
    await customer.locator("#multiple-submit").click();
    const result = await (await booked).json();
    if (!result.ok) throw Error(JSON.stringify(result));
    order = result.orderId;
    ids = result.bookings.map((b) => b.id);
    await customer.waitForSelector("[data-payment-panel]");
    console.log("PASS browser multi-vehicle quote, consent, atomic order and QR instructions.");
    for (const id of ids)
      await admin.evaluate(
        async (id) => MiCar.api("staffUpdate", { id, operation: "confirm" }),
        id,
      );
    await goto(admin, "/logistics.html?order=" + order);
    await admin.waitForSelector(".logistics-order");
    const contract = formOp(admin, "contract");
    await openForm(admin, contract);
    await contract.locator("[name=reference]").fill("HD-BROWSER-" + stamp);
    await contract.locator("[name=status]").selectOption("SIGNED");
    await submitted(admin, contract);
    const start = new Date(Date.now() + 86400000);
    start.setMinutes(0, 0, 0);
    for (let n = 0; n < ids.length; n++) {
      await clicked(admin, '[data-ready="' + ids[n] + '"]');
      const form = formOp(item(admin, ids[n]), "plan");
      await openForm(admin, form);
      await form.locator("[name=employeeId]").selectOption(workerId);
      await form.locator("[name=scheduledStart]").fill(local(new Date(+start + n * 3600000)));
      await form.locator("[name=scheduledEnd]").fill(local(new Date(+start + (n + 1) * 3600000)));
      await submitted(admin, form);
    }
    const taskIds = [];
    for (let n = 0; n < ids.length; n++) {
      await goto(worker, "/logistics.html?order=" + order);
      await worker.waitForSelector("#item-" + ids[n]);
      const task = item(worker, ids[n]).locator("[data-task]").last();
      const tid = await task.getAttribute("data-task");
      taskIds.push(tid);
      await clicked(worker, '[data-task="' + tid + '"] [data-transition=IN_PROGRESS]');
      const form = formOp(worker.locator('[data-task="' + tid + '"]'), "inspection");
      await form.locator("[name=odometerKm]").fill(String(1000 + n * 1000));
      await form.locator("[name=fuelPercent]").fill("80");
      await form.locator("[name=conditionNote]").fill("Xe bình thường");
      await form.locator("[name=accessoriesNote]").fill("Chìa khóa, giấy tờ");
      await submitted(worker, form);
      let photoForm = worker.locator('[data-task="' + tid + '"] [data-photo-form]');
      await photoForm
        .locator("[name=photos]")
        .setInputFiles({ name: "handover.png", mimeType: "image/png", buffer: png });
      await submitted(worker, photoForm);
      await clicked(worker, '[data-confirm-task="' + tid + '"][data-confirm-role=EMPLOYEE]');
      await goto(customer, "/logistics.html?order=" + order);
      await customer.waitForSelector(
        '[data-confirm-task="' + tid + '"][data-confirm-role=CUSTOMER]',
      );
      await clicked(customer, '[data-confirm-task="' + tid + '"][data-confirm-role=CUSTOMER]');
      await worker.locator("#reload-logistics").click();
      await worker.waitForSelector('[data-task="' + tid + '"] [data-transition=COMPLETED]');
      await clicked(worker, '[data-task="' + tid + '"] [data-transition=COMPLETED]');
    }
    console.log(
      "PASS browser coordinator scheduling, worker inspection/photo, both confirmations and two deliveries.",
    );
    await goto(customer, "/logistics.html?order=" + order);
    await customer.waitForSelector("#item-" + ids[0]);
    const request = formOp(item(customer, ids[0]), "requestReturn");
    await openForm(customer, request);
    await request.locator("[name=scheduledStart]").fill(local(new Date(+start + 86400000)));
    await request.locator("[name=scheduledEnd]").fill(local(new Date(+start + 90000000)));
    await submitted(customer, request);
    await admin.locator("#reload-logistics").click();
    await admin.waitForSelector("input[name=requestId]", { state: "attached" });
    const pickupPlan = item(admin, ids[0]).locator("form:has(input[name=requestId])");
    await openForm(admin, pickupPlan);
    await pickupPlan.locator("[name=employeeId]").selectOption(workerId);
    await submitted(admin, pickupPlan);
    await worker.locator("#reload-logistics").click();
    await worker.waitForFunction(
      (id) => document.querySelectorAll("#item-" + id + " [data-task]").length === 2,
      ids[0],
    );
    let pickup = item(worker, ids[0]).locator("[data-task]").last();
    const ptid = await pickup.getAttribute("data-task");
    await clicked(worker, '[data-task="' + ptid + '"] [data-transition=IN_PROGRESS]');
    const returnForm = formOp(worker.locator('[data-task="' + ptid + '"]'), "inspection");
    await returnForm.locator("[name=odometerKm]").fill("1100");
    await returnForm.locator("[name=fuelPercent]").fill("50");
    await returnForm.locator("[name=conditionNote]").fill("Có vết xước mới");
    await returnForm.locator("[name=accessoriesNote]").fill("Đủ chìa khóa và giấy tờ");
    await returnForm.locator("[name=damageNote]").fill("Xước nhẹ cản trước");
    await submitted(worker, returnForm);
    let photoForm = worker.locator('[data-task="' + ptid + '"] [data-photo-form]');
    await photoForm
      .locator("[name=photos]")
      .setInputFiles({ name: "return.png", mimeType: "image/png", buffer: png });
    await submitted(worker, photoForm);
    await goto(customer, "/logistics.html?order=" + order);
    await customer.waitForSelector(
      '[data-confirm-task="' + ptid + '"][data-confirm-role=CUSTOMER]',
    );
    await clicked(customer, '[data-confirm-task="' + ptid + '"][data-confirm-role=CUSTOMER]');
    await worker.locator("#reload-logistics").click();
    await worker.waitForSelector('[data-confirm-task="' + ptid + '"][data-confirm-role=EMPLOYEE]');
    await clicked(worker, '[data-confirm-task="' + ptid + '"][data-confirm-role=EMPLOYEE]');
    await clicked(worker, '[data-task="' + ptid + '"] [data-transition=RECEIVED]');
    let depotForm = formOp(worker.locator('[data-task="' + ptid + '"]'), "transition");
    await depotForm.locator("[name=depotCondition]").selectOption("NEEDS_INSPECTION");
    await submitted(worker, depotForm);
    await customer.locator("#reload-logistics").click();
    await customer.waitForFunction(() => document.body.innerText.includes("Đã về kho 1"));
    for (const width of [390, 768, 1440]) {
      await customer.setViewportSize({ width, height: 1000 });
      if (await customer.evaluate(() => document.documentElement.scrollWidth > innerWidth))
        throw Error("Horizontal overflow " + width);
      if (await customer.locator("#staff-link").isVisible())
        throw Error("Customer sees staff shortcut");
      await customer.screenshot({
        path: screenshotDir + "/customer-" + width + ".png",
        fullPage: true,
      });
    }
    await goto(admin, "/logistics.html?order=" + order);
    await admin.waitForSelector("[data-vehicle-ready]");
    await admin.setViewportSize({ width: 1440, height: 1000 });
    await admin.screenshot({ path: screenshotDir + "/coordinator-1440.png", fullPage: true });
    const data = await admin.evaluate(() => MiCar.api("logistics"));
    const p = data.orders.find((o) => o.order_id === order);
    if (p.returned_vehicles !== 1 || p.total_vehicles !== 2)
      throw Error("Partial return incorrectly completed");
    if (errors.length) throw Error(errors.join("\n"));
    console.log(
      "PASS browser early/partial return, before/after condition comparison, received/depot separation and responsive views.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
