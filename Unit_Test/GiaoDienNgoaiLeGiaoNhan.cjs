// Isolated local API + browser regression for the five workflow fixes.
const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
const BASE = process.env.MICAR_TEST_URL || "http://127.0.0.1:8098";
if (BASE !== "http://127.0.0.1:8098") throw Error("Isolated server only");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.MICAR_TEST_CHROME,
    headless: true,
  });
  const contexts = await Promise.all([
    browser.newContext(),
    browser.newContext(),
    browser.newContext(),
  ]);
  const [admin, owner, worker] = await Promise.all(
    contexts.map((c) => c.newPage({timezoneId:"UTC"})),
  );
  const errors = [];
  try {
    for (const p of [admin, owner, worker]) {
      p.on("dialog", (d) => d.accept());
      p.on("pageerror", (e) => errors.push(e.message));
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
      p.evaluate(async ({ action, data }) => MiCar.api(action, data), {
        action,
        data,
      });
    const form = (p, op) =>
      p.locator('form:has(input[name=operation][value="' + op + '"])');
    const expand = async (f) => {
      if (!(await f.isVisible()))
        await f.locator("..").locator(":scope > summary").click();
    };
    const submit = async (f) => {
      const handle = await f.elementHandle();
      await f.locator("[type=submit]").click();
      await f.page().waitForFunction((e) => !e.isConnected, handle);
    };
    const click = async (p, op) => {
      if (op === "start") {
        const taskId = await p
          .locator("[data-task]")
          .last()
          .getAttribute("data-task");
        require("node:child_process").execFileSync("python3", [
          "Unit_Test/HoTroThietLapThoiGian.py",
          taskId,'--historical',
        ]);
        await p.reload({ waitUntil: "domcontentloaded" });
        await p.waitForSelector("[data-flow-op=start]");
      }
      const button = p.locator('[data-flow-op="' + op + '"]').first();
      const h = await button.elementHandle();
      await button.click();
      await p.waitForFunction((e) => !e.isConnected, h);
    };
    const refresh = async (p) => {
      const h = await p
        .locator("#flow-root > .flow-top,#flow-root .flow-top")
        .elementHandle();
      await p.locator("[data-refresh]").click();
      await p.waitForFunction((e) => !e.isConnected, h);
    };
    const bookPage = async (p, id, staff = false) => {
      await go(
        p,
        (staff ? "manage.html" : "booking-status.html") + "?id=" + id,
      );
      await p.waitForSelector(".flow-timeline");
    };
    const checkSize = async (p, name) => {
      for (const width of [390, 768, 1440]) {
        await p.setViewportSize({ width, height: 1000 });
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          name + " overflow " + width,
        );
      }
      await p.screenshot({
        path: "/tmp/micar-exception-" + name + ".png",
        fullPage: true,
      });
    };
    const stamp = Date.now();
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
    async function register(p, label) {
      await go(p, "register.html");
      await p.waitForFunction(
        () =>
          document.getElementById("register-form")?.dataset.ready === "true",
      );
      await p.evaluate(
        async ({ stamp, label }) => {
          const r = await MiCar.register({
            fullName: (({admin:'Trần Quốc Huy',staff:'Lê Hoàng Nam',worker:'Lê Hoàng Nam',owner:'Nguyễn Minh An',customer:'Nguyễn Minh An',outsider:'Phạm Quang Minh'})[label] || 'Nguyễn Minh An'),
            email: label + stamp + "@example.com",
            phone: "09" + String(Date.now()).slice(-8),
            password: "ExceptionUIpass123",
          });
          if (!r.ok) throw Error(r.message);
        },
        { stamp, label },
      );
      return p.evaluate(() => MiCar.getCurrentUser().id);
    }
    const wid = await register(worker, "exworker");
    await register(owner, "exowner");
    await api(admin, "adminRole", { id: wid, role: "staff" });
    const car = await admin.evaluate(async (stamp) => {
      const source = (await MiCar.api("bootstrap")).catalog.vehicles.find(
        (v) => (v.vehicleType || "car") === "car",
      );
      const { owner, reviews, ...f } = source;
      const id = "ui-exceptions-" + stamp;
      await MiCar.api("adminCreateVehicle", {
        ...f,
        id,
        name: "Toyota Innova Cross 2.0V",
        ownerName: "Nguyễn Minh An",
        features: f.features.join(", "),
      });
      return id;
    }, stamp);
    async function create(year, paid = true) {
      const p = {
        carId: car,
        pickupDate: year + "-06-01",
        returnDate: year + "-06-04",
        pickupTime: "08:00",
        returnTime: "20:00",
        renterName: "Nguyễn Minh An",
        note: "Gặp khách ở cổng B",
        renterPhone: "0909123456",
        renterEmail: "test@example.com",
        paymentMethod: "VietQR",
      };
      const q = (await api(owner, "quote", p)).quote;
      const id = (await api(owner, "createBooking", { ...p, ...q })).booking.id;
      if (paid) await api(owner, "reportPayment", { id });
      return id;
    }
    let bid = await create(2062, false);
    await bookPage(owner, bid);
    let f = form(owner, "requestCancel");
    await expand(f);
    await f.locator("[name=reason]").fill("Đổi kế hoạch chưa thanh toán");
    await submit(f);
    assert.ok(
      (await owner.locator(".flow-top .flow-pill").innerText()).includes(
        "Đã hủy",
      ),
    );
    bid = await create(2063);
    await bookPage(owner, bid);
    f = form(owner, "requestCancel");
    await expand(f);
    await f.locator("[name=reason]").fill("Xin hủy trước khi giao");
    await submit(f);
    await bookPage(admin, bid, true);
    await checkSize(admin, "cancel-admin");
    f = form(admin, "cancelDecision");
    await f.locator("[name=decision]").selectOption("reject");
    await f.locator("[name=reason]").fill("Khách đề nghị tiếp tục");
    await submit(f);
    await refresh(owner);
    assert.ok(
      (await owner.locator("#flow-root").innerText()).includes(
        "Khách đề nghị tiếp tục",
      ),
    );
    f = form(owner, "requestCancel");
    await expand(f);
    await f.locator("[name=reason]").fill("Đổi lại kế hoạch, xin hủy");
    await submit(f);
    await refresh(admin);
    f = form(admin, "cancelDecision");
    await f.locator("[name=reason]").fill("Duyệt hủy theo yêu cầu");
    await submit(f);
    await click(admin, "refund");
    assert.ok(
      (await admin.locator("#flow-root").innerText()).includes(
        "Đã ghi nhận hoàn",
      ),
    );
    console.log(
      "PASS UI pending cancellation, confirmed request/reject/approve, demo refund and responsive admin decision.",
    );
    await go(admin, "manage.html#customers");
    await admin.waitForSelector(
      '[data-action=customer][data-id="' + wid + '"]',
    );
    await admin
      .locator('[data-action=customer][data-id="' + wid + '"]')
      .click();
    f = admin.locator("form:has(select[name=active])");
    await f.locator("[name=active]").selectOption("false");
    await f.locator("[type=submit]").click();
    await admin.waitForFunction(() => !document.querySelector("dialog").open);
    assert.equal(
      (await api(admin, "adminData")).users.find((u) => String(u.id) === wid)
        .logistics_active,
      false,
    );
    await admin
      .locator('[data-action=customer][data-id="' + wid + '"]')
      .click();
    f = admin.locator("form:has(select[name=active])");
    await f.locator("[name=active]").selectOption("true");
    await f.locator("[type=submit]").click();
    await admin.waitForFunction(() => !document.querySelector("dialog").open);
    console.log(
      "PASS UI employee availability toggle in existing account dashboard.",
    );
    bid = await create(2064);
    await bookPage(admin, bid, true);
    f = form(admin, "assign");
    await f.locator("[name=employeeId]").selectOption(wid);
    await submit(f);
    await bookPage(worker, bid, true);
    await click(worker, "start");
    assert.ok(
      (await worker.locator("#flow-root").innerText()).includes(
        "Gặp khách ở cổng B",
      ),
    );
    let releaseRefresh;
    const waitForEdit = new Promise((resolve) => (releaseRefresh = resolve));
    await worker.route(
      "**/api/index.php?action=deliveryFlow",
      async (route) => {
        const response = await route.fetch();
        await waitForEdit;
        await route.fulfill({ response });
      },
    );
    const refreshResponse = worker.waitForResponse(
      "**/api/index.php?action=deliveryFlow",
    );
    await worker.locator("[data-refresh]").click();
    await worker.locator("[name=conditionNote]").fill("Thông tin đang nhập");
    releaseRefresh();
    await refreshResponse;
    await worker.waitForFunction(
      () => !document.querySelector("[data-refresh]").disabled,
    );
    await worker.unroute("**/api/index.php?action=deliveryFlow");
    assert.equal(
      await worker.locator("[name=conditionNote]").inputValue(),
      "Thông tin đang nhập",
    );
    worker.removeAllListeners("dialog");
    worker.once("dialog", (d) => d.dismiss());
    await worker.locator("[data-back]").click();
    assert.equal(
      await worker.locator("[name=conditionNote]").inputValue(),
      "Thông tin đang nhập",
    );
    worker.once("dialog", (d) => d.accept());
    await worker.locator("[data-back]").click();
    await worker.waitForSelector("[data-select]");
    await bookPage(worker, bid, true);
    assert.equal(await worker.locator("[name=conditionNote]").inputValue(), "");
    worker.on("dialog", (d) => d.accept());
    console.log(
      "PASS UI warns before discarding report, cancel retains input, accept discards without autosave; booking note visible.",
    );

    async function inspect(km) {
      const f = worker.locator("[data-report]");
      if (await f.locator("[name=condition]").count())
        await f.locator("[name=condition]").selectOption("READY");
      await f.locator("[name=odometerKm]").fill(String(km));
      await f.locator("[name=fuelPercent]").fill("80");
      await f.locator("[name=conditionNote]").fill("Xe bình thường");
      await f.locator("[name=accessoriesNote]").fill("Đủ phụ kiện");
      await f
        .locator("[name=damageNote]")
        .fill(km > 100 ? "Trầy cửa trái cần xử lý" : "Không có");
      if (await f.locator("[name=dirty]").count()) {
        await f.locator("[name=dirty]").selectOption("1");
        await f.locator("[name=damageFee]").fill("100000");
      }

      await f.locator("[name=photos]").setInputFiles({
        name: "condition.png",
        mimeType: "image/png",
        buffer: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1sAAAAASUVORK5CYII=",
          "base64",
        ),
      });
      await submit(f);
    }
    await inspect(100);
    await bookPage(owner, bid);
    await click(owner, "customerConfirm");
    async function request(address) {
      const f = owner.locator("[data-return]");
      await expand(f);
      await f.locator("[name=scheduledStart]").fill("2064-06-03T10:00");
      await f.locator("[name=scheduledEnd]").fill("2064-06-03T11:00");
      await f.locator("[name=mode]").selectOption("AT_ADDRESS");
      await f.locator("[name=address]").fill(address);
      await submit(f);
    }
    await request("Địa chỉ trả xe ban đầu");
    f = form(owner, "editReturn");
    await expand(f);
    await f.locator("[name=address]").fill("Địa chỉ đã sửa");
    await checkSize(owner, "return-edit");
    await submit(f);
    await click(owner, "withdrawReturn");
    assert.equal(await form(owner, "editReturn").count(), 0);
    await request("Địa chỉ trả xe đã duyệt");
    await refresh(admin);
    await click(admin, "planReturn");
    f = form(admin, "assign");
    await f.locator("[name=employeeId]").selectOption(wid);
    await submit(f);
    await request("Địa chỉ đổi lịch lần một");
    await refresh(worker);
    assert.equal(await worker.locator("[data-flow-op=start]").count(), 0);
    await refresh(admin);
    f = form(admin, "rejectReturn");
    await expand(f);
    await f.locator("[name=reason]").fill("Khách thống nhất giữ lịch cũ");
    await submit(f);
    await refresh(owner);
    assert.ok(
      (await owner.locator("#flow-root").innerText()).includes(
        "Khách thống nhất giữ lịch cũ",
      ),
    );
    await request("Địa chỉ nhận trả chính xác");
    await refresh(admin);
    await click(admin, "planReturn");
    f = form(admin, "assign");
    await f.locator("[name=employeeId]").selectOption(wid);
    await submit(f);
    await refresh(worker);
    await click(worker, "start");
    f = form(worker, "failed");
    await expand(f);
    await f.locator("[name=reason]").fill("Khách hẹn nhận lại");
    await submit(f);
    await refresh(admin);
    const retry = admin.locator("[data-flow-op=retry]");
    await retry
      .locator("xpath=ancestor::details[1]")
      .locator(":scope > summary")
      .click();
    await click(admin, "retry");
    let data = (await api(admin, "deliveryFlow")).items.find(
      (b) => b.id === bid,
    );
    assert.equal(data.tasks.at(-1).address, "Địa chỉ nhận trả chính xác");
    f = form(admin, "assign");
    await f.locator("[name=employeeId]").selectOption(wid);
    await submit(f);
    await refresh(worker);
    await click(worker, "start");
    await checkSize(worker, "return-report");
    await inspect(1650);
    await refresh(owner);
    await click(owner, "customerConfirm");
    await refresh(worker);
    f = form(worker, "depot");
    assert.equal(await f.locator("[name=condition]").inputValue(), "");
    await f.locator("[name=condition]").selectOption("READY");
    await submit(f);
    await refresh(admin);
    assert.equal(await admin.locator("[data-flow-op=balance]").count(), 1);
    await click(admin, "balance");
    assert.ok(
      (await admin.locator(".flow-top .flow-pill").innerText()).includes(
        "Hoàn thành",
      ),
    );
    const settled = (await api(admin, "deliveryFlow")).items.find(
      (b) => b.id === bid,
    );
    assert.equal(settled.feeAssessment.total, 1300000);
    assert.ok(settled.surchargePaid);
    await admin.route("**/api/index.php?action=deliveryFlow", (r) => r.abort());
    await admin.locator("[data-refresh]").click();
    await admin.waitForFunction(() =>
      document
        .getElementById("flow-error")
        .textContent.includes("Kiểm tra kết nối"),
    );
    await admin.unroute("**/api/index.php?action=deliveryFlow");
    await refresh(admin);
    assert.equal(await admin.locator("#flow-error").innerText(), "");
    console.log(
      "PASS UI itemized cleaning/damage/km fees, customer confirmation and collection; connection failure has retry feedback.",
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS UI return edit/withdraw, assigned reschedule/rejection, failed pickup retry retains address, report/receipt/depot and unassigned admin settlement; no JS errors.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
