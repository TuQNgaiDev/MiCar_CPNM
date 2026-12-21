const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
const BASE = process.env.MICAR_TEST_URL || "http://127.0.0.1:8098";
if (BASE !== "http://127.0.0.1:8098")
  throw Error("Use isolated test server only");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.MICAR_TEST_CHROME,
    headless: true,
  });
  try {
    const admin = await b.newPage(),
      owner = await b.newPage();
    const errors = [];
    for (const p of [admin, owner]) {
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
    const go = (p, path) =>
      p.goto(BASE + "/" + path, { waitUntil: "domcontentloaded" });
    const api = (p, action, data) =>
      p.evaluate(({ action, data }) => MiCar.api(action, data), {
        action,
        data,
      });
    await go(admin, "login.html?redirect=manage.html");
    await admin
      .locator("#login-id")
      .fill(process.env.MICAR_TEST_ADMIN_EMAIL || "admin@gmail.com");
    await admin
      .locator("#login-password")
      .fill(process.env.MICAR_TEST_ADMIN_PASSWORD || "12345678");
    await admin.locator("#login-form [type=submit]").click();
    await admin.waitForURL("**/manage.html");
    await admin.waitForSelector("[data-tab]");
    const stamp = Date.now(),
      code = "UI" + stamp;
    await admin.locator('#navigation a[href="manage.html#promotions"]').click();
    await admin.waitForSelector('[data-action=promotion][data-id=""]');
    await admin.locator('[data-action=promotion][data-id=""]').click();
    await admin.locator("[name=code]").fill(code);
    await admin.locator("[name=title]").fill("Ưu đãi cuối tuần");
    await admin
      .locator("[name=desc]")
      .fill("Giảm 10% tiền thuê, tối đa 200.000đ");
    await admin.locator("[name=validUntil]").fill("31/12/2069");
    await admin.locator("#dialog-content [type=submit]").click();
    await admin.waitForFunction(() => !document.querySelector("dialog").open);
    assert.ok(
      (await api(admin, "adminData")).promotions.some((p) => p.code === code),
    );
    const car = await admin.evaluate(async (stamp) => {
      const source = (await MiCar.api("bootstrap")).catalog.vehicles.find(
        (v) => (v.vehicleType || "car") === "car",
      );
      const { owner, reviews, ...data } = source;
      const id = "polish-ui-" + stamp;
      await MiCar.api("adminCreateVehicle", {
        ...data,
        id,
        name: "Toyota Corolla Cross 1.8V",
        pricePerDay: 200000,
        features: data.features.join(", "),
        ownerName: "Nguyễn Minh An",
      });
      return id;
    }, stamp);
    await go(owner, "register.html");
    await owner.waitForFunction(
      () => document.getElementById("register-form")?.dataset.ready === "true",
    );
    await owner.evaluate(
      (stamp) =>
        MiCar.register({
          fullName: "Nguyễn Minh An",
          email: "polish-ui" + stamp + "@example.com",
          phone: "07" + String(stamp).slice(-8),
          password: "PolishUIpass123",
        }),
      stamp,
    );
    await go(
      owner,
      "vehicle-detail.html?id=" + car + "&pickup=2068-06-01&return=2068-06-02&returnTime=08:00",
    );
    await owner.waitForSelector("#apply-promo");
    for (const width of [390, 1440]) {
      await owner.setViewportSize({ width, height: 1000 });
      assert.ok(await owner.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.ok(await owner.locator("#promo-code").isVisible());
    }
    await owner.locator("#promo-code").fill("INVALID-VOUCHER");
    await owner.locator("#apply-promo").click();
    await owner.waitForFunction(() => document.querySelector("#promo-feedback").classList.contains("text-red-600"));
    assert.ok(await owner.locator("#calc-discount-row").isHidden());
    await owner.locator("#promo-code").fill(code.toLowerCase());
    await owner.locator("#apply-promo").click();
    await owner.waitForFunction(() => document.getElementById("promo-feedback").textContent.includes("Đã áp dụng"));
    assert.equal(await owner.locator("#calc-total").innerText(), "180.000đ");
    await owner.locator("#proceed-booking-btn").click();
    await owner.waitForURL("**/booking.html?**");
    await owner.waitForFunction(() => document.getElementById("promo-feedback").textContent.includes("Đã áp dụng"));
    assert.equal(await owner.locator("#promo-code").inputValue(), code);
    assert.ok(new URL(owner.url()).searchParams.get("code") === code);
    console.log("PASS UI detail voucher visible on mobile/desktop, invalid rejection, server discount and automatic transfer to checkout.");
    assert.equal(await owner.locator("#renter-gplx,#renter-cccd").count(), 0);
    assert.ok(
      await owner.locator('a[href="policies.html"][target="_blank"]').count(),
    );
    await owner.locator("#promo-code").fill(code);
    await owner.locator("#apply-promo").click();
    await owner.waitForFunction(() =>
      document
        .getElementById("promo-feedback")
        .textContent.includes("Đã áp dụng"),
    );
    assert.ok(
      (await owner.locator("#order-summary").innerText()).includes("180.000"),
    );
    // Applying/clearing repeatedly must never post the cached quote object as input.
    await owner.locator("#promo-code").fill("");
    await owner.locator("#apply-promo").click();
    await owner.waitForFunction(() =>
      document.getElementById("promo-feedback").textContent.includes("Đã bỏ"),
    );
    await owner.locator("#promo-code").fill(code);
    await owner.locator("#apply-promo").click();
    await owner.waitForFunction(() =>
      document
        .getElementById("promo-feedback")
        .textContent.includes("Đã áp dụng"),
    );
    await api(admin, "adminVehicle", {
      id: car,
      name: "Toyota Corolla Cross 1.8V",
      pricePerDay: 220000,
      deliveryFee: 0,
    });
    await owner.locator("#agree-terms").check();
    const count = (await api(owner, "bookings")).bookings.length;
    await owner.locator("#booking-form [type=submit]").click();
    await owner.waitForFunction(() =>
      document.body.innerText.includes("Báo giá đã thay đổi"),
    );
    assert.equal((await api(owner, "bookings")).bookings.length, count);
    await owner.locator("#booking-form [type=submit]").click();
    await owner.waitForSelector("#success-view:not(.hidden)");
    const order = (await api(owner, "bookings")).bookings[0];
    assert.equal(order.totalAmount, 198000);
    assert.equal(order.discountAmount, 22000);
    await api(owner, "cancelBooking", {
      id: order.id,
      reason: "Tạm ngừng khai thác để bảo dưỡng",
    });
    console.log(
      "PASS UI admin promotion create/description, apply/clear/reapply, stale-price consent, correct booking discount, no GPLX inputs and readable policies.",
    );
    await go(admin, "manage.html#promotions");
    await admin.waitForSelector(
      '[data-action=promotion][data-id="' + code + '"]',
    );
    await admin
      .locator('[data-action=promotion][data-id="' + code + '"]')
      .click();
    await admin.locator("[name=active]").selectOption("false");
    await admin.locator("#dialog-content [type=submit]").click();
    await admin.waitForFunction(() => !document.querySelector("dialog").open);
    assert.ok(
      !(await api(owner, "bootstrap")).catalog.promos.some(
        (p) => p.code === code,
      ),
    );
    const original = await api(owner, "bootstrap");
    const vehicles = Array.from({ length: 140 }, (_, i) => ({
      ...original.catalog.vehicles[0],
      id: "mock-car-" + i,
      name: "Toyota Vios " + i,
    }));
    await owner.route("**/api/index.php?action=bootstrap", (r) =>
      r.fulfill({
        json: {
          ...original,
          catalog: { ...original.catalog, vehicles, promos: [] },
        },
      }),
    );
    await go(owner, "index.html");
    await owner.waitForSelector("#hero-search-form");
    await owner.waitForFunction(
      () => document.getElementById("promo-list").closest("section").hidden,
    );
    assert.equal(await owner.locator('a[href*="topic=partner"]').count(), 0);
    assert.ok(await owner.locator("#guide").count());
    assert.ok(
      !(await owner.locator("main").innerText()).includes("bảo hiểm mở rộng"),
    );
    await owner.setViewportSize({width:1440,height:950});await owner.screenshot({path:'/tmp/micar-polish-home-1440.png',fullPage:true});
    await owner.setViewportSize({width:390,height:844});await owner.screenshot({path:'/tmp/micar-polish-home-390.png',fullPage:true});
    await go(owner, "vehicles.html");
    await owner.waitForSelector("#pagination button");
    for (const width of [320, 390, 768, 1440]) {
      await owner.setViewportSize({ width, height: 950 });
      assert.ok(
        await owner.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      assert.ok((await owner.locator("#pagination button").count()) <= 7);
      const widths = await owner
        .locator("#pagination button")
        .evaluateAll((nodes) =>
          nodes.map((n) => n.getBoundingClientRect().width),
        );
      assert.ok(widths.every((w) => w >= 35));
    }
    await owner.locator('#pagination [data-page="16"]').click();
    await owner.waitForFunction(
      () =>
        document.querySelector("#pagination [aria-current=page]")
          ?.textContent === "16",
    );
    assert.ok(await owner.locator('#pagination [data-page="15"]').count());
    await owner.unroute("**/api/index.php?action=bootstrap");
    await go(owner, "policies.html");
    await owner.waitForSelector("#site-header header");
    assert.ok((await owner.locator("main").innerText()).includes("200.000đ"));
    assert.ok(
      (await owner.locator("main").innerText()).includes("bỏ phần phút lẻ"),
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS UI promotion deactivate, empty promotions hidden, original home structure, valid guide/policy, mobile pagination minimum target size and last/previous page.",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
