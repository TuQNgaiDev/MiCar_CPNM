const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  { execFileSync } = require("node:child_process");
const BASE = process.env.MICAR_TEST_URL || "http://127.0.0.1:8098";
if (BASE !== "http://127.0.0.1:8098") throw Error("Isolated local server only");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.MICAR_TEST_CHROME,
    headless: true,
  });
  const [admin, owner, worker] = await Promise.all([
    browser.newPage({ timezoneId: "UTC" }),
    browser.newPage({ timezoneId: "UTC" }),
    browser.newPage({ timezoneId: "UTC" }),
  ]);
  const errors = [];
  const go = (p, path) =>
      p.goto(BASE + "/" + path, { waitUntil: "domcontentloaded" }),
    api = (p, action, data) =>
      p.evaluate(({ action, data }) => MiCar.api(action, data), {
        action,
        data,
      });
  const click = async (p, op) => {
    const b = p.locator("[data-flow-op=" + op + "]").first(),
      e = await b.elementHandle();
    await b.click();
    await p.waitForFunction((el) => !el.isConnected, e);
  };
  const send = async (f) => {
    const e = await f.elementHandle();
    await f.locator("[type=submit]").click();
    await f.page().waitForFunction((el) => !el.isConnected, e);
  };
  const clock = (id) =>
    execFileSync("python3", ["Unit_Test/HoTroThietLapThoiGian.py", String(id)]);
  try {
    for (const p of [admin, owner, worker]) {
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
    await go(admin, "login.html");
    await admin.waitForFunction(
      () => document.querySelector("#login-form")?.dataset.ready === "true",
    );
    const signed = await admin.evaluate(
      ({ email, password }) => MiCar.login(email, password),
      {
        email: process.env.MICAR_TEST_ADMIN_EMAIL || "admin@gmail.com",
        password: process.env.MICAR_TEST_ADMIN_PASSWORD || "12345678",
      },
    );
    assert.ok(signed.ok);
    const stamp = Date.now();
    async function register(p, label) {
      await go(p, "register.html");
      await p.waitForFunction(
        () =>
          document.querySelector("#register-form")?.dataset.ready === "true",
      );
      const r = await p.evaluate(
        ({ label, stamp }) =>
          MiCar.register({
            email: label + stamp + "@example.com",
            fullName:
              {
                admin: "Trần Quốc Huy",
                staff: "Lê Hoàng Nam",
                worker: "Lê Hoàng Nam",
                owner: "Nguyễn Minh An",
                customer: "Nguyễn Minh An",
                outsider: "Phạm Quang Minh",
              }[label] || "Nguyễn Minh An",
            phone:
              "07" + String(stamp).slice(-7) + (label === "owner" ? "1" : "2"),
            password: "GuardBrowser123",
          }),
        { label, stamp },
      );
      assert.ok(r.ok, r.message);
      return r.user.id;
    }
    const oid = await register(owner, "owner"),
      wid = await register(worker, "worker");
    await api(admin, "adminRole", { id: wid, role: "staff" });
    const car = await admin.evaluate(async (stamp) => {
      const source =
        (await MiCar.api("bootstrap")).catalog.vehicles.find(
          (v) => v.id === "vios-2023",
        ) || (await MiCar.api("bootstrap")).catalog.vehicles[0];
      const { owner, reviews, ...d } = source;
      const id = "handover-ui-" + stamp;
      await MiCar.api("adminCreateVehicle", {
        ...d,
        id,
        name: "Toyota Innova Cross 2.0V",
        features: d.features.join(", "),
        ownerName: "Nguyễn Minh An",
      });
      return id;
    }, stamp);
    await go(
      owner,
      "booking.html?id=" + car + "&pickup=2075-01-01&return=2075-01-03",
    );
    await owner.locator("#agree-terms").check();
    await owner.locator("#booking-form [type=submit]").click();
    await owner.waitForSelector("#success-view:not(.hidden)");
    assert.ok(
      !(await owner.locator("#step-3-ind").getAttribute("class")).includes(
        "text-[#10a352]",
      ),
    );
    assert.equal(
      await owner.locator("#step-2-ind").getAttribute("aria-current"),
      "step",
    );
    assert.equal(
      await owner.locator("[data-report-payment]").innerText(),
      "Xác nhận đã chuyển khoản",
    );
    const bid = (await api(owner, "bookings")).bookings[0].id;
    await owner.locator("[data-report-payment]").click();
    await owner.waitForFunction(
      () =>
        document.querySelector("#step-3-ind")?.getAttribute("aria-current") ===
        "step",
    );
    await owner.waitForURL("**/booking-status.html?**");
    console.log(
      "PASS UI stepper waits for transfer confirmation; payment action has no demo suffix.",
    );
    const get = async () =>
      (await api(admin, "deliveryFlow")).items.find((b) => b.id === bid);
    let b = await get(),
      tid = b.tasks[0].id;
    await api(admin, "deliveryFlow", {
      operation: "assign",
      taskId: tid,
      employeeId: wid,
    });
    await go(owner, "booking-status.html?id=" + bid);
    await owner.waitForSelector(".flow-timeline");
    assert.equal(await owner.locator(".flow-timeline li").count(), 7);
    assert.ok(
      (await owner.locator(".flow-timeline li").nth(1).innerText()).includes(
        "Đã phân công",
      ),
    );
    await go(worker, "manage.html?id=" + bid);
    await worker.waitForSelector("[data-task]");
    assert.equal(await worker.locator("[data-flow-op=start]").count(), 0);
    assert.ok(
      (await worker.locator("#flow-root").innerText()).includes(
        "Chưa đến lịch",
      ),
    );
    clock(tid);
    execFileSync("psql", [
      "-w",
      "-h",
      process.env.MICAR_TEST_PG_HOST || "/tmp",
      "-p",
      process.env.MICAR_TEST_PG_PORT || "55439",
      "micar",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      `UPDATE bookings SET pickup_at=now()+interval '1 hour',data=data || jsonb_build_object('pickupDate',to_char((now()+interval '1 hour') AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD'),'pickupTime',to_char((now()+interval '1 hour') AT TIME ZONE 'Asia/Ho_Chi_Minh','HH24:MI')) WHERE id='${bid}'; UPDATE logistics_tasks SET scheduled_start=now()+interval '1 hour',scheduled_end=now()+interval '2 hours' WHERE id=${tid};`,
    ]);
    await worker.reload({ waitUntil: "domcontentloaded" });
    await worker.waitForSelector("[data-flow-op=start]");
    await click(worker, "start");
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1sAAAAASUVORK5CYII=",
      "base64",
    );
    async function report(km, pickup = false) {
      const f = worker.locator("[data-report]");
      await f.locator("[name=odometerKm]").fill(String(km));
      await f.locator("[name=fuelPercent]").fill("80");
      await f.locator("[name=conditionNote]").fill("Xe vận hành bình thường");
      await f
        .locator("[name=accessoriesNote]")
        .fill("Đủ chìa khóa và giấy tờ xe");
      await f.locator("[name=damageNote]").fill("Existing scratch");
      await f.locator("[name=photos]").setInputFiles({
        name: "vehicle.png",
        mimeType: "image/png",
        buffer: png,
      });
      if (pickup) {
        assert.equal(await f.locator("[name=condition]").inputValue(), "");
        assert.equal(await f.evaluate((el) => el.checkValidity()), false);
        await f.locator("[name=condition]").selectOption("NEEDS_INSPECTION");
      }
      await send(f);
    }
    await report(100);
    await go(owner, "booking-status.html?id=" + bid);
    await owner.waitForSelector("[data-flow-op=customerConfirm]");
    await click(owner, "customerConfirm");
    console.log(
      "PASS UI assigned label retains seven steps; future start unavailable, valid start and customer handover work.",
    );
    const host = process.env.MICAR_TEST_PG_HOST || "/tmp",
      port = process.env.MICAR_TEST_PG_PORT || "55439";
    assert.ok(
      ["/tmp", "localhost", "127.0.0.1"].includes(host) && port !== "5432",
    );
    const sql = (statement) =>
      execFileSync("psql", [
        "-w",
        "-h",
        host,
        "-p",
        port,
        "micar",
        "-v",
        "ON_ERROR_STOP=1",
        "-q",
        "-c",
        statement,
      ]);
    sql(
      `UPDATE bookings SET pickup_at=now()-interval '2 days',return_at=now()-interval '1 minute' WHERE id='${bid}'`,
    );
    await go(admin, "manage.html?id=" + bid);
    const etaForm = admin.locator(
      "form:has(input[name=operation][value=recoveryEta])",
    );
    await etaForm.waitFor();
    const eta = await admin.evaluate(() => {
      const date = new Date(Date.now() + 2 * 3600000);
      return new Date(+date + 7 * 3600000).toISOString().slice(0, 16);
    });
    await etaForm.locator("[name=recoveryExpectedAt]").fill(eta);
    await send(etaForm);
    await admin
      .locator(
        "form:has(input[name=operation][value=recoveryEta]) [name=recoveryExpectedAt]",
      )
      .waitFor();
    assert.equal(
      await admin
        .locator(
          "form:has(input[name=operation][value=recoveryEta]) [name=recoveryExpectedAt]",
        )
        .inputValue(),
      eta,
    );
    for (const width of [390, 1440]) {
      await admin.setViewportSize({ width, height: 1000 });
      assert.ok(
        await admin.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    sql(
      `UPDATE bookings SET pickup_at=now()-interval '5 minutes',return_at='2075-01-03T20:00+07',data=data-'recoveryExpectedAt' WHERE id='${bid}'`,
    );
    console.log(
      "PASS UI overdue admin ETA form saves and reloads its value on mobile/desktop without confirming physical receipt.",
    );
    const f = owner.locator("[data-return]");
    assert.ok(await f.isVisible(), "Lịch trả xe hiển thị ngay khi đang thuê");
    const rentalTotal = b.totalAmount;
    await f.locator("[name=returnDate]").fill("2075-01-02");
    await f.locator("[name=returnTime]").fill("15:30");
    const address = f.locator("[name=address]"),
      mode = f.locator("[name=mode]");
    const store = await address.inputValue();
    assert.ok(await address.evaluate((e) => e.readOnly));
    await mode.selectOption("AT_ADDRESS");
    assert.equal(await address.inputValue(), "");
    assert.equal(await address.evaluate((e) => e.readOnly), false);
    await address.fill("Cổng B, 85 Trần Thái Tông, Cầu Giấy, Hà Nội");
    assert.ok(
      (await f.locator("[data-return-preview]").innerText()).includes(
        "Cổng B, 85 Trần Thái Tông, Cầu Giấy, Hà Nội",
      ),
    );
    await mode.selectOption("AT_STORE");
    assert.equal(await address.inputValue(), store);
    await mode.selectOption("AT_ADDRESS");
    assert.equal(
      await address.inputValue(),
      "Cổng B, 85 Trần Thái Tông, Cầu Giấy, Hà Nội",
    );
    await mode.selectOption("AT_STORE");
    await send(f);
    b = await get();
    assert.equal(
      b.totalAmount,
      rentalTotal,
      "Trả sớm giữ nguyên tiền thuê đã chốt",
    );
    assert.equal(
      new Date(b.returnRequests[0].scheduled_start).toISOString(),
      "2075-01-02T08:30:00.000Z",
    );
    await api(admin, "deliveryFlow", {
      operation: "planReturn",
      bookingId: bid,
    });
    b = await get();
    tid = b.tasks.at(-1).id;
    assert.equal(
      new Date(b.tasks.at(-1).scheduled_start).toISOString(),
      "2075-01-02T08:30:00.000Z",
    );
    await api(admin, "deliveryFlow", {
      operation: "assign",
      taskId: tid,
      employeeId: wid,
    });
    // The return appointment is in the future, but the customer is at the store now.
    await go(worker, "manage.html?id=" + bid);
    await worker.waitForSelector("[data-flow-op=start]");
    await click(worker, "start");
    await report(120, true);
    await go(owner, "booking-status.html?id=" + bid);
    await owner.waitForSelector("[data-flow-op=customerConfirm]");
    await click(owner, "customerConfirm");
    b = await get();
    assert.ok(b.returnedAt);
    assert.equal(b.totalAmount, rentalTotal);
    assert.equal(b.feeAssessment.timeFee, 0);
    assert.equal(b.depotCondition, "NEEDS_INSPECTION");
    let history = owner.locator(".flow-history").locator("..");
    await history.locator(":scope > summary").click();
    assert.ok((await history.innerText()).includes("Khách xác nhận đã trả xe"));
    assert.ok(
      (await history.innerText()).includes("Nhân viên tiếp nhận: Lê Hoàng Nam"),
    );
    console.log(
      "PASS UI return address switches immediately and preserves customer address; explicit condition, customer/staff receipt and automatic store history correct.",
    );
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
