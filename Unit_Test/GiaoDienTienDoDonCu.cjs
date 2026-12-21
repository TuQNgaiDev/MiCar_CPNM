// Read-only fixtures verify old orders without changing a database.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.MICAR_TEST_CHROME,
    headless: true,
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    let role = "admin",
      writes = 0;
    if (process.env.MICAR_TEST_TAILWIND)
      await page.route("https://cdn.tailwindcss.com/**", (r) =>
        r.fulfill({
          path: process.env.MICAR_TEST_TAILWIND,
          contentType: "application/javascript",
        }),
      );
    const base = {
      userId: "1",
      renterName: "Nguyễn Minh An",
      renterPhone: "0909123456",
      pickupDate: "2026-12-18",
      pickupTime: "08:00",
      returnDate: "2026-12-20",
      returnTime: "20:00",
      totalAmount: 2000000,
      historic: true,
      tasks: [],
      events: [
        {
          action: "staffUpdate:confirm",
          created_at: "2026-12-17T09:00:00+07:00",
        },
      ],
      returnRequests: [],
      vehicle: {
        name: "Toyota Innova Cross",
        images: ["/assets/car-placeholder.svg"],
        address: "Hà Nội",
      },
    };
    const rows = [
      { ...base, id: "old-ongoing", status: "ongoing" },
      {
        ...base,
        id: "old-delivering",
        status: "confirmed",
        deliveryStartedAt: "2026-12-18T07:00:00+07:00",
        vehicle: { ...base.vehicle, images: ["/missing-car.jpg"] },
      },
      {
        ...base,
        id: "old-completed",
        status: "completed",
        vehicle: { ...base.vehicle, images: [] },
        events: [
          ...base.events,
          {
            action: "staffUpdate:complete",
            created_at: "2026-12-20T20:10:00+07:00",
          },
        ],
      },
    ];
    await page.route("**/api/index.php?**", (r) => {
      if (r.request().method() !== "GET") writes++;
      const action = new URL(r.request().url()).searchParams.get("action");
      const payload =
        action === "bootstrap"
          ? {
              user: {
                id: "1",
                role,
                fullName: "Nguyễn Minh An",
                email: "test@example.com",
              },
              csrf: "test",
              catalog: {
                vehicles: [],
                cities: [],
                promos: [],
                faqs: [],
                reviews: [],
                site: {},
              },
            }
          : action === "bookings"
            ? { bookings: rows }
            : action === "adminData"
              ? {
                  vehicles: [],
                  users: [],
                  bookings: [],
                  payments: [],
                  promotions: [],
                  contacts: [],
                  reviews: [],
                }
              : { items: rows, depotVehicles: [] };
      return r.fulfill({ json: payload });
    });
    for (const path of ["manage.html", "my-bookings.html"]) {
      role = path === "manage.html" ? "admin" : "customer";
      await page.goto("http://127.0.0.1:8098/" + path, {
        waitUntil: "domcontentloaded",
      });
      await page.waitForSelector(".flow-car-thumb");
      if (path === "my-bookings.html")
        await page.waitForFunction(
          () =>
            getComputedStyle(document.querySelector("#site-header .w-6"))
              .width === "24px",
        );
      assert.equal(await page.locator(".flow-row").count(), 2);
      await page.waitForFunction(() =>
        [...document.querySelectorAll(".flow-car-thumb")].every(
          (i) => i.complete && i.naturalWidth > 0,
        ),
      );
      assert.equal(
        await page.locator(".flow-car-thumb[data-fallback]").count(),
        1,
      );
      for (const width of [390, 768, 1440]) {
        await page.setViewportSize({ width, height: 950 });
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          path + " overflow " + width,
        );
        if (width === 390)
          await page.screenshot({
            path: "/tmp/micar-" + path + "-mobile.png",
            fullPage: true,
          });
      }
      await page.screenshot({
        path: "/tmp/micar-" + path + "-thumbnails.png",
        fullPage: true,
      });
      await page.locator('[data-tab="done"]').click();
      await page.waitForFunction(
        () => document.querySelectorAll(".flow-row").length === 1,
      );
    }
    for (const path of ["manage.html", "booking-status.html"])
      for (const [id, current] of [
        ["old-ongoing", "Đang thuê"],
        ["old-delivering", "Đang giao"],
        ["old-completed", "Hoàn thành đơn"],
      ]) {
        role = path === "manage.html" ? "admin" : "customer";
        await page.goto("http://127.0.0.1:8098/" + path + "?id=" + id, {
          waitUntil: "domcontentloaded",
        });
        await page.waitForSelector(".flow-timeline");
        assert.equal(await page.locator(".flow-timeline li").count(), 7);
        assert.ok(
          (
            await page
              .locator('.flow-timeline [aria-current="step"]')
              .innerText()
          ).includes(current),
        );
        assert.ok(
          (await page.locator(".flow-timeline").innerText()).includes(
            "17/12/2026",
          ),
        );
        if (id === "old-ongoing")
          assert.equal(
            await page
              .locator(".flow-timeline li")
              .nth(4)
              .locator("small")
              .count(),
            0,
          );
        for (const width of [390, 768, 1440]) {
          await page.setViewportSize({ width, height: 950 });
          assert.ok(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
            path + " " + id + " overflow " + width,
          );
        }
      }
    role = "admin";
    await page.goto("http://127.0.0.1:8098/manage.html", {
      waitUntil: "domcontentloaded",
    });
    await page.waitForSelector("[data-select]");
    assert.deepEqual(
      await page.locator("#navigation .nav-label").allTextContents(),
      ["Đơn thuê", "Xe cho thuê", "Tài khoản", "Quản lý ưu đãi"],
    );
    await page.locator('#navigation a[href="manage.html#vehicles"]').click();
    await page.waitForSelector('[data-action="createVehicle"]');
    assert.equal(
      await page.locator('#navigation a[aria-current="page"]').innerText(),
      "Xe cho thuê",
    );
    await page.locator('#navigation a[href="manage.html#customers"]').click();
    await page.waitForFunction(
      () =>
        document.getElementById("title").textContent === "Quản lý tài khoản",
    );
    await page.locator('#navigation a[href="manage.html#bookings"]').click();
    await page.waitForSelector("[data-select]");
    await page.locator('[data-select="old-ongoing"]').click();
    await page.waitForSelector(".flow-timeline");
    assert.ok(page.url().includes("manage.html?id=old-ongoing#bookings"));
    await page.locator("[data-back]").click();
    await page.waitForSelector("[data-select]");
    await page.goto("http://127.0.0.1:8098/staff.html?id=old-ongoing", {
      waitUntil: "domcontentloaded",
    });
    await page.waitForURL("**/manage.html?id=old-ongoing#bookings");
    await page.waitForSelector(".flow-timeline");
    role = "staff";
    await page.goto("http://127.0.0.1:8098/manage.html#vehicles", {
      waitUntil: "domcontentloaded",
    });
    await page.waitForSelector("[data-select]");
    assert.equal(await page.locator("#navigation a").count(), 1);
    assert.equal(
      await page.locator("#navigation .nav-label").innerText(),
      "Công việc",
    );
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 950 });
      assert.ok(await page.locator("#navigation .nav-label").isVisible());
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    role = "customer";
    await page.goto("http://127.0.0.1:8098/manage.html", {
      waitUntil: "domcontentloaded",
    });
    await page.waitForSelector("#orders-workspace .flow-empty");
    assert.equal(await page.locator("[data-select]").count(), 0);
    console.log(
      "PASS single dashboard: orders/vehicles/accounts navigation, detail/back, old staff link redirect, employee menu, unauthorized customer and mobile labels.",
    );
    assert.equal(writes, 0);
    assert.deepEqual(errors, []);
    console.log(
      "PASS legacy ongoing/delivering/completed progress on customer + staff; recorded timestamps only; thumbnails + broken/missing fallback on both lists; 390/768/1440px; no mutations or JS errors.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
