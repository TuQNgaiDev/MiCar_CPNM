const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({
    ...(process.env.MICAR_TEST_CHROME ? { executablePath: process.env.MICAR_TEST_CHROME } : {}),
    headless: true,
  });
  try {
    const p = await b.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route("**/api/index.php?action=bootstrap", async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      const source = data.catalog.vehicles[0];
      data.catalog.vehicles = Array.from({ length: 12 }, (_, i) => ({
        ...source,
        id: "home-" + i,
        name: "Toyota Vios " + i,
        vehicleType: i % 2 ? "motorbike" : "car",
        isRented: i === 10,
      }));
      await route.fulfill({ response, json: data });
    });
    await p.goto("http://127.0.0.1:8098/index.html", { waitUntil: "domcontentloaded" });
    await p.waitForFunction(
      () => document.querySelectorAll("#featured-cars article").length === 12,
    );
    if (!(await p.locator("#featured-cars").innerText()).includes("Đang cho thuê"))
      throw Error("Rented car hidden");
    for (const kind of ["car", "motorbike"]) {
      await p.locator("[data-home-type=" + kind + "]").click();
      if ((await p.locator("#featured-cars article").count()) !== 6)
        throw Error("Home type filter " + kind);
      if (
        (await p.locator("[data-home-type=" + kind + "]").getAttribute("aria-pressed")) !== "true"
      )
        throw Error("Filter state");
    }
    await p.locator("[data-home-type=all]").click();
    if ((await p.locator("#featured-cars article").count()) !== 12) throw Error("Home reset");
    await p.unroute("**/api/index.php?action=bootstrap");
    console.log("PASS home catalog >8 cars, rented badge, car/motorbike/all filters.");
    for (const path of ["index.html", "vehicles.html", "login.html", "register.html"]) {
      await p.goto("http://127.0.0.1:8098/" + path, { waitUntil: "domcontentloaded" });
      await p.waitForSelector("#site-header header");
      for (const width of [390, 768, 1440]) {
        await p.setViewportSize({ width, height: 900 });
        await p.waitForTimeout(100);
        if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth))
          throw Error(path + " overflow " + width);
      }
      if (await p.locator('#site-header a[href="logistics.html"]').count()) throw Error("Old menu");
    }
    await p.goto("http://127.0.0.1:8098/vehicle-detail.html?id=vios-2023");
    await p.waitForSelector("#proceed-booking-btn");
    if (await p.locator("#review-form,#apply-promo-btn").count())
      throw Error("Unrelated vehicle detail forms");
    await p.goto("http://127.0.0.1:8098/login.html?redirect=manage.html");
    await p.locator("#login-id").fill(process.env.MICAR_TEST_ADMIN_EMAIL || "admin@gmail.com");
    await p.locator("#login-password").fill(process.env.MICAR_TEST_ADMIN_PASSWORD || "12345678");
    await p.locator("#login-form [type=submit]").click();
    await p.waitForURL("**/manage.html");
    await p.waitForSelector("[data-tab]");
    await p.goto("http://127.0.0.1:8098/manage.html");
    await p.waitForSelector("#navigation a");
    const links = await p.locator("#navigation a").allTextContents();
    const sections = await p
      .locator("#navigation a")
      .evaluateAll((nodes) => nodes.map((a) => new URL(a.href).hash).sort());
    if (
      JSON.stringify(sections) !==
      JSON.stringify(["#bookings", "#customers", "#promotions", "#vehicles"])
    )
      throw Error("Dashboard sections differ: " + sections);
    if (links.some((s) => /khuyến|đánh giá|hỗ trợ|nội dung|giao nhận/i.test(s)))
      throw Error("Unrelated admin menu " + links);
    await p.goto("http://127.0.0.1:8098/profile.html");
    await p.waitForSelector("#info-form");
    if (await p.locator('a[href*="tab=license"]').count()) throw Error("Unrelated documents tab");
    await p.goto("http://127.0.0.1:8098/logistics.html");
    await p.waitForURL("**/manage.html");
    if (errors.length) throw Error(errors.join("\n"));
    console.log(
      "PASS guest shells 390/768/1440px, unified dashboard orders/vehicles/accounts/promotions, profile, and old-route redirects.",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
