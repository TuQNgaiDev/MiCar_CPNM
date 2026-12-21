(async () => {
  await MiCar.initialize();
  MiCarUI.renderHeader("vehicles");
  MiCarUI.renderFooter();
  const root = document.getElementById("multiple-root"),
    user = MiCar.getCurrentUser(),
    esc = MiCar.escapeHTML;
  if (!user) {
    root.innerHTML =
      '<a class="action-link" href="login.html?redirect=rent-multiple.html">Đăng nhập để đặt nhiều xe</a>';
    return;
  }
  const cars = MICAR_DATA.vehicles.filter(
    (c) =>
      c.active !== false &&
      (!c.availabilityState || c.availabilityState === "READY"),
  );
  if (!cars.length) {
    root.innerHTML =
      '<div class="logistics-empty">Chưa có xe sẵn sàng để đặt.</div>';
    return;
  }
  const defaults = MiCar.getDefaultDates();
  root.innerHTML = `<form class="logistics-form" id="multiple-form"><fieldset class="full"><legend class="font-semibold mb-3">Chọn từ 1 đến 5 xe</legend><div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${cars.map((c) => `<label style="display:flex;align-items:center;gap:10px;border-bottom:1px solid #e1e8e3;padding:10px 0"><input type="checkbox" name="cars" value="${esc(c.id)}"><span>${esc(c.name)} · ${esc(c.city)}<br><small>${MiCar.formatVND(c.pricePerDay)}/ngày</small></span></label>`).join("")}</div></fieldset><label>Ngày nhận<input type="date" name="pickupDate" required></label><label>Ngày trả<input type="date" name="returnDate" required></label><label>Giờ nhận<input type="time" name="pickupTime" value="08:00" required></label><label>Giờ trả<input type="time" name="returnTime" value="20:00" required></label><label>Họ tên<input name="renterName" value="${esc(user.fullName)}" required></label><label>Điện thoại<input type="tel" name="renterPhone" value="${esc(user.phone || "")}" required></label><label>Email<input type="email" name="renterEmail" value="${esc(user.email)}" required></label><label>Hình thức nhận<select name="deliveryMode"><option value="pickup">Nhận tại cửa hàng</option><option value="delivery">Giao tận nơi (xe có hỗ trợ)</option></select></label><label class="full">Địa chỉ giao (nếu giao tận nơi)<input name="deliveryAddress"></label><label>Mã khuyến mãi<input name="promoCode"></label><label>Bảo hiểm<select name="insuranceType"><option value="basic">Cơ bản</option><option value="standard">Mở rộng 65.000đ/ngày/xe</option></select></label><p class="full logistics-muted">Phí giao nếu có được tính ở báo giá thuê, không có khoản phí mới từ module giao nhận. Mỗi xe có mã thanh toán và thời hạn giữ chỗ 15 phút riêng.</p><label class="full" style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="multiple-terms" required>Tôi đã đọc chính sách thuê xe và điều khoản hủy.</label><div class="full logistics-inline"><button type="button" id="multiple-quote">Xem báo giá</button><button type="submit" id="multiple-submit" class="primary" disabled>Xác nhận đặt các xe</button></div><div id="multiple-summary" class="full"></div><p id="multiple-feedback" class="logistics-message" role="status"></p></form>`;
  const form = document.getElementById("multiple-form"),
    button = document.getElementById("multiple-submit"),
    quoteButton = document.getElementById("multiple-quote"),
    feedback = document.getElementById("multiple-feedback"),
    summary = document.getElementById("multiple-summary");
  const today = new Date();
  const date = (d) =>
    new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  form.elements.pickupDate.value = date(new Date(+today + 86400000));
  form.elements.returnDate.value = date(new Date(+today + 3 * 86400000));
  let accepted = null,
    key = "",
    busy = false;
  function payloads() {
    const f = Object.fromEntries(new FormData(form));
    const selected = [...form.querySelectorAll("[name=cars]:checked")].map(
      (i) => i.value,
    );
    if (!selected.length || selected.length > 5)
      throw new Error("Chọn từ 1 đến 5 xe.");
    return selected.map((carId) => ({ ...f, carId, paymentMethod: "VietQR" }));
  }
  form.addEventListener("input", () => {
    if (busy) return;
    accepted = null;
    button.disabled = true;
    summary.innerHTML = "";
  });
  async function quote() {
    if (busy) return;
    busy = true;
    feedback.textContent = "";
    button.disabled = true;
    quoteButton.disabled = true;
    try {
      const items = payloads();
      accepted = await Promise.all(
        items.map(async (item) => ({
          ...item,
          ...(await MiCar.api("quote", item)).quote,
        })),
      );
      key = crypto.randomUUID();
      summary.innerHTML = `<div class="logistics-comparison"><table><thead><tr><th>Xe</th><th>Tổng thuê</th><th>Giữ chỗ 30%</th></tr></thead><tbody>${accepted.map((i) => `<tr><td>${esc(cars.find((c) => c.id === i.carId)?.name)}</td><td>${MiCar.formatVND(i.totalAmount)}</td><td>${MiCar.formatVND(i.depositAmount)}</td></tr>`).join("")}</tbody></table></div><p class="font-semibold">Tổng ${MiCar.formatVND(accepted.reduce((s, i) => s + i.totalAmount, 0))} · Giữ chỗ ${MiCar.formatVND(accepted.reduce((s, i) => s + i.depositAmount, 0))}</p>`;
      button.disabled = false;
    } catch (error) {
      accepted = null;
      feedback.textContent = error.message;
    } finally {
      busy = false;
      quoteButton.disabled = false;
    }
  }
  quoteButton.addEventListener("click", quote);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy || !accepted) return;
    busy = true;
    button.disabled = true;
    quoteButton.disabled = true;
    feedback.textContent = "";
    try {
      const result = await MiCar.api("createRentalOrder", {
        items: accepted,
        requestKey: key,
      });
      root.innerHTML = `<section class="logistics-order"><div class="logistics-order-heading"><h2>Đã giữ chỗ ${result.bookings.length} xe · ${esc(result.orderId)}</h2><p>Chuyển tiền giữ chỗ cho từng xe theo đúng QR bên dưới. Nhân viên kiểm tra rồi xác nhận; nút Tôi đã thanh toán không tự ghi nhận tiền.</p></div><div class="logistics-item"><a class="action-link" href="logistics.html?order=${encodeURIComponent(result.orderId)}">Theo dõi giao nhận từng xe</a>${result.bookings.map((b) => `<h3 class="mt-5">${esc(cars.find((c) => c.id === b.carId)?.name)} · ${esc(b.id)}</h3>${MiCarUI.renderPayment(b)}`).join("")}</div></section>`;
    } catch (error) {
      feedback.textContent = error.message;
      if (error.data?.code === "QUOTE_CHANGED") {
        accepted = null;
        summary.innerHTML =
          "<p>Giá đã thay đổi. Bấm Xem báo giá và xác nhận lại.</p>";
      }
    } finally {
      busy = false;
      quoteButton.disabled = false;
      if (accepted) button.disabled = false;
    }
  });
})().catch((error) => {
  document.getElementById("multiple-root").textContent = error.message;
});
