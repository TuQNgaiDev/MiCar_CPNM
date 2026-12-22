// Historical UI journey; current UI is covered by browser-demo-flow and browser-rental-polish.
console.log("SKIP historical UI journey; see Unit_Test/README.md.");
process.exit(0);
const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch({
    ...(process.env.MICAR_TEST_CHROME ? { executablePath: process.env.MICAR_TEST_CHROME } : {}),
    headless: true,
  });
  const page = await browser.newPage();
  const user = {
    id: "900001",
    email: "document-test@example.com",
    fullName: "Nguyễn Minh An",
    role: "customer",
  };
  let saves = 0,
    uploads = 0;
  const stored = {};
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1sAAAAASUVORK5CYII=",
    "base64",
  );
  await page.route("**/api/index.php?*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const action = url.searchParams.get("action");
    let data = { ok: true };
    if (action === "bootstrap")
      data = {
        ok: true,
        csrf: "test",
        user,
        catalog: { vehicles: [], cities: [], promos: [], faqs: [], site: {} },
      };
    if (action === "bookings") data.bookings = [];
    if (action === "updateProfile") {
      saves++;
      Object.assign(user, req.postDataJSON());
      data.user = user;
      await new Promise((r) => setTimeout(r, 150));
    }
    if (action === "documents") {
      if (req.method() === "GET") {
        if (!stored[url.searchParams.get("kind")])
          return route.fulfill({ status: 404, json: { ok: false } });
        return route.fulfill({ contentType: "image/png", body: png });
      }
      uploads++;
      const body = req.postDataBuffer();
      if (body.length > 5 * 1024 * 1024 + 10000) throw Error("Uncompressed image uploaded");
      stored[body.toString("latin1").includes("\r\nlicense\r\n") ? "license" : "identity"] = true;
    }
    await route.fulfill({ json: data });
  });
  await page.goto(
    (process.env.MICAR_TEST_URL || "http://127.0.0.1:8099") + "/profile.html?tab=license",
  );
  await page.locator("#lic-cccd").fill("123456789012");
  await page.locator("#lic-num").fill("123456789012");
  const big = Buffer.concat([png, Buffer.alloc(27 * 1024 * 1024)]);
  await page
    .locator("#gplx-file")
    .setInputFiles({ name: "large.png", mimeType: "image/png", buffer: big });
  await page.waitForFunction(() =>
    document.getElementById("license-error").textContent.includes("5 MB"),
  );
  if (saves !== 0 || uploads !== 0) throw Error("Oversized file sent to server");
  if ((await page.locator("#gplx-file").evaluate((input) => input.files.length)) !== 0)
    throw Error("Oversized selection was not cleared");
  await page
    .locator("#gplx-file")
    .setInputFiles({ name: "license.png", mimeType: "image/png", buffer: png });
  await page
    .locator("#cccd-file")
    .setInputFiles({ name: "identity.png", mimeType: "image/png", buffer: png });
  await page.locator("#license-form").evaluate((f) => {
    f.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    f.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  await page.waitForFunction(() => document.body.innerText.includes("Đã lưu thông tin giấy tờ"));
  await page.waitForTimeout(650);
  await page.waitForSelector("#gplx-preview:not(.hidden)");
  if (saves !== 1 || uploads !== 2) throw Error("Duplicate submission " + saves + "/" + uploads);
  await page
    .locator("#gplx-file")
    .setInputFiles({ name: "bad.gif", mimeType: "image/gif", buffer: png });
  await page.waitForFunction(() =>
    document.getElementById("license-error").textContent.includes("JPG"),
  );
  if (saves !== 1) throw Error("Invalid image saved profile");
  if (errors.length) throw Error(errors.join("\n"));
  console.log(
    "PASS 27MB image rejected before upload; explicit 5MB limit, two documents saved, duplicate submit blocked, reload previews and invalid-format error.",
  );
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
