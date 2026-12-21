(async () => {
  await MiCar.initialize();
  MiCarUI.renderHeader("logistics");
  MiCarUI.renderFooter();
  const root = document.getElementById("logistics-root"),
    feedback = document.getElementById("logistics-feedback");
  const user = MiCar.getCurrentUser(),
    esc = MiCar.escapeHTML;
  if (!user) {
    root.innerHTML =
      '<div class="logistics-empty"><a class="action-link" href="login.html?redirect=logistics.html">Đăng nhập để xem giao nhận xe</a></div>';
    return;
  }
  const admin = user.role === "admin";
  document.getElementById("staff-link").hidden = !["admin", "staff"].includes(
    user.role,
  );
  const status = {
    PLANNED: "Chờ phân công",
    ASSIGNED: "Đã phân công",
    IN_PROGRESS: "Đang thực hiện",
    RECEIVED: "Đã nhận từ khách, chưa về kho",
    COMPLETED: "Hoàn tất",
    FAILED: "Thất bại",
    CANCELLED: "Đã hủy",
  };
  const types = { DELIVERY: "Giao xe", PICKUP: "Thu hồi xe" },
    modes = { AT_STORE: "Tại cửa hàng", AT_ADDRESS: "Tại địa chỉ khách" };
  const conditions = {
    READY: "Sẵn sàng",
    NEEDS_INSPECTION: "Cần kiểm tra",
    NEEDS_MAINTENANCE: "Cần bảo dưỡng",
  };
  let bundle,
    keyword = "",
    filter = "",
    saving = false;
  const dt = (value) => (value ? new Date(value).toLocaleString("vi-VN") : "—");
  const local = (value) => {
    const date = new Date(value);
    if (Number.isNaN(+date)) return "";
    return new Date(+date - date.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  };
  const hidden = (name, value) =>
    `<input type="hidden" name="${name}" value="${esc(value)}">`;
  const input = (name, label, value = "", type = "text", extra = "") =>
    `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra} required></label>`;
  const note = (name, label, value = "") =>
    `<label class="full">${label}<textarea name="${name}" maxlength="2000" required>${esc(value)}</textarea></label>`;
  const select = (name, label, options, value) =>
    `<label>${label}<select name="${name}">${options.map(([key, title]) => `<option value="${esc(key)}" ${String(value) === String(key) ? "selected" : ""}>${esc(title)}</option>`).join("")}</select></label>`;
  const submit = (label) =>
    `<button type="submit" class="primary">${label}</button><p class="logistics-message" role="status"></p>`;
  function planForm(b, type, old = null, request = null) {
    const defaults = old || request || {};
    const date =
      type === "DELIVERY"
        ? b.pickupDate + "T" + b.pickupTime
        : b.returnDate + "T" + b.returnTime;
    const start = defaults.scheduled_start
      ? local(defaults.scheduled_start)
      : date;
    const end = defaults.scheduled_end
      ? local(defaults.scheduled_end)
      : local(new Date(+new Date(start) + 3600000));
    const employees = [
      ["", "Chưa phân công"],
      ...bundle.employees
        .filter((e) => e.logistics_active)
        .map((e) => [e.id, e.name || e.email]),
    ];
    return `<form class="logistics-form" data-logistics-form>${hidden("operation", old ? "reschedule" : "plan")}${hidden("bookingId", b.id)}${hidden("type", type)}${old ? hidden("taskId", old.id) : ""}${request ? hidden("requestId", request.id) : ""}
      ${input("scheduledStart", "Bắt đầu dự kiến (gồm di chuyển)", start, "datetime-local")}${input("scheduledEnd", "Kết thúc dự kiến", end, "datetime-local")}
      ${select("mode", "Hình thức", Object.entries(modes), defaults.mode || (b.deliveryMode === "delivery" ? "AT_ADDRESS" : "AT_STORE"))}${select("employeeId", "Nhân viên", employees, defaults.employee_id || "")}
      ${input("address", "Địa điểm giao/nhận", defaults.address || b.deliveryAddress || b.vehicle?.address || "")}${type === "PICKUP" ? input("depotAddress", "Cửa hàng/kho tiếp nhận", defaults.depot_address || b.vehicle?.address || "") : ""}
      ${input("contactName", "Người liên hệ", defaults.contact_name || b.renterName)}${input("contactPhone", "Điện thoại", defaults.contact_phone || b.renterPhone, "tel")}
      ${submit(old ? "Lưu lịch/phân công" : "Tạo công việc " + types[type].toLowerCase())}</form>`;
  }
  function comparison(b) {
    const delivery = b.tasks.find(
      (t) => t.type === "DELIVERY" && t.status === "COMPLETED",
    );
    const pickup = [...b.tasks]
      .reverse()
      .find((t) => t.type === "PICKUP" && t.inspection);
    if (!delivery?.inspection && !pickup?.inspection) return "";
    const d = delivery?.inspection,
      p = pickup?.inspection;
    return `<details open><summary>Đối chiếu lúc giao và lúc trả</summary><div class="logistics-comparison"><table><thead><tr><th>Thông tin</th><th>Lúc giao</th><th>Lúc trả</th></tr></thead><tbody>${[
      ["Số km", "odometer_km"],
      ["Nhiên liệu (%)", "fuel_percent"],
      ["Tình trạng", "condition_note"],
      ["Phụ kiện", "accessories_note"],
      ["Hư hỏng", "damage_note"],
    ]
      .map(
        ([label, key]) =>
          `<tr><td>${label}</td><td>${esc(d?.[key] ?? "Chưa có")}</td><td>${esc(p?.[key] ?? "Chưa có")}</td></tr>`,
      )
      .join(
        "",
      )}${d && p ? `<tr><td>Quãng đường</td><td colspan="2">${esc((Number(p.odometer_km) - Number(d.odometer_km)).toFixed(1))} km</td></tr>` : ""}</tbody></table></div></details>`;
  }
  function taskView(task, b) {
    const employee =
      String(task.employee_id) === user.id &&
      ["staff", "admin"].includes(user.role);
    const owner = b.userId === user.id;
    const i = task.inspection;
    const frozen =
      task.confirmations.length > 0 || task.status !== "IN_PROGRESS";
    const editable = employee && !frozen;
    let html = `<article class="logistics-task" data-task="${esc(task.id)}"><h4>${types[task.type]} · Lần ${task.attempt_no} <span class="logistics-badge">${status[task.status]}</span></h4><p class="logistics-muted">${esc(task.employee_name || "Chưa phân công")} · ${dt(task.scheduled_start)} → ${dt(task.scheduled_end)}<br>${modes[task.mode]} · ${esc(task.address)}${task.depot_address ? "<br>Nơi tiếp nhận: " + esc(task.depot_address) : ""}${task.reason ? "<br>Lý do: " + esc(task.reason) : ""}${task.depot_condition ? "<br>Tình trạng tại kho: " + conditions[task.depot_condition] : ""}</p>`;
    if (admin && ["PLANNED", "ASSIGNED"].includes(task.status))
      html += `<details><summary>Đổi lịch/phân công</summary>${planForm(b, task.type, task)}</details>`;
    const transitionButton = (next, label) =>
      `<button type="button" data-transition="${next}" data-task-id="${task.id}" data-type="${task.type}" class="${next === "FAILED" || next === "CANCELLED" ? "danger" : "primary"}">${label}</button>`;
    html += '<div class="logistics-inline">';
    if (employee && task.status === "ASSIGNED")
      html += transitionButton(
        "IN_PROGRESS",
        "Bắt đầu " + types[task.type].toLowerCase(),
      );
    if (employee && task.status === "IN_PROGRESS") {
      if (task.type === "DELIVERY")
        html += transitionButton("COMPLETED", "Hoàn tất giao xe");
      else html += transitionButton("RECEIVED", "Đã nhận xe từ khách");
      if (!task.confirmations.some((c) => c.role === "CUSTOMER"))
        html += transitionButton("FAILED", "Ghi nhận thất bại");
    }
    if (
      (admin || employee) &&
      ["PLANNED", "ASSIGNED", "IN_PROGRESS"].includes(task.status) &&
      !task.confirmations.some((c) => c.role === "CUSTOMER")
    )
      html += transitionButton("CANCELLED", "Hủy công việc");
    html += "</div>";
    if (employee && task.status === "RECEIVED")
      html += `<form class="logistics-form" data-logistics-form>${hidden("operation", "transition")}${hidden("taskId", task.id)}${hidden("status", "COMPLETED")}${select("depotCondition", "Tình trạng khi xe về kho", Object.entries(conditions), "NEEDS_INSPECTION")}${submit("Xác nhận xe đã về kho")}</form>`;
    if (editable)
      html += `<details ${i ? "" : "open"}><summary>${i ? "Sửa" : "Lập"} biên bản tình trạng</summary><form class="logistics-form" data-logistics-form>${hidden("operation", "inspection")}${hidden("taskId", task.id)}${input("odometerKm", "Số km trên đồng hồ", i?.odometer_km ?? "", "number", 'min="0" max="999999999" step="0.1"')}${input("fuelPercent", "Nhiên liệu (%)", i?.fuel_percent ?? "", "number", 'min="0" max="100" step="1"')}${note("conditionNote", "Tình trạng chung", i?.condition_note ?? "")}${note("accessoriesNote", "Phụ kiện bàn giao", i?.accessories_note ?? "")}${note("damageNote", "Hư hỏng / vết xước (ghi Không có nếu phù hợp)", i?.damage_note ?? "Không ghi nhận hư hỏng")}${submit("Lưu biên bản")}</form></details>`;
    if (i)
      html += `<div class="logistics-comparison"><table><tbody><tr><th>Số km</th><td>${esc(i.odometer_km)}</td><th>Nhiên liệu</th><td>${esc(i.fuel_percent)}%</td></tr>${[
        ["Tình trạng", i.condition_note],
        ["Phụ kiện", i.accessories_note],
        ["Hư hỏng", i.damage_note],
      ]
        .map(
          ([label, value]) =>
            `<tr><th>${label}</th><td colspan="3">${esc(value)}</td></tr>`,
        )
        .join(
          "",
        )}</tbody></table></div><p class="logistics-muted">Kiểm tra: ${dt(i.inspected_at)}${task.confirmations.length ? " · Biên bản và ảnh đã khóa sau xác nhận đầu tiên." : ""}</p>`;
    html += `<div class="logistics-gallery">${task.photos
      .map((p) => {
        const url =
          "api/index.php?action=logisticsPhoto&taskId=" +
          task.id +
          "&photoId=" +
          encodeURIComponent(p.id);
        return `<figure><a href="${url}" target="_blank" rel="noopener"><img src="${url}" alt="Ảnh biên bản ${types[task.type].toLowerCase()}" loading="lazy"></a><figcaption>${esc(p.caption)} · ${dt(p.created_at)}</figcaption></figure>`;
      })
      .join("")}</div>`;
    if (editable && i)
      html += `<form class="logistics-form" data-photo-form>${hidden("taskId", task.id)}<label class="full">Ảnh JPG/PNG/WebP, tối đa 5 MB/ảnh; 10 ảnh/biên bản<input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple required></label><label class="full">Mô tả ảnh<input name="caption" maxlength="1000"></label>${submit("Tải ảnh biên bản")}</form>`;
    html += '<div class="logistics-inline">';
    for (const [role, label] of [
      ["EMPLOYEE", "Nhân viên"],
      ["CUSTOMER", "Khách hàng"],
    ]) {
      const c = task.confirmations.find((c) => c.role === role);
      if (c)
        html += `<span class="logistics-badge">${label}: ${esc(c.actor_name)} · ${dt(c.confirmed_at)}</span>`;
      else if (
        task.status === "IN_PROGRESS" &&
        i &&
        task.photos.length &&
        ((role === "EMPLOYEE" && employee) || (role === "CUSTOMER" && owner))
      )
        html += `<button class="primary" data-confirm-task="${task.id}" data-confirm-role="${role}">${label}: Xác nhận đúng biên bản</button>`;
      else
        html += `<span class="logistics-muted">${label}: chưa xác nhận</span>`;
    }
    html += "</div>";
    html += `<details><summary>Lịch sử và thời điểm</summary><p class="logistics-muted">Bắt đầu: ${dt(task.started_at)}<br>${task.type === "PICKUP" ? "Nhận từ khách" : "Giao cho khách"}: ${dt(task.handover_at)}<br>Hoàn tất${task.type === "PICKUP" ? " / về kho" : ""}: ${dt(task.completed_at)}</p><ol class="logistics-history">${task.history.map((h) => `<li>${dt(h.changed_at)} · ${esc(h.actor_name || "Hệ thống")} · ${h.old_status ? status[h.old_status] + " → " : ""}${status[h.new_status]}${h.reason ? " · " + esc(h.reason) : ""}</li>`).join("")}</ol></details></article>`;
    return html;
  }
  function itemView(b) {
    const active = (type) =>
      b.tasks.some(
        (t) => t.type === type && !["FAILED", "CANCELLED"].includes(t.status),
      );
    const delivered = b.tasks.some(
      (t) => t.type === "DELIVERY" && t.status === "COMPLETED",
    );
    const received = b.tasks.some(
      (t) =>
        t.type === "PICKUP" && ["RECEIVED", "COMPLETED"].includes(t.status),
    );
    const overdue =
      delivered &&
      !received &&
      new Date(b.returnDate + "T" + b.returnTime) < new Date();
    const returned = b.tasks.find(
      (t) => t.type === "PICKUP" && t.status === "COMPLETED",
    );
    const physical = returned
      ? "Tại kho: " + conditions[returned.depot_condition]
      : received
        ? "Đang đưa xe về kho"
        : delivered
          ? "Xe đã giao, đang thuê"
          : b.dispatchReady
            ? "Xe sẵn sàng xuất giao"
            : "Xe chưa sẵn sàng xuất giao";
    let html = `<section class="logistics-item" id="item-${esc(b.id)}"><h3>${esc(b.vehicle?.name || b.carId)}</h3><p class="logistics-muted">${esc(b.id)} · ${esc(b.renterName)} · ${esc(b.renterPhone)}<br>Thuê: ${esc(b.pickupDate)} ${esc(b.pickupTime)} → ${esc(b.returnDate)} ${esc(b.returnTime)}</p><div class="logistics-inline"><span class="logistics-badge">${b.status === "pending" ? "Chờ xác nhận giữ chỗ" : b.status === "confirmed" ? "Đơn đã xác nhận" : b.status === "completed" ? "Đã tất toán" : b.status === "ongoing" ? "Đang thuê / chờ tất toán" : b.status === "cancelled" ? "Đơn đã hủy" : "Đơn hết hạn"}</span><span class="logistics-badge">${physical}</span>${overdue ? '<span class="logistics-badge warn">Quá hạn, chưa nhận lại từ khách</span>' : ""}</div>`;
    if (
      admin &&
      ["pending", "confirmed"].includes(b.status) &&
      !b.tasks.some(
        (t) =>
          t.type === "DELIVERY" &&
          ["IN_PROGRESS", "COMPLETED"].includes(t.status),
      )
    )
      html += `<button data-ready="${esc(b.id)}" data-ready-value="${!b.dispatchReady}">${b.dispatchReady ? "Đánh dấu xe chưa sẵn sàng" : "Xác nhận xe sẵn sàng xuất giao"}</button>`;
    html += comparison(b);
    for (const task of b.tasks) html += taskView(task, b);
    const pendingRequest = b.returnRequests.find((r) => r.status === "PENDING");
    for (const r of b.returnRequests) {
      html += `<p class="logistics-muted">Yêu cầu trả #${r.id}: ${dt(r.scheduled_start)} → ${dt(r.scheduled_end)} · ${esc(r.address)} · ${r.status === "PENDING" ? "Chờ điều phối" : r.status === "APPROVED" ? "Đã lập lịch" : "Đã từ chối"}${r.note ? " · " + esc(r.note) : ""}${r.resolution ? " · " + esc(r.resolution) : ""}</p>`;
      if (admin && r.status === "PENDING")
        html += `<details><summary>Duyệt và phân công yêu cầu trả #${r.id}</summary>${planForm(b, "PICKUP", null, r)}<button class="danger" data-reject-return="${r.id}">Từ chối kèm lý do</button></details>`;
    }
    if (admin && b.status === "confirmed" && !active("DELIVERY"))
      html += `<details><summary>${b.tasks.some((t) => t.type === "DELIVERY") ? "Lập lần giao mới" : "Lập lịch giao xe"}</summary>${planForm(b, "DELIVERY")}</details>`;
    if (admin && delivered && !active("PICKUP") && !pendingRequest)
      html += `<details><summary>Lập lịch thu hồi</summary>${planForm(b, "PICKUP")}</details>`;
    if (
      b.userId === user.id &&
      delivered &&
      !active("PICKUP") &&
      !pendingRequest
    ) {
      const start = new Date(
        Math.max(
          +new Date(b.returnDate + "T" + b.returnTime),
          Date.now() + 3600000,
        ),
      );
      html += `<details><summary>Đề nghị lịch trả / trả sớm xe này</summary><form class="logistics-form" data-logistics-form>${hidden("operation", "requestReturn")}${hidden("bookingId", b.id)}${input("scheduledStart", "Bắt đầu dự kiến", local(start), "datetime-local")}${input("scheduledEnd", "Kết thúc dự kiến", local(new Date(+start + 3600000)), "datetime-local")}${select("mode", "Hình thức trả", Object.entries(modes), "AT_STORE")}${input("address", "Địa chỉ trả", b.vehicle?.address || "")}<label class="full">Ghi chú<textarea name="note" maxlength="2000"></textarea></label>${submit("Gửi đề nghị trả xe")}</form></details>`;
    }
    html += "</section>";
    return html;
  }
  function multipleReturn(items) {
    const eligible = items.filter(
      (b) =>
        b.userId === user.id &&
        b.tasks.some(
          (t) => t.type === "DELIVERY" && t.status === "COMPLETED",
        ) &&
        !b.tasks.some(
          (t) =>
            t.type === "PICKUP" && !["FAILED", "CANCELLED"].includes(t.status),
        ) &&
        !b.returnRequests.some((r) => r.status === "PENDING"),
    );
    if (eligible.length < 2) return "";
    const start = new Date(Date.now() + 3600000);
    return `<details><summary>Đề nghị trả một phần / toàn bộ xe</summary><form class="logistics-form" data-return-many><fieldset class="full"><legend>Chọn xe muốn trả</legend>${eligible.map((b) => `<label style="display:flex;align-items:center;gap:8px"><input type="checkbox" name="bookingIds" value="${esc(b.id)}" checked>${esc(b.vehicle?.name || b.id)}</label>`).join("")}</fieldset>${input("scheduledStart", "Bắt đầu dự kiến", local(start), "datetime-local")}${input("scheduledEnd", "Kết thúc dự kiến", local(new Date(+start + 3600000)), "datetime-local")}${select("mode", "Hình thức trả", Object.entries(modes), "AT_STORE")}${input("address", "Địa chỉ trả", eligible[0].vehicle?.address || "")}<label class="full">Ghi chú<textarea name="note" maxlength="2000"></textarea></label>${submit("Gửi đề nghị trả các xe đã chọn")}</form></details>`;
  }
  function drawOrders() {
    const orderFilter = new URLSearchParams(location.search).get("order");
    const orderList = document.getElementById("logistics-orders");
    const itemMatches = (b) => {
      if (
        !JSON.stringify([b.id, b.renterName, b.vehicle?.name, b.rentalOrderId])
          .toLowerCase()
          .includes(keyword)
      )
        return false;
      if (filter === "overdue")
        return (
          b.tasks.some(
            (t) => t.type === "DELIVERY" && t.status === "COMPLETED",
          ) &&
          !b.tasks.some(
            (t) =>
              t.type === "PICKUP" &&
              ["RECEIVED", "COMPLETED"].includes(t.status),
          ) &&
          new Date(b.returnDate + "T" + b.returnTime) < new Date()
        );
      return !filter || b.tasks.some((t) => t.status === filter);
    };
    orderList.innerHTML =
      bundle.orders
        .filter((o) => !orderFilter || o.order_id === orderFilter)
        .map((o) => {
          const items = bundle.items.filter(
            (b) => b.rentalOrderId === o.order_id && itemMatches(b),
          );
          if (!items.length) return "";
          const contract = o.contract;
          return `<article class="logistics-order"><div class="logistics-order-heading"><h2>${esc(o.order_id)} · ${o.label}</h2><p>${o.total_vehicles} xe · Đã giao ${o.delivered_vehicles} · Đã nhận, chưa về kho ${o.received_not_at_depot} · Đã về kho ${o.returned_vehicles}${o.overdue_vehicles ? " · Quá hạn " + o.overdue_vehicles : ""}</p><p>Hợp đồng tham chiếu: ${contract ? esc(contract.reference) + " · " + esc(contract.status) : "Chưa có"}${contract?.signed_at ? " · Ghi nhận ký: " + dt(contract.signed_at) : ""}</p>${admin ? `<details><summary>Ghi nhận trạng thái hợp đồng</summary><p class="logistics-muted">Chỉ ghi nhận mã/trạng thái từ hợp đồng đã xử lý bên ngoài. Đây không phải thao tác ký thay khách. Không sửa sau khi đã dùng để xuất giao.</p><form class="logistics-form" data-logistics-form>${hidden("operation", "contract")}${hidden("orderId", o.order_id)}${input("reference", "Mã hợp đồng", contract?.reference || "")}${select("status", "Trạng thái", Object.entries({ DRAFT: "Bản nháp", PENDING: "Chờ ký", SIGNED: "Đã ký bởi khách của đơn", CANCELLED: "Đã hủy" }), contract?.status || "PENDING")}${submit("Lưu tham chiếu hợp đồng")}</form></details>` : ""}</div>${multipleReturn(items)}${items.map(itemView).join("")}</article>`;
        })
        .join("") ||
      '<div class="logistics-empty">Chưa có công việc phù hợp. Đơn mới xuất hiện tại đây; đơn lịch sử tiếp tục ở Quản lý đơn.</div>';
  }
  function render() {
    const tasks = bundle.items.flatMap((b) => b.tasks);
    const over = bundle.orders.reduce(
      (s, o) => s + Number(o.overdue_vehicles),
      0,
    );
    root.innerHTML = `${admin && bundle.depotVehicles?.length ? `<details open><summary>Xe cần kiểm tra / bảo dưỡng tại kho</summary><div class="logistics-inline">${bundle.depotVehicles.map((v) => `<button data-vehicle-ready="${esc(v.id)}">${esc(v.name)} · ${conditions[v.availability_state]} → Đã xử lý, cho nhận đơn</button>`).join("")}</div></details>` : ""}<div class="logistics-summary">${[
      [
        tasks.filter((t) => ["PLANNED", "ASSIGNED"].includes(t.status)).length,
        "Công việc chờ thực hiện",
      ],
      [
        tasks.filter((t) => t.status === "IN_PROGRESS").length,
        "Đang thực hiện",
      ],
      [
        tasks.filter((t) => t.status === "RECEIVED").length,
        "Đã nhận, chưa về kho",
      ],
      [over, "Xe quá hạn chưa nhận lại"],
    ]
      .map(([n, t]) => `<div><strong>${n}</strong><span>${t}</span></div>`)
      .join(
        "",
      )}</div>${admin ? `<details><summary>Nhân sự giao nhận</summary><div class="logistics-inline">${bundle.employees.map((e) => `<button data-employee="${e.id}" data-active="${!e.logistics_active}">${esc(e.name || e.email)} · ${e.logistics_active ? "Đang hoạt động" : "Tạm ngừng"}</button>`).join("")}</div></details>` : ""}<div class="logistics-tools"><input id="logistics-search" placeholder="Tìm mã đơn, khách, xe…" aria-label="Tìm công việc" value="${esc(keyword)}"><select id="logistics-filter" aria-label="Lọc trạng thái"><option value="">Tất cả công việc</option>${Object.entries(
      status,
    )
      .map(
        ([k, v]) =>
          `<option value="${k}" ${filter === k ? "selected" : ""}>${v}</option>`,
      )
      .join(
        "",
      )}<option value="overdue" ${filter === "overdue" ? "selected" : ""}>Xe quá hạn</option></select><a class="action-link" href="logistics.html">Xem tất cả đơn</a></div><div id="logistics-orders"></div>`;
    drawOrders();
    document
      .getElementById("logistics-search")
      .addEventListener("input", (e) => {
        keyword = e.target.value.toLowerCase();
        drawOrders();
      });
    document
      .getElementById("logistics-filter")
      .addEventListener("change", (e) => {
        filter = e.target.value;
        drawOrders();
      });
  }
  async function reload() {
    bundle = await MiCar.api("logistics");
    render();
  }
  async function perform(payload, source = null) {
    if (saving) return;
    saving = true;
    feedback.textContent = "";
    const message = source?.querySelector(".logistics-message");
    if (message) message.textContent = "Đang lưu…";
    root.querySelectorAll("button").forEach((b) => (b.disabled = true));
    try {
      await MiCar.api("logistics", payload);
      await reload();
      MiCar.showToast("Đã cập nhật giao nhận xe.");
    } catch (error) {
      MiCar.showToast(error.message, "error");
      if (message && message.isConnected) message.textContent = error.message;
      else feedback.textContent = error.message;
    } finally {
      saving = false;
      root.querySelectorAll("button").forEach((b) => (b.disabled = false));
    }
  }
  root.addEventListener("submit", async (event) => {
    const form = event.target;
    if (
      !form.matches(
        "[data-logistics-form],[data-photo-form],[data-return-many]",
      )
    )
      return;
    event.preventDefault();
    if (form.matches("[data-return-many]")) {
      const fields = new FormData(form);
      return perform(
        {
          ...Object.fromEntries(fields),
          operation: "requestReturns",
          bookingIds: fields.getAll("bookingIds"),
        },
        form,
      );
    }
    if (form.matches("[data-logistics-form]"))
      return perform(Object.fromEntries(new FormData(form)), form);
    if (saving) return;
    saving = true;
    const output = form.querySelector(".logistics-message");
    let saved = 0;
    root.querySelectorAll("button").forEach((b) => (b.disabled = true));
    try {
      const files = [...form.elements.photos.files];
      const task = bundle.items
        .flatMap((b) => b.tasks)
        .find((t) => String(t.id) === form.elements.taskId.value);
      if (files.length + task.photos.length > 10)
        throw new Error("Tối đa 10 ảnh/biên bản.");
      if (
        files.some(
          (f) =>
            !["image/jpeg", "image/png", "image/webp"].includes(f.type) ||
            f.size > 5 * 1024 * 1024,
        )
      )
        throw new Error("Mỗi ảnh JPG/PNG/WebP tối đa 5 MB.");
      for (const file of files) {
        output.textContent =
          "Đang tải " + (saved + 1) + "/" + files.length + "…";
        const data = new FormData();
        data.append("taskId", form.elements.taskId.value);
        data.append("caption", form.elements.caption.value);
        data.append("photo", file);
        await MiCar.uploadLogisticsPhoto(data);
        saved++;
      }
      await reload();
      MiCar.showToast("Đã lưu " + saved + " ảnh.");
    } catch (error) {
      output.textContent =
        (saved ? "Đã lưu " + saved + " ảnh. " : "") + error.message;
      if (saved) {
        form.elements.photos.value = "";
      }
    } finally {
      saving = false;
      root.querySelectorAll("button").forEach((b) => (b.disabled = false));
    }
  });
  root.addEventListener("click", async (event) => {
    const button = event.target.closest("button");
    if (!button || saving) return;
    if (button.dataset.vehicleReady) {
      if (!window.confirm("Đã kiểm tra/bảo dưỡng xong và cho xe nhận đơn mới?"))
        return;
      return perform({
        operation: "vehicleReady",
        carId: button.dataset.vehicleReady,
      });
    }
    if (button.dataset.ready)
      return perform({
        operation: "ready",
        bookingId: button.dataset.ready,
        ready: button.dataset.readyValue === "true",
      });
    if (button.dataset.employee)
      return perform({
        operation: "employeeActive",
        employeeId: button.dataset.employee,
        active: button.dataset.active === "true",
      });
    if (button.dataset.confirmTask) {
      if (
        !window.confirm(
          "Tôi đã kiểm tra số km, nhiên liệu, tình trạng, phụ kiện và ảnh. Sau xác nhận, biên bản sẽ bị khóa. Tiếp tục?",
        )
      )
        return;
      return perform({
        operation: "confirm",
        taskId: button.dataset.confirmTask,
        role: button.dataset.confirmRole,
      });
    }
    if (button.dataset.rejectReturn) {
      const reason = window.prompt("Lý do từ chối đề nghị trả xe:");
      if (!reason?.trim()) return;
      return perform({
        operation: "rejectReturn",
        requestId: button.dataset.rejectReturn,
        reason,
      });
    }
    if (button.dataset.transition) {
      const next = button.dataset.transition;
      let reason = "";
      if (["FAILED", "CANCELLED"].includes(next)) {
        reason = window.prompt("Lý do " + status[next].toLowerCase() + ":");
        if (!reason?.trim()) return;
      } else if (!window.confirm(button.textContent + "?")) return;
      return perform({
        operation: "transition",
        taskId: button.dataset.taskId,
        status: next,
        reason,
      });
    }
  });
  document.getElementById("reload-logistics").addEventListener("click", () => {
    if (!saving) reload().catch((e) => (feedback.textContent = e.message));
  });
  await reload();
})().catch((error) => {
  document.getElementById("logistics-feedback").textContent = error.message;
});
