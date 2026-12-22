const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  { execFileSync } = require("node:child_process");
const BASE = "http://127.0.0.1:8098";
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.MICAR_TEST_CHROME,
    headless: true,
  });
  const [admin, owner, staff] = await Promise.all([
    b.newPage({ timezoneId: "UTC" }),
    b.newPage({ timezoneId: "UTC" }),
    b.newPage({ timezoneId: "UTC" }),
  ]);
  const errors = [];
  try {
    for (const p of [admin, owner, staff]) {
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("dialog", (d) => d.accept());
      if (process.env.MICAR_TEST_TAILWIND)
        await p.route("https://cdn.tailwindcss.com/**", (r) =>
          r.fulfill({
            path: process.env.MICAR_TEST_TAILWIND,
            contentType: "application/javascript",
          }),
        );
    }
    const go = (p, path) => p.goto(BASE + "/" + path, { waitUntil: "domcontentloaded" }),
      api = (p, action, data) =>
        p.evaluate(({ action, data }) => MiCar.api(action, data), {
          action,
          data,
        }),
      stamp = Date.now();
    await go(admin, "login.html");
    await admin.waitForFunction(
      () => document.querySelector("#login-form")?.dataset.ready === "true",
    );
    assert.ok(
      (
        await admin.evaluate(({ email, password }) => MiCar.login(email, password), {
          email: process.env.MICAR_TEST_ADMIN_EMAIL || "admin@gmail.com",
          password: process.env.MICAR_TEST_ADMIN_PASSWORD || "12345678",
        })
      ).ok,
    );
    async function register(p, name, n) {
      await go(p, "register.html");
      await p.waitForFunction(
        () => document.querySelector("#register-form")?.dataset.ready === "true",
      );
      const r = await p.evaluate(
        ({ name, n, stamp }) =>
          MiCar.register({
            email: name + stamp + "@example.com",
            phone: "09" + String(stamp).slice(-7) + n,
            fullName:
              {
                admin: "Trần Quốc Huy",
                staff: "Lê Hoàng Nam",
                worker: "Lê Hoàng Nam",
                owner: "Nguyễn Minh An",
                customer: "Nguyễn Minh An",
                outsider: "Phạm Quang Minh",
              }[name] || "Nguyễn Minh An",
            password: "PolicyBrowser123",
          }),
        { name, n, stamp },
      );
      assert.ok(r.ok, r.message);
      return r.user.id;
    }
    await register(owner, "owner", 1);
    const wid = await register(staff, "staff", 2);
    await api(admin, "adminRole", { id: wid, role: "staff" });
    const car = await admin.evaluate(async (stamp) => {
      const list = (await MiCar.api("bootstrap")).catalog.vehicles,
        s = list.find((v) => v.id === "vios-2023") || list[0],
        { owner, reviews, ...data } = s,
        id = "policy-browser-" + stamp;
      await MiCar.api("adminCreateVehicle", {
        ...data,
        id,
        vehicleType: "car",
        name: "Toyota Veloz Cross CVT",
        pricePerDay: 500000,
        deliveryFee: 0,
        delivery: true,
        active: true,
        features: data.features.join(", "),
        ownerName: "Nguyễn Minh An",
      });
      return id;
    }, stamp);
    await go(
      owner,
      "vehicle-detail.html?id=" +
        car +
        "&pickup=2089-01-01&return=2089-01-02&pickupTime=08:00&returnTime=10:00",
    );
    await owner.waitForFunction(
      () =>
        document.querySelector("#proceed-booking-btn") &&
        !document.querySelector("#proceed-booking-btn").disabled,
    );
    assert.equal(await owner.locator("#calc-total").innerText(), "541.667đ");
    for (const id of ["bk-pickup-time", "bk-return-time"]) {
      assert.deepEqual(
        await owner.locator("#" + id + " option").allTextContents(),
        Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0") + ":00"),
      );
    }
    assert.ok((await owner.locator("#calc-days-label").innerText()).includes("1 ngày + 2 giờ"));
    await owner.locator("[name=deliveryMode][value=delivery]").check();
    await owner.locator("#bk-return-time").selectOption("22:00");
    await owner.waitForFunction(() =>
      document.querySelector("#availability-feedback").textContent.includes("22:00"),
    );
    assert.ok(await owner.locator("#proceed-booking-btn").isDisabled());
    await owner.locator("#bk-return-time").selectOption("20:00");
    await owner.waitForFunction(() => !document.querySelector("#proceed-booking-btn").disabled);
    await owner.locator("[name=deliveryMode][value=pickup]").check();
    await owner.locator("#bk-return-time").selectOption("10:00");
    await owner.waitForFunction(
      () =>
        document.querySelector("#calc-total").textContent === "541.667đ" &&
        !document.querySelector("#proceed-booking-btn").disabled,
    );
    await owner.locator("#proceed-booking-btn").click();
    await owner.waitForURL("**/booking.html?**");
    await owner.waitForFunction(() =>
      document.querySelector("#order-summary")?.textContent.includes("Tóm tắt đơn thuê"),
    );
    assert.ok((await owner.locator("#order-summary").innerText()).includes("1 ngày + 2 giờ"));
    assert.ok((await owner.locator("#order-summary").innerText()).includes("541.667"));
    await owner.locator("#agree-terms").check();
    await owner.locator("#booking-form [type=submit]").click();
    await owner.waitForSelector("[data-report-payment]");
    await owner.locator("[data-report-payment]").click();
    await owner.waitForURL("**/booking-status.html?**");
    const bid = (await api(owner, "bookings")).bookings[0].id,
      get = async () => (await api(admin, "deliveryFlow")).items.find((i) => i.id === bid);
    let task = (await get()).tasks[0].id;
    await api(admin, "deliveryFlow", {
      operation: "assign",
      taskId: task,
      employeeId: wid,
    });
    const clock = (id) =>
      execFileSync("python3", ["Unit_Test/HoTroThietLapThoiGian.py", String(id)]);
    const click = async (p, op) => {
      const e = await p
        .locator("[data-flow-op=" + op + "]")
        .first()
        .elementHandle();
      await p
        .locator("[data-flow-op=" + op + "]")
        .first()
        .click();
      await p.waitForFunction((e) => !e.isConnected, e);
    };
    async function inspect(fuel) {
      const f = staff.locator("[data-report]");
      await f.locator("[name=odometerKm]").fill("100");
      await f.locator("[name=fuelPercent]").fill(String(fuel));
      await f.locator("[name=conditionNote]").fill("Bình thường");
      await f.locator("[name=accessoriesNote]").fill("Đủ");
      await f.locator("[name=damageNote]").fill("Không có");
      await f.locator("[name=photos]").setInputFiles({
        name: "car.png",
        mimeType: "image/png",
        buffer: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1sAAAAASUVORK5CYII=",
          "base64",
        ),
      });
      if (await f.locator("[name=condition]").count())
        await f.locator("[name=condition]").selectOption("READY");
      const e = await f.elementHandle();
      await f.locator("[type=submit]").click();
      await staff.waitForFunction((e) => !e.isConnected, e);
    }
    clock(task);
    await go(staff, "manage.html?id=" + bid);
    await staff.waitForSelector("[data-flow-op=start]");
    await click(staff, "start");
    await inspect(80);
    await go(owner, "booking-status.html?id=" + bid);
    await owner.waitForSelector("[data-flow-op=customerConfirm]");
    await click(owner, "customerConfirm");
    await api(admin, "deliveryFlow", {
      operation: "planReturn",
      bookingId: bid,
    });
    task = (await get()).tasks.at(-1).id;
    await api(admin, "deliveryFlow", {
      operation: "assign",
      taskId: task,
      employeeId: wid,
    });
    clock(task);
    await go(staff, "manage.html?id=" + bid);
    await staff.waitForSelector("[data-flow-op=start]");
    await click(staff, "start");
    await inspect(40);
    await go(owner, "booking-status.html?id=" + bid);
    await owner.waitForSelector("[data-flow-op=customerConfirm]");
    assert.ok((await owner.locator("#flow-root").innerText()).includes("40 điểm % · 800.000đ"));
    await click(owner, "customerConfirm");
    const data = await get();
    assert.equal(data.feeAssessment.fuelFee, 800000);
    assert.equal(data.financialSummary.remaining, 1179167);
    await api(admin, "deliveryFlow", {
      operation: "balance",
      bookingId: bid,
      expectedAmount: 1179167,
    });
    assert.equal((await get()).status, "completed");
    await go(owner, "booking-summary.html?id=" + bid);
    await owner.waitForSelector("#print-summary:not([disabled])");
    assert.ok((await owner.locator("#summary-root").innerText()).includes("40 điểm % · 800.000đ"));
    for (const width of [390, 1440]) {
      await owner.setViewportSize({ width, height: 1000 });
      assert.ok(await owner.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    const bike = await admin.evaluate(async (stamp) => {
      const source = (await MiCar.api("bootstrap")).catalog.vehicles.find(
        (v) => (v.vehicleType || "car") === "car",
      );
      const { owner, reviews, ...fields } = source;
      const id = "hourly-bike-" + stamp;
      await MiCar.api("adminCreateVehicle", {
        ...fields,
        id,
        name: "Honda Vision Tiêu chuẩn",
        brand: "Honda",
        vehicleType: "motorbike",
        bodyType: "Xe tay ga",
        transmission: "Tay ga",
        seats: 2,
        pricePerDay: 150000,
        deliveryFee: 0,
        features: fields.features.join(", "),
        ownerName: "MiCar Hà Nội",
      });
      return id;
    }, stamp);
    await go(
      owner,
      "vehicle-detail.html?id=" +
        bike +
        "&pickup=2089-02-01&return=2089-02-03&pickupTime=08:00&returnTime=20:00",
    );
    await owner.waitForFunction(
      () => document.querySelector("#calc-total")?.textContent === "375.000đ",
    );
    assert.ok((await owner.locator("#calc-days-label").innerText()).includes("2 ngày + 12 giờ"));
    assert.equal(
      await owner.evaluate(
        () => MiCar.rentalDuration("2089-02-01", "2089-02-03", "08:00", "20:00", 150000).subtotal,
      ),
      375000,
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS UI 26h quote/checkout=1 day+2h at daily price/24, night delivery blocked, store flow v2, 80-to-40 fuel charge 800k, customer approval, ledger settlement and printable summary at 390/1440.",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
