// Real button/form regressions. Isolated local database only.
const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
const BASE = process.env.MICAR_TEST_URL || "http://127.0.0.1:8098";
if (BASE !== "http://127.0.0.1:8098")
  throw Error("Isolated local test server only");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.MICAR_TEST_CHROME,
    headless: true,
  });
  const admin = await b.newPage(),
    customer = await b.newPage();
  const errors = [];
  try {
    for (const p of [admin, customer]) {
      p.on("pageerror", (e) => errors.push(e.message));
      if (process.env.MICAR_TEST_TAILWIND)
        await p.route("https://cdn.tailwindcss.com/**", (r) =>
          r.fulfill({
            path: process.env.MICAR_TEST_TAILWIND,
            contentType: "application/javascript",
          }),
        );
    }
    let accept = true;
    admin.on("dialog", (d) => (accept ? d.accept() : d.dismiss()));
    const go = (p, path) =>
      p.goto(BASE + "/" + path, { waitUntil: "domcontentloaded" });
    const api = (p, action, data) =>
      p.evaluate(({ action, data }) => MiCar.api(action, data), {
        action,
        data,
      });
    const duplicateSubmit = (f) =>
      f.evaluate((el) => {
        el.requestSubmit();
        el.requestSubmit();
      });
    await go(admin, "login.html?redirect=manage.html");
    await admin
      .locator("#login-id")
      .fill(process.env.MICAR_TEST_ADMIN_EMAIL || "admin@gmail.com");
    const adminPassword = process.env.MICAR_TEST_ADMIN_PASSWORD || "12345678";
    await admin.locator("#login-password").fill(adminPassword);
    await admin.route("**/api/index.php?action=login", (r) => r.abort());
    await admin.locator("#login-form [type=submit]").click();
    await admin.waitForFunction(() =>
      document
        .querySelector("#login-error")
        .textContent.includes("Không kết nối"),
    );
    assert.ok(await admin.locator("#login-form [type=submit]").isEnabled());
    await admin.unroute("**/api/index.php?action=login");
    let logins = 0;
    admin.on("request", (r) => {
      if (r.url().endsWith("action=login")) logins++;
    });
    await duplicateSubmit(admin.locator("#login-form"));
    await admin.waitForURL("**/manage.html");
    assert.equal(logins, 1);
    await go(customer, "register.html");
    await customer.waitForFunction(
      () => document.querySelector("#register-form")?.dataset.ready === "true",
    );
    const stamp = Date.now(),
      password = "AccountActions123",
      email = "actions" + stamp + "@example.com";
    await customer.locator("#reg-name").fill("Account action test");
    await customer.locator("#reg-email").fill(email);
    await customer.locator("#reg-phone").fill("07" + String(stamp).slice(-8));
    await customer.locator("#reg-pw").fill(password);
    await customer.locator("#reg-pw2").fill(password);
    await customer.locator("#reg-terms").check();
  let registrations = 0;
    customer.on("request", (r) => {
      if (r.url().endsWith("action=register")) registrations++;
    });
    await duplicateSubmit(customer.locator("#register-form"));
    await customer.waitForURL("**/profile.html");
    await customer.waitForSelector("#info-form");
    assert.equal(registrations, 1);
    const id = await customer.evaluate(() => MiCar.getCurrentUser().id);
    console.log(
      "PASS login offline feedback/retry and single login/registration request on repeated submit.",
    );
    const open = async (uid) => {
      await go(admin, "manage.html?testOpen=" + Date.now() + "#customers");
      await admin
        .locator('[data-action=customer][data-id="' + uid + '"]')
        .click();
      await admin.waitForSelector("#account-role");
    };
    await open(id);
    assert.equal(await admin.locator('a[href*="action=documents"]').count(), 0);
    assert.equal(await admin.locator("#account-verification").count(), 0);
    assert.ok(await admin.locator("#account-role button").isDisabled());
    for (const width of [390, 768, 1440]) {
      await admin.setViewportSize({ width, height: 1000 });
      assert.ok(
        await admin.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await admin.screenshot({
        path: "/tmp/micar-account-modal-" + width + ".png",
      });
    }
    const self = await admin.evaluate(() => MiCar.getCurrentUser().id);
    await admin.locator("#close-dialog").click();
    await open(self);
    assert.ok(await admin.locator("#account-role select").isDisabled());
    assert.equal(await admin.locator("#account-password").count(), 0);
    await admin.locator("#close-dialog").click();
    console.log(
      "PASS account empty documents have no broken links/verification, self role/password actions unavailable and modal responsive.",
    );
    await open(id);
    await admin.locator("#account-role select").selectOption("staff");
    accept = false;
    await admin.locator("#account-role button").click();
    assert.ok(await admin.locator("#detail").evaluate((el) => el.open));
    assert.equal(
      (await api(admin, "adminData")).users.find((u) => String(u.id) === id)
        .role,
      "customer",
    );
    accept = true;
    await admin.route("**/api/index.php?action=adminRole", (r) => r.abort());
    await admin.locator("#account-role button").click();
    await admin.waitForSelector("#account-role [data-dialog-error]");
    assert.ok(
      (
        await admin.locator("#account-role [data-dialog-error]").innerText()
      ).includes("Không kết nối"),
    );
    assert.equal(
      await admin.locator("#account-role select").inputValue(),
      "staff",
    );
    await admin.unroute("**/api/index.php?action=adminRole");
    let rolePosts = 0;
    admin.on("request", (r) => {
      if (r.url().endsWith("action=adminRole") && r.method() === "POST")
        rolePosts++;
    });
    await duplicateSubmit(admin.locator("#account-role"));
    await admin.waitForFunction(() => !document.querySelector("#detail").open);
    assert.equal(rolePosts, 1);
    assert.equal(
      (await api(admin, "adminData")).users.find((u) => String(u.id) === id)
        .role,
      "staff",
    );
    console.log(
      "PASS account cancel preserves role, network error is next to action, retry works and duplicate submits send one request.",
    );
    await open(id);
    const pf = admin.locator("#account-password");
    await pf.locator("[name=currentAdminPassword]").fill("wrong-password");
    await pf.locator("[name=newPassword]").fill("NewAccountPass123");
    await pf.locator("[type=submit]").click();
    await admin.waitForSelector("#account-password [data-dialog-error]");
    assert.ok(
      (await pf.locator("[data-dialog-error]").innerText()).includes(
        "không đúng",
      ),
    );
    assert.ok(await pf.locator("[type=submit]").isEnabled());
    await pf.locator("[name=currentAdminPassword]").fill(adminPassword);
    await duplicateSubmit(pf);
    await admin.waitForFunction(() => !document.querySelector("#detail").open);
    assert.equal((await api(customer, "bootstrap")).user, null);
    const login = await customer.evaluate(
      ({ email }) => MiCar.login(email, "NewAccountPass123"),
      { email },
    );
    assert.ok(login.ok);
    await open(id);
    await admin.locator("#account-role select").selectOption("customer");
    await admin.locator("#account-role button").click();
    await admin.waitForFunction(() => !document.querySelector("#detail").open);
    await api(customer, "updateProfile", {
      cccd: "123456789012",
      licenseNumber: "123456789012",
    });
    await customer.evaluate(async () => {
      const bytes = Uint8Array.from(
        atob(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1sAAAAASUVORK5CYII=",
        ),
        (c) => c.charCodeAt(0),
      );
      for (const kind of ["identity", "license"])
        await MiCar.uploadDocument(
          kind,
          new File([bytes], "evidence.png", { type: "image/png" }),
        );
    });
    const evidence = (await api(admin, "adminData")).users.find(
      (u) => String(u.id) === id,
    );
    assert.equal(evidence.hasIdentityDocument, true, JSON.stringify(evidence));
    assert.equal(evidence.hasLicenseDocument, true);
    await open(id);
    assert.equal(await admin.locator('a[href*="action=documents"]').count(), 2);
    assert.ok(
      !(await admin
        .locator("#account-verification [name=note]")
        .getAttribute("required")),
    );
    await admin
      .locator("#account-verification [name=status]")
      .selectOption("verified");
    await admin.locator("#account-verification [type=submit]").click();
    await admin.waitForFunction(() => !document.querySelector("#detail").open);
    const data = await api(admin, "adminData");
    let profile = data.users.find((u) => String(u.id) === id).profile;
    if (typeof profile === "string") profile = JSON.parse(profile);
    assert.equal(profile.licenseVerified, true);
    console.log(
      "PASS password wrong-admin error/retry, new login, previous session revoked, valid evidence links and verification with optional blank note.",
    );
    await go(customer, "profile.html");
    await customer.waitForSelector("#info-form");
    await customer.route("**/api/index.php?action=updateProfile", (r) =>
      r.abort(),
    );
    await customer.locator("#info-form [type=submit]").click();
    await customer.waitForFunction(() =>
      document
        .querySelector("#info-error")
        .textContent.includes("Không kết nối"),
    );
    assert.ok(await customer.locator("#info-form [type=submit]").isEnabled());
    await customer.unroute("**/api/index.php?action=updateProfile");
    let profiles = 0;
    customer.on("request", (r) => {
      if (r.url().endsWith("action=updateProfile") && r.method() === "POST")
        profiles++;
    });
    await customer.locator("#pf-name").fill("Updated test");
    await duplicateSubmit(customer.locator("#info-form"));
    await customer.waitForFunction(() =>
      document.body.innerText.includes("Đã lưu thông tin cá nhân"),
    );
    assert.equal(profiles, 1);
    await go(customer, "profile.html?tab=password");
    await customer.locator("#cur-pw").fill("NewAccountPass123");
    await customer.locator("#new-pw").fill("FinalAccountPass123");
    await customer.locator("#new-pw2").fill("FinalAccountPass123");
    let pwPosts = 0;
    customer.on("request", (r) => {
      if (r.url().endsWith("action=changePassword") && r.method() === "POST")
        pwPosts++;
    });
    await duplicateSubmit(customer.locator("#pw-form"));
    await customer.waitForFunction(() =>
      document.body.innerText.includes("Đã đổi mật khẩu thành công"),
    );
    assert.equal(pwPosts, 1);
    assert.deepEqual(errors, []);
    console.log(
      "PASS customer profile inline offline feedback/retry and profile/password duplicate-submit guards; no JS errors.",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
