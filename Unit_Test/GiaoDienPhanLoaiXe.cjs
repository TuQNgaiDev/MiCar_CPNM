const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("fs");
(async () => {
  const ids = JSON.parse(fs.readFileSync("/tmp/micar-vehicle-types.json"));
  const browser = await chromium.launch({
    executablePath: process.env.MICAR_TEST_CHROME,
    headless: true,
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    if (process.env.MICAR_TEST_TAILWIND)
      await page.route("https://cdn.tailwindcss.com/**", (r) =>
        r.fulfill({ path: process.env.MICAR_TEST_TAILWIND, contentType: "application/javascript" }),
      );
    const go = (path) =>
      page.goto("http://127.0.0.1:8098/" + path, { waitUntil: "domcontentloaded" });
    await go("login.html?redirect=manage.html");
    await page.locator("#login-id").fill(process.env.MICAR_TEST_ADMIN_EMAIL || "admin@gmail.com");
    await page.locator("#login-password").fill(process.env.MICAR_TEST_ADMIN_PASSWORD || "12345678");
    await page.locator("#login-form [type=submit]").click();
    await page.waitForURL("**/manage.html");
    await go("manage.html#vehicles");
    await page.waitForSelector("#vehicle-kind");
    await page.locator("#vehicle-kind").selectOption("motorbike");
    await page.waitForFunction(() =>
      [...document.querySelectorAll("#content tbody tr")].every((r) =>
        r.textContent.includes("Xe máy"),
      ),
    );
    await page.locator('[data-action=vehicle][data-id="' + ids.bike + '"]').click();
    await page.waitForSelector("dialog[open]");
    assert.equal(await page.locator("[name=vehicleType]").inputValue(), "motorbike");
    assert.equal(await page.locator("[name=bodyType]").inputValue(), "Xe tay ga");
    assert.equal(await page.locator("[name=transmission]").inputValue(), "Tay ga");
    await page.locator("[name=vehicleType]").selectOption("car");
    assert.equal(await page.locator("[name=seats]").inputValue(), "5");
    await page.locator("[name=vehicleType]").selectOption("motorbike");
    assert.equal(await page.locator("[name=seats]").inputValue(), "2");
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await page.screenshot({ path: "/tmp/micar-motorcycle-form.png", fullPage: true });
    await page.locator("[name=name]").fill("Honda Vision Tiêu chuẩn");
    await page.locator("#dialog-content [type=submit]").click();
    await page.waitForFunction(() => !document.querySelector("dialog").open);
    await go("vehicles.html?vehicleType=motorbike");
    await page.waitForSelector("#vehicles-grid h3");
    assert.equal(await page.locator("#filter-vehicle-type").inputValue(), "motorbike");
    assert.ok(
      (await page.locator("#vehicles-grid").innerText()).includes("Honda Vision Tiêu chuẩn"),
    );
    assert.ok(!(await page.locator("#vehicles-grid").innerText()).includes("Toyota Vios 1.5G"));
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await page.screenshot({ path: "/tmp/micar-motorcycle-filter.png", fullPage: true });
    await page.locator("#filter-vehicle-type").selectOption("car");
    await page.waitForFunction(
      () =>
        !document.getElementById("vehicles-grid").textContent.includes("Honda Vision Tiêu chuẩn"),
    );
    await go("vehicle-detail.html?id=" + ids.bike);
    await page.waitForSelector("#proceed-booking-btn");
    assert.ok((await page.locator("main").innerText()).includes("Xe máy · Tay ga"));
    assert.deepEqual(errors, []);
    console.log(
      "PASS motorcycle edit/type-dependent fields, admin category filter, public type/deep link/filter and motorcycle detail; 390/768/1440px, no JS errors.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
