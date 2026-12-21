const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  { execFileSync } = require("node:child_process");
const BASE = process.env.MICAR_TEST_URL || "http://127.0.0.1:8098";
if (BASE !== "http://127.0.0.1:8098") throw Error("Local isolated tests only");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.MICAR_TEST_CHROME,
    headless: true,
  });
  const [admin, owner, worker, outsider] = await Promise.all(
    Array.from({ length: 4 }, () => browser.newPage()),
  );
  const errors = [];
  try {
    for (const p of [admin, owner, worker, outsider]) {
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
        p.goto(BASE + "/" + path, { waitUntil: "domcontentloaded" }),
      api = (p, action, data) =>
        p.evaluate(({ action, data }) => MiCar.api(action, data), {
          action,
          data,
        });
    async function login(p, email, password, redirect = "") {
      await go(
        p,
        "login.html" +
          (redirect ? "?redirect=" + encodeURIComponent(redirect) : ""),
      );
      await p.waitForFunction(
        () => document.querySelector("#login-form")?.dataset.ready === "true",
      );
      await p.locator("#login-id").fill(email);
      await p.locator("#login-password").fill(password);
      await p.locator("#login-form [type=submit]").click();
    }
    await login(
      admin,
      process.env.MICAR_TEST_ADMIN_EMAIL || "admin@gmail.com",
      process.env.MICAR_TEST_ADMIN_PASSWORD || "12345678",
      "index.html",
    );
    await admin.waitForURL("**/manage.html");
    const stamp = Date.now(),
      pass = "BasicBrowser123";
    async function user(p, label) {
      await go(p, "register.html");
      await p.waitForFunction(
        () =>
          document.querySelector("#register-form")?.dataset.ready === "true",
      );
      const email = label + stamp + "@example.com",
        phone =
          "07" +
          String(stamp).slice(-7) +
          String(["owner", "worker", "outsider"].indexOf(label) + 1);
      const r = await p.evaluate(
        ({ email, phone, label, pass }) =>
          MiCar.register({
            email,
            phone,
            fullName: (({admin:'Trần Quốc Huy',staff:'Lê Hoàng Nam',worker:'Lê Hoàng Nam',owner:'Nguyễn Minh An',customer:'Nguyễn Minh An',outsider:'Phạm Quang Minh'})[label] || 'Nguyễn Minh An'),
            password: pass,
          }),
        { email, phone, label, pass },
      );
      assert.ok(r.ok, r.message);
      return { ...r.user, password: pass };
    }
    const customer = await user(owner, "owner"),
      staff = await user(worker, "worker");
    await api(admin, "adminRole", { id: staff.id, role: "staff" });
    await api(worker, "logout", {});
    await login(worker, staff.email, pass, "index.html");
    await worker.waitForURL("**/manage.html");
    await api(owner, "logout", {});
    await login(owner, customer.email, pass);
    await owner.waitForURL("**/index.html");
    await go(owner, "manage.html");
    await owner.waitForFunction(() =>
      document.body.innerText.includes("không có quyền"),
    );
    assert.equal(await owner.locator('a[href*="login.html"]').count(), 0);
    console.log(
      "PASS UI admin/staff login directly to dashboard; customer default and forbidden-page behavior correct.",
    );
    await go(owner, "profile.html");
    await owner.locator("#pf-name").fill("   ");
    await owner.locator("#info-form [type=submit]").click();
    await owner.waitForSelector("#pf-name[aria-invalid=true]");
    await owner.locator("#pf-name").fill("Nguyễn Minh Anh");
    await owner.locator("#pf-phone").fill("+84 " + customer.phone.slice(1));
    await owner.locator("#pf-dob").fill("2030-01-01");
    assert.equal(
      await owner.locator("#pf-dob").evaluate((e) => e.checkValidity()),
      false,
    );
    await owner.locator("#pf-dob").fill("2000-02-29");
    await owner.locator("#info-form [type=submit]").click();
    await owner.waitForFunction(() =>
      document.body.innerText.includes("Đã lưu thông tin cá nhân"),
    );
    assert.equal((await api(owner, "bootstrap")).user.phone, customer.phone);
    await go(admin, "manage.html#customers");
    await admin.waitForSelector("table");
    assert.equal(await admin.locator("th").first().innerText(), "Tài khoản");
    await go(admin, "manage.html#vehicles");
    await admin.locator("[data-action=createVehicle]").click();
    assert.equal(await admin.locator("[name=instantBook]").count(), 0);
    assert.ok(
      (await admin.locator("#dialog-content").innerText()).includes(
        "Đang nhận đặt xe",
      ),
    );
    await admin.locator("#close-dialog").click();
    console.log(
      "PASS UI blank name/future birthday feedback, +84 profile normalization, account heading and non-duplicated vehicle labels.",
    );
    const car = await admin.evaluate(async (stamp) => {
      const source =
        (await MiCar.api("bootstrap")).catalog.vehicles.find(
          (v) => v.id === "vios-2023",
        ) || (await MiCar.api("bootstrap")).catalog.vehicles[0];
      const { owner, reviews, ...data } = source,
        id = "basic-ui-" + stamp;
      await MiCar.api("adminCreateVehicle", {
        ...data,
        id,
        name: "Toyota Vios 1.5G",
        pricePerDay: 200000,
        deliveryFee: 0,
        active: true,
        features: data.features.join(", "),
        ownerName: "Nguyễn Minh An",
      });
      return id;
    }, stamp);
    async function book(year) {
      const p = {
        carId: car,
        pickupDate: year + "-01-01",
        returnDate: year + "-01-03",
        pickupTime: "08:00",
        returnTime: "08:00",
        renterName: "Nguyễn Minh An",
        renterPhone: customer.phone,
        renterEmail: customer.email,
        paymentMethod: "VietQR",
      };
      return (
        await api(owner, "createBooking", {
          ...p,
          ...(await api(owner, "quote", p)).quote,
        })
      ).booking.id;
    }
    const held = await book(2085);
    await go(
      owner,
      "vehicle-detail.html?id=" + car + "&pickup=2085-01-01&return=2085-01-03",
    );
    await owner.waitForFunction(() =>
      document
        .querySelector("#availability-feedback")
        ?.textContent.includes("được giữ"),
    );
    assert.ok(await owner.locator("#proceed-booking-btn").isDisabled());
    await owner.locator("#bk-return-date").fill("2086-01-03");
    await owner.locator("#bk-return-date").dispatchEvent("change");
    await owner.locator("#bk-pickup-date").fill("2086-01-01");
    await owner.locator("#bk-pickup-date").dispatchEvent("change");
    await owner.waitForFunction(
      () => !document.querySelector("#proceed-booking-btn").disabled,
    );
    assert.ok(
      (await owner.locator("#availability-feedback").innerText()).includes(
        "còn lịch",
      ),
    );
    await owner.route("**/api/index.php?action=availability&**", (r) =>
      r.abort(),
    );
    await owner.locator("#bk-pickup-time").selectOption("09:00");
    await owner.waitForSelector("#recheck-availability:not([hidden])");
    assert.ok(await owner.locator("#proceed-booking-btn").isDisabled());
    await owner.unroute("**/api/index.php?action=availability&**");
    await owner.locator("#recheck-availability").click();
    await owner.waitForFunction(
      () => !document.querySelector("#proceed-booking-btn").disabled,
    );
    console.log(
      "PASS UI held dates block Choose Rent immediately; rapid date changes use newest result; offline calendar blocks and retries safely.",
    );
    const bid = await book(2087);
    await api(owner, "reportPayment", { id: bid });
    const get = async () =>
      (await api(admin, "deliveryFlow")).items.find((b) => b.id === bid);
    let b = await get(),
      tid = b.tasks[0].id;
    await api(admin, "deliveryFlow", {
      operation: "assign",
      taskId: tid,
      employeeId: staff.id,
    });
    const clock = (id) =>
      execFileSync("python3", [
        "Unit_Test/HoTroThietLapThoiGian.py",
        String(id),
      ]);
    clock(tid);
    await api(worker, "deliveryFlow", { operation: "start", taskId: tid });
    async function inspect(task, km) {
      await api(worker, "logistics", {
        operation: "inspection",
        taskId: task,
        odometerKm: km,
        fuelPercent: 80,
        conditionNote: "Xe vận hành bình thường",
        accessoriesNote: "Đủ chìa khóa và giấy tờ xe",
        damageNote: "Vết xước dài 5 cm ở cửa trước bên trái",
      });
      await worker.evaluate(async (task) => {
        const bytes = Uint8Array.from(
          atob(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1sAAAAASUVORK5CYII=",
          ),
          (c) => c.charCodeAt(0),
        );
        const f = new FormData();
        f.append("taskId", task);
        f.append(
          "photo",
          new File([bytes], "vehicle.png", { type: "image/png" }),
        );
        await MiCar.uploadLogisticsPhoto(f);
      }, String(task));
    }
    await inspect(tid, 100);
    await api(worker, "deliveryFlow", { operation: "submit", taskId: tid });
    await api(owner, "deliveryFlow", {
      operation: "customerConfirm",
      taskId: tid,
    });
    await api(admin, "deliveryFlow", {
      operation: "planReturn",
      bookingId: bid,
    });
    tid = (await get()).tasks.at(-1).id;
    await api(admin, "deliveryFlow", {
      operation: "assign",
      taskId: tid,
      employeeId: staff.id,
    });
    clock(tid);
    await api(worker, "deliveryFlow", { operation: "start", taskId: tid });
    await inspect(tid, 120);
    await api(worker, "deliveryFlow", {
      operation: "submit",
      taskId: tid,
      condition: "READY",
      dirty: true,
      damageFee: 100000,
    });
    b = await get();
    assert.equal(b.financialSummary.pendingSurcharge, 300000);
    assert.equal(b.financialSummary.remaining, 280000);
    await api(owner, "deliveryFlow", {
      operation: "customerConfirm",
      taskId: tid,
      expectedFeeTotal: 300000,
    });
    assert.equal((await get()).financialSummary.remaining, 580000);
    await api(admin, "deliveryFlow", {
      operation: "balance",
      bookingId: bid,
      expectedAmount: 580000,
    });
    b = await get();
    assert.equal(b.status, "completed");
    assert.equal(b.financialSummary.paidTotal, 700000);
    assert.equal(b.financialSummary.remaining, 0);
    await go(owner, "booking-status.html?id=" + bid);
    await owner.waitForSelector('a[href^="booking-summary.html"]');
    const popupPromise = owner.context().waitForEvent("page");
    await owner.locator('a[href^="booking-summary.html"]').click();
    const printed = await popupPromise;
    await printed.waitForSelector("#print-summary:not([disabled])");
    assert.ok(
      (await printed.locator("#summary-root").innerText()).includes("700.000"),
    );
    assert.equal(await printed.locator(".summary-report").count(), 2);
    await printed.waitForFunction(() =>
      [...document.querySelectorAll(".summary-report img")].every(
        (i) => i.complete && i.naturalWidth > 0,
      ),
    );
    await printed.evaluate(
      () => (window.print = () => (window.__printed = true)),
    );
    await printed.locator("#print-summary").click();
    assert.equal(await printed.evaluate(() => window.__printed), true);
    for(const width of [390,1440]){await printed.setViewportSize({width,height:1000});assert.ok(await printed.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
    await printed.emulateMedia({ media: "print" });
    assert.ok(await printed.locator("#print-actions").isHidden());
    await printed.pdf({
      path: "/tmp/micar-basic-summary.pdf",
      format: "A4",
      printBackground: true,
    });
    await printed.close();
    await user(outsider, "outsider");
    await go(outsider, "booking-summary.html?id=" + bid);
    await outsider.waitForFunction(() =>
      document
        .querySelector("#summary-root")
        .textContent.includes("không có quyền"),
    );
    assert.equal(await outsider.locator(".summary-report").count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      "PASS UI money ledger excludes unapproved fees, correct settlement and PDF print with two private-photo reports; unauthorized customer sees no data.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
