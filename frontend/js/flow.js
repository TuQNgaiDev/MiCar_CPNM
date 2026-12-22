(async () => {
  await (window.MICAR_WORKSPACE_READY || MiCar.initialize());
  const user = MiCar.getCurrentUser(),
    root = document.getElementById("flow-root"),
    esc = MiCar.escapeHTML;
  const work = location.pathname.endsWith("manage.html"),
    admin = user?.role === "admin";
  if (!work) {
    MiCarUI.renderHeader("bookings");
    MiCarUI.renderFooter();
  }
  if (!user || (work && !["admin", "staff"].includes(user.role))) {
    root.innerHTML =
      '<div class="flow-empty">Vui lòng đăng nhập đúng tài khoản.<br><br><a class="flow-button" href="login.html?redirect=' +
      encodeURIComponent(location.pathname.split("/").pop() + location.search) +
      '">Đăng nhập</a></div>';
    return;
  }
  const stages = [
    "Đã xác nhận",
    "Đang phân công",
    "Đang giao",
    "Đã nhận xe",
    "Đang thuê",
    "Đã trả xe",
    "Hoàn thành đơn",
  ];
  const statuses = {
    PLANNED: "Chờ phân công",
    ASSIGNED: "Đã có nhân viên",
    IN_PROGRESS: "Đang thực hiện",
    RECEIVED: "Đã nhận xe trả",
    COMPLETED: "Đã hoàn tất",
    FAILED: "Cần xử lý lại",
    CANCELLED: "Đã hủy",
  };
  const types = { DELIVERY: "Giao xe", PICKUP: "Nhận xe trả" },
    conditions = {
      READY: "Bình thường, sẵn sàng cho thuê",
      NEEDS_INSPECTION: "Cần kiểm tra",
      NEEDS_MAINTENANCE: "Cần bảo dưỡng",
    };
  const dates = (v) =>
    v
      ? new Date(v).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
      : "—";
  const field = (label, value) =>
    `<div><span>${label}</span>${esc(value ?? "—")}</div>`;
  const btn = (op, label, payload = {}, cls = "primary") =>
    `<button type="button" class="${cls}" data-flow-op="${op}" data-payload="${esc(JSON.stringify(payload))}">${label}</button>`;
  const hidden = (k, v) =>
    `<input type="hidden" name="${k}" value="${esc(v)}">`;
  const input = (k, title, v = "", type = "text", attrs = "") =>
    `<label>${title}<input type="${type}" name="${k}" value="${esc(v)}" ${attrs} required></label>`;
  const area = (k, title, v = "") =>
    `<label class="full">${title}<textarea name="${k}" maxlength="${k === "reason" ? 1000 : 2000}" required>${esc(v)}</textarea></label>`;
  const select = (k, title, opts, value = "") =>
    `<label>${title}<select name="${k}" required>${opts.map(([id, name]) => `<option value="${esc(id)}" ${String(id) === String(value) ? "selected" : ""}>${esc(name)}</option>`).join("")}</select></label>`;
  const endForm = (label) =>
    `<button class="primary" type="submit">${label}</button><p class="flow-feedback full" role="status"></p></form>`;
  let bundle,
    selected = new URLSearchParams(location.search).get("id") || "",
    tab = "open",
    search = "",
    busy = false,
    dirty = false;
  const current = (b, type) =>
    [...b.tasks]
      .reverse()
      .find(
        (t) => t.type === type && !["FAILED", "CANCELLED"].includes(t.status),
      );
  function phase(b) {
    if (b.status === "completed") return 6;
    if (b.status === "cancelled" || b.status === "expired") return -2;
    if (
      b.customerReturnedAt ||
      b.tasks.some(
        (t) =>
          t.type === "PICKUP" && ["RECEIVED", "COMPLETED"].includes(t.status),
      )
    )
      return 5;
    if (b.receivedAt || b.status === "ongoing") return 4;
    const d = current(b, "DELIVERY");
    if (d?.started_at || b.deliveryStartedAt) return 2;
    if (b.status === "confirmed") return 1;
    return -1;
  }
  function overdue(b) {
    if (["cancelled", "expired", "completed", "pending"].includes(b.status))
      return "";
    if (
      b.status === "confirmed" &&
      Date.parse(b.pickupDate + "T" + b.pickupTime + "+07:00") < Date.now()
    )
      return "Quá giờ giao xe";
    if (
      b.status === "ongoing" &&
      !b.customerReturnedAt &&
      !b.returnReceiptAt &&
      !b.returnedAt &&
      Date.parse(b.returnDate + "T" + b.returnTime) < Date.now()
    )
      return "Quá giờ trả xe";
    return "";
  }
  function label(b) {
    const p = phase(b);
    if (p === 1 && current(b, "DELIVERY")?.employee_id && !b.cancelRequested)
      return "Đã phân công";
    if (b.cancelRequested) return "Chờ xử lý hủy đơn";
    return p === -2
      ? b.status === "cancelled"
        ? "Đã hủy"
        : "Hết hạn giữ chỗ"
      : p < 0
        ? "Chờ xác nhận chuyển khoản"
        : stages[p];
  }
  function timeline(b) {
    const p = phase(b);
    const d = current(b, "DELIVERY");
    const eventAt = (...actions) =>
      (b.events || []).find((e) => actions.includes(e.action))?.created_at;
    const received = b.receivedAt || eventAt("customer_received");
    const finished = eventAt("staffUpdate:complete", "order_completed");
    const assignedAt = [...(b.events || [])].reverse().find((event) => {
      if (!["assigned_delivery", "auto_assigned"].includes(event.action))
        return false;
      const data =
        typeof event.data === "string" ? JSON.parse(event.data) : event.data;
      return data?.type === "DELIVERY";
    })?.created_at;
    const times = [
      b.confirmedAt || eventAt("demo_confirmed", "staffUpdate:confirm"),
      d?.employee_id
        ? assignedAt
        : b.confirmedAt || eventAt("demo_confirmed", "staffUpdate:confirm"),
      d?.started_at ||
        b.deliveryStartedAt ||
        eventAt("delivery_started", "staffUpdate:start"),
      received,
      received,
      b.customerReturnedAt || b.returnedAt || eventAt("customer_returned"),
      b.settledAt || finished,
    ];
    return `<ol class="flow-timeline" aria-label="Tiến độ đơn thuê">${stages.map((s, n) => `<li class="${p >= n ? "done" : ""} ${p === n ? "current" : ""}" ${p === n ? 'aria-current="step"' : ""}><b>${p >= n ? "✓" : n + 1}</b><div>${n === 1 && d?.employee_id ? "Đã phân công" : s}${times[n] ? "<small>" + dates(times[n]) + "</small>" : ""}</div></li>`).join("")}</ol>`;
  }
  function report(t) {
    const i = t.inspection;
    if (!i)
      return '<p class="flow-muted">Biên bản sẽ xuất hiện khi nhân viên kiểm tra xe.</p>';
    return `<div class="flow-table"><table><tbody><tr><th>Số km</th><td>${esc(i.odometer_km)} km</td><th>Nhiên liệu / pin</th><td>${esc(i.fuel_percent)}%</td></tr>${[
      ["Tình trạng", i.condition_note],
      ["Phụ kiện", i.accessories_note],
      ["Hư hỏng", i.damage_note],
    ]
      .map(
        ([title, value]) =>
          `<tr><th>${title}</th><td colspan="3">${esc(value)}</td></tr>`,
      )
      .join("")}</tbody></table></div><div class="flow-gallery">${t.photos
      .map((p) => {
        const url = `api/index.php?action=logisticsPhoto&taskId=${encodeURIComponent(t.id)}&photoId=${encodeURIComponent(p.id)}`;
        return `<figure><a href="${url}" target="_blank" rel="noopener"><img src="${url}" alt="Ảnh tình trạng xe" loading="lazy"></a><figcaption>${esc(p.caption)} ${dates(p.created_at)}</figcaption></figure>`;
      })
      .join("")}</div>`;
  }
  function comparison(b) {
    const d = b.tasks.find(
      (t) => t.type === "DELIVERY" && t.status === "COMPLETED",
    )?.inspection;
    const r = [...b.tasks]
      .reverse()
      .find((t) => t.type === "PICKUP" && t.inspection)?.inspection;
    if (!d || !r) return "";
    return `<details open><summary>Đối chiếu lúc giao và lúc trả</summary><div class="flow-table"><table><thead><tr><th>Thông tin</th><th>Lúc giao</th><th>Lúc trả</th></tr></thead><tbody>${[
      ["Số km", "odometer_km"],
      ["Nhiên liệu / pin (%)", "fuel_percent"],
      ["Tình trạng", "condition_note"],
      ["Phụ kiện", "accessories_note"],
      ["Hư hỏng", "damage_note"],
    ]
      .map(
        ([title, k]) =>
          `<tr><td>${title}</td><td>${esc(d[k])}</td><td>${esc(r[k])}</td></tr>`,
      )
      .join("")}</tbody></table></div></details>`;
  }
  function assign(t, b) {
    if (
      !admin ||
      !["PLANNED", "ASSIGNED"].includes(t.status) ||
      (t.type === "DELIVERY" && b.cancelRequested) ||
      (t.type === "PICKUP" &&
        b.returnRequests.some((q) => q.status === "PENDING"))
    )
      return "";
    return `<form class="flow-form" data-flow-form>${hidden("operation", "assign")}${hidden("taskId", t.id)}${select("employeeId", "Nhân viên trống theo lịch đơn", [["", "Chọn nhân viên"], ...t.availableEmployees.map((e) => [e.id, e.name || e.email])], t.employee_id || "")}${endForm(t.employee_id ? "Đổi nhân viên" : "Chỉ định nhân viên")}<p class="flow-muted">${t.availableEmployees.length ? "Lịch và địa chỉ đã lấy từ đơn; chỉ chọn nhân viên." : "Chưa có nhân viên phù hợp. Hệ thống không phân công chồng lịch."}${t.type === "DELIVERY" ? " Sau 60 phút từ lúc tạo đơn, hệ thống tự tìm nhân viên trống." : ""}</p>`;
  }
  function workerTask(t, b) {
    if (t.status === "COMPLETED")
      return `<details class="flow-step"><summary>${types[t.type]} · Đã xác nhận</summary>${report(t)}</details>`;
    const employee = String(t.employee_id) === user.id;
    const sent = t.confirmations.some((c) => c.role === "EMPLOYEE");
    let html = `<div class="flow-step" data-task="${t.id}"><h3>${types[t.type]} <span class="flow-pill">${statuses[t.status]}</span></h3><div class="flow-info">${field("Thời gian", dates(t.scheduled_start))}${field("Nhân viên", t.employee_name || "Đang chờ phân công")}${field("Địa điểm", t.address)}${field("Liên hệ", (b.renterName || "") + " · " + b.renterPhone)}</div>${assign(t, b)}${t.type === "DELIVERY" ? '<p class="flow-muted">Có thể giao và xác nhận nhận xe sớm tối đa 2 tiếng so với lịch hẹn; giờ thuê và tiền thuê đã đặt không thay đổi.</p>' : t.type === "PICKUP" && t.mode === "AT_STORE" ? '<p class="flow-muted">Khách đến cửa hàng sớm: nhân viên được phân công có thể tiếp nhận ngay khi đơn đang thuê, không cần đổi lịch trả. Vẫn lập biên bản và chờ khách xác nhận.</p>' : ""}`;
    const earlyStoreReturn =
      t.type === "PICKUP" && t.mode === "AT_STORE" && b.status === "ongoing";
    const startsAt = earlyStoreReturn
      ? 0
      : Math.max(
          Date.parse(t.scheduled_start),
          t.type === "DELIVERY"
            ? Date.parse(b.pickupDate + "T" + b.pickupTime + "+07:00")
            : 0,
        ) - (t.type === "DELIVERY" ? 2 * 3600000 : 0);
    const night =
      (b.feePolicy?.version || 1) >= 2 &&
      t.mode === "AT_ADDRESS" &&
      !MiCar.serviceOpen(new Date());
    const waiting =
      startsAt > Date.now() ||
      (t.type === "DELIVERY" && !!b.availabilityWarning);
    const paused =
      (t.type === "DELIVERY" && b.cancelRequested) ||
      (t.type === "PICKUP" &&
        b.returnRequests.some((q) => q.status === "PENDING"));
    if (paused && t.status === "ASSIGNED")
      html +=
        '<p class="flow-notice">Đang chờ điều phối xử lý yêu cầu của khách trước khi bắt đầu.</p>';
    if (employee && t.status === "ASSIGNED" && waiting)
      html += `<p class="flow-notice">${t.type === "DELIVERY" && b.availabilityWarning ? esc(b.availabilityWarning) : "Chưa đến lịch bắt đầu: " + dates(new Date(startsAt).toISOString()) + "."}</p>`;
    if (employee && t.status === "ASSIGNED" && night)
      html +=
        '<p class="flow-notice">Không giao/nhận tận nơi từ 22:00 đến trước 05:00. Liên hệ điều phối để sắp xếp giờ phù hợp.</p>';
    if (employee && t.status === "ASSIGNED" && !paused && !waiting && !night)
      html += btn(
        "start",
        t.type === "DELIVERY" ? "Bắt đầu giao xe" : "Bắt đầu nhận xe trả",
        {
          taskId: t.id,
        },
      );
    if (employee && t.status === "IN_PROGRESS" && !sent) {
      const i = t.inspection;
      html += `<h3>Kiểm tra tình trạng xe</h3><form class="flow-form" data-report>${hidden("taskId", t.id)}${input("odometerKm", "Số km trên đồng hồ", i?.odometer_km ?? "", "number", 'min="0" step="0.1"')}${input("fuelPercent", "Nhiên liệu / pin (%)", i?.fuel_percent ?? "", "number", 'min="0" max="100" step="1"')}${area("conditionNote", "Tình trạng xe", i?.condition_note ?? "")}${area("accessoriesNote", "Phụ kiện / giấy tờ", i?.accessories_note ?? "")}${area("damageNote", "Hư hỏng / vết xước", i?.damage_note ?? "Không có")}
      ${
        t.type === "PICKUP" && b.feePolicy
          ? select(
              "dirty",
              "Xe có bẩn, cần vệ sinh?",
              [
                ["0", "Không tính phí vệ sinh"],
                ["1", "Xe bẩn · vệ sinh 200.000đ"],
              ],
              b.feeAssessment?.cleaningFee ? "1" : "0",
            ) +
            input(
              "damageFee",
              "Chi phí thiệt hại (đ)",
              b.feeAssessment?.damageFee || 0,
              "number",
              'min="0" max="100000000" step="1"',
            ) +
            '<p class="flow-muted full">Nếu tính phí thiệt hại: ghi rõ trong mục Hư hỏng / vết xước và chọn ảnh đối chiếu. Khách được kiểm tra và xác nhận.</p>'
          : ""
      }
      ${t.type === "PICKUP" && (b.feePolicy?.version || 1) >= 2 ? `<p class="full flow-muted">Nhiên liệu so với biên bản giao hụt trên 30 điểm %: tính toàn bộ mức hụt × ${MiCar.formatVND(b.feePolicy.fuelRate)}/điểm %. Phí được tính tự động khi gửi biên bản.</p>` : ""}
      <label class="full">Ảnh tình trạng · JPG/PNG/WebP, tối đa 5 MB/ảnh, 10 ảnh/biên bản<input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple ${t.photos.length ? "" : "required"}></label><div data-photo-preview class="flow-gallery full"></div><label class="full">Chú thích ảnh<input name="caption" maxlength="1000"></label>${t.type === "PICKUP" && t.mode === "AT_STORE" ? select("condition", "Tình trạng nhận tại cửa hàng", [["", "Chọn tình trạng xe"], ...Object.entries(conditions)], "") : ""}${t.photos.length ? `<p class="full flow-muted">Đã nhận ${t.photos.length} ảnh từ lần gửi trước; chỉ chọn thêm nếu cần.</p>` : ""}<p class="full flow-muted">Gửi biên bản đồng nghĩa bạn xác nhận thông tin. Hệ thống lưu thông tin và ảnh rồi gửi cho khách, không cần thao tác lưu riêng.</p>${endForm("Gửi biên bản cho khách xác nhận")}`;
      html += `<details><summary>Không thể thực hiện?</summary><form class="flow-form" data-flow-form>${hidden("operation", "failed")}${hidden("taskId", t.id)}${area("reason", "Lý do không thể thực hiện")}${endForm("Báo điều phối xử lý")}</details>`;
    } else {
      html += report(t);
      if (sent && t.status === "IN_PROGRESS")
        html +=
          '<p class="flow-notice">Đã gửi biên bản. Chờ khách kiểm tra và xác nhận; không cần bấm hoàn tất giao riêng.</p>';
    }
    if (employee && t.status === "RECEIVED")
      html += `<form class="flow-form" data-flow-form>${hidden("operation", "depot")}${hidden("taskId", t.id)}${select("condition", "Tình trạng xe khi về cửa hàng", [["", "Chọn tình trạng xe"], ...Object.entries(conditions)], "")}${endForm("Xác nhận xe đã về cửa hàng")}`;
    return html + "</div>";
  }
  function customerTask(t, b) {
    if (t.status === "COMPLETED" || t.status === "RECEIVED")
      return `<details class="flow-step"><summary>${t.type === "DELIVERY" ? "Biên bản giao xe" : "Biên bản nhận xe trả"} · Đã xác nhận</summary>${report(t)}<p class="flow-muted">Biên bản được giữ nguyên để đối chiếu.</p></details>`;
    const sent = t.confirmations.some((c) => c.role === "EMPLOYEE");
    if (!sent && t.status === "IN_PROGRESS")
      return '<p class="flow-notice">Nhân viên đang kiểm tra xe và chuẩn bị biên bản.</p>';
    if (!t.inspection) return "";
    let html = `<section class="flow-step"><h3>${t.type === "DELIVERY" ? "Biên bản giao xe" : "Biên bản nhận xe trả"}</h3>${report(t)}`;
    if (sent && t.status === "IN_PROGRESS")
      html += `<div class="flow-notice">Kiểm tra thông tin và ảnh. Chỉ xác nhận khi tình trạng xe đúng với thực tế.</div><div class="flow-actions">${btn("customerConfirm", t.type === "DELIVERY" ? "Xác nhận nhận xe" : "Xác nhận đã trả xe", { taskId: t.id, expectedFeeTotal: t.type === "PICKUP" ? b.feeAssessment?.total || 0 : 0 })}</div><details><summary>Thông tin chưa đúng? Yêu cầu kiểm tra lại</summary><form class="flow-form" data-flow-form>${hidden("operation", "review")}${hidden("taskId", t.id)}${area("reason", "Nội dung cần nhân viên kiểm tra lại")}${endForm("Gửi yêu cầu kiểm tra lại")}</details>`;
    else
      html +=
        '<p class="flow-muted">Biên bản đã xác nhận, được giữ nguyên để đối chiếu.</p>';
    return html + "</section>";
  }
  function feePanel(b) {
    const f = b.feeAssessment;
    if (!f) return "";
    return `<section class="flow-panel"><h2>Đối chiếu phụ phí trả xe</h2><p class="flow-muted">Mốc nhận trả: ${dates(f.receivedAt)}. ${b.customerReturnedAt ? "Khách đã xác nhận." : "Khách kiểm tra các khoản dưới đây trước khi xác nhận biên bản; nếu chưa đúng, yêu cầu kiểm tra lại."}</p><div class="flow-info">${field("Quãng đường / giới hạn", f.distanceKm + " / " + f.includedKm + " km")}${field("Vượt km tính phí", f.excessKm + " km · " + MiCar.formatVND(f.kmFee))}${field("Trễ lịch trả", f.lateMinutes + " phút · " + (f.chargedDays || 0) + " ngày + " + f.chargedHours + " giờ tính phí · " + MiCar.formatVND(f.timeFee))}${field("Nhiên liệu hụt", (f.fuelLoss || 0) + " điểm % · " + MiCar.formatVND(f.fuelFee || 0))}${field("Vệ sinh xe", MiCar.formatVND(f.cleaningFee || 0))}${field("Thiệt hại", MiCar.formatVND(f.damageFee || 0))}${field("Nội dung thiệt hại", f.damageReason || "Không có")}${field("Tổng phụ phí", MiCar.formatVND(f.total))}${field("Tổng tiền sau đối chiếu", MiCar.formatVND(b.totalAmount + f.total))}</div><p class="flow-muted">${b.surchargePaid ? "Đã thu phụ phí." : f.total > 0 ? "Chưa thu phụ phí." : "Không phát sinh phụ phí."}</p></section>`;
  }
  const local = (v) => {
    const d = new Date(v);
    return new Date(+d + 7 * 3600000).toISOString().slice(0, 16);
  };

  function requestReturn(b) {
    const pending = b.returnRequests.find((r) => r.status === "PENDING");
    const pickup = current(b, "PICKUP");
    if (pickup && !["PLANNED", "ASSIGNED"].includes(pickup.status)) return "";
    const lastRequest = b.returnRequests[0];
    const saved = pending || pickup || lastRequest;
    const start = saved?.scheduled_start
      ? new Date(saved.scheduled_start)
      : new Date(
          Math.max(
            +new Date(b.returnDate + "T" + b.returnTime + "+07:00"),
            Date.now() + 3600000,
          ),
        );
    const chosen = local(start);
    const duration = saved?.scheduled_end
      ? Math.max(60000, +new Date(saved.scheduled_end) - +start)
      : 3600000;
    const scheduled = pickup
      ? `<p class="flow-muted">Lịch nhận xe trả hiện tại: ${dates(pickup.scheduled_start)} · ${esc(pickup.address)} · ${esc(pickup.employee_name || "Đang phân công nhân viên")}.</p>`
      : "";
    const form = `<details ${pending || pickup ? "" : "open"}><summary>${pending ? "Sửa đề nghị trả xe" : pickup ? "Đề nghị đổi lịch nhận xe trả" : "Chọn lịch trả xe / trả sớm"}</summary><p class="flow-muted">Bạn có thể chọn ngày, giờ trả sớm hơn lịch thuê. Điều phối sẽ duyệt và sắp xếp nhận xe; tiền thuê đã chốt được giữ nguyên.</p><form class="flow-form" data-return-address data-return-duration="${duration}" data-store-address="${esc(b.vehicle?.address || "")}" data-customer-address="${esc(saved?.mode === "AT_ADDRESS" ? saved.address : b.deliveryMode === "delivery" ? b.deliveryAddress || "" : user.address || "")}" ${pending ? "data-flow-form" : "data-return"}>${hidden("operation", pending ? "editReturn" : "requestReturn")}${pending ? hidden("requestId", pending.id) + hidden("requestUpdatedAt", pending.updated_at) : hidden("bookingId", b.id)}${input("returnDate", "Ngày trả xe mong muốn", chosen.slice(0, 10), "date", `min="${local(Date.now()).slice(0, 10)}"`)}${input("returnTime", "Giờ trả xe mong muốn", chosen.slice(11), "time", 'step="60"')}${hidden("scheduledStart", chosen)}${hidden("scheduledEnd", local(+start + duration))}${select(
      "mode",
      "Hình thức",
      [
        ["AT_STORE", "Trả tại cửa hàng"],
        ["AT_ADDRESS", "Nhân viên đến nhận"],
      ],
      saved?.mode || "AT_STORE",
    )}${input("address", "Địa chỉ nhận/trả xe", saved?.address || b.vehicle?.address || "")}<p data-return-preview class="full flow-muted"></p><label class="full">Ghi chú<textarea name="note" maxlength="2000">${esc(pending?.note || "")}</textarea></label>${endForm(pending ? "Lưu thay đổi đề nghị" : "Gửi đề nghị trả xe")}</details>`;
    if (pending)
      return `<div class="flow-step">${scheduled}<p class="flow-notice">Đang chờ điều phối duyệt lịch trả: ${dates(pending.scheduled_start)} · ${esc(pending.address)}. ${pickup ? "Lịch hiện tại được giữ lại; tạm chờ xử lý đề nghị mới trước khi nhận xe." : ""}</p>${form}<div class="flow-actions">${btn("withdrawReturn", "Rút đề nghị trả xe", { requestId: pending.id, requestUpdatedAt: pending.updated_at }, "")}</div></div>`;
    return (
      (lastRequest && ["REJECTED", "WITHDRAWN"].includes(lastRequest.status)
        ? `<p class="flow-muted">Đề nghị trước: ${lastRequest.status === "WITHDRAWN" ? "Khách đã rút" : esc(lastRequest.resolution || "Đã từ chối")}.</p>`
        : "") +
      scheduled +
      form
    );
  }
  function cancellation(b, owner) {
    if (b.historic) return "";
    const started = b.tasks.some((t) => t.type === "DELIVERY" && t.started_at);
    let html = "";
    if (b.cancelRequested) {
      html += `<p class="flow-notice">Đang chờ admin xử lý yêu cầu hủy. Tạm dừng phân công/bắt đầu giao xe.</p><p class="flow-muted">Lý do: ${esc(b.cancelReason)}</p>`;
      if (admin)
        html += `<form class="flow-form" data-flow-form>${hidden("operation", "cancelDecision")}${hidden("bookingId", b.id)}${hidden("cancelRequestedAt", b.cancelRequestedAt)}${select(
          "decision",
          "Quyết định",
          [
            ["approve", "Duyệt hủy đơn"],
            ["reject", "Từ chối yêu cầu hủy"],
          ],
        )}${area("reason", "Lý do xử lý")}${endForm("Lưu quyết định")}</form>`;
    } else if (
      owner &&
      ["pending", "confirmed"].includes(b.status) &&
      !started
    ) {
      html += `<details><summary>${b.status === "pending" ? "Hủy đơn thuê" : "Yêu cầu hủy đơn"}</summary><p class="flow-muted">Đơn chưa xác nhận được hủy ngay. Đơn đã xác nhận cần admin duyệt trước khi bắt đầu giao xe.</p><form class="flow-form" data-flow-form>${hidden("operation", "requestCancel")}${hidden("bookingId", b.id)}${area("reason", "Lý do hủy")}${endForm(b.status === "pending" ? "Xác nhận hủy đơn" : "Gửi yêu cầu hủy")}</form></details>`;
    }
    if (b.cancelResolution)
      html += `<p class="flow-muted">Xử lý yêu cầu hủy: ${esc(b.cancelResolution)}</p>`;
    if (b.status === "cancelled") {
      html += `<p class="flow-muted">Lý do hủy: ${esc(b.cancelReason || "—")}. Khoản hoàn theo chính sách: ${MiCar.formatVND(b.refundAmount || 0)}. ${b.demoPayment ? "Nhân viên kiểm tra và ghi nhận hoàn tiền theo chính sách." : ""}</p>`;
      if (b.paymentStatus === "refunded")
        html += '<p class="flow-notice">Đã ghi nhận hoàn khoản thanh toán.</p>';
      else if (admin && b.paymentStatus === "paid" && b.refundAmount > 0)
        html += btn("refund", "Ghi nhận đã hoàn tiền (demo)", {
          bookingId: b.id,
        });
    }
    return html
      ? `<section class="flow-panel"><h2>Hủy đơn và xử lý thanh toán</h2>${html}</section>`
      : "";
  }
  const eventLabels = {
    created: "Đã tạo đơn",
    return_fees_assessed: "Đã đối chiếu phụ phí trả xe",
    surcharge_received: "Đã ghi nhận thu phụ phí",
    cancel_requested: "Khách yêu cầu hủy đơn",
    cancel_rejected: "Admin từ chối yêu cầu hủy",
    order_cancelled: "Đã hủy đơn",
    refund_recorded: "Đã ghi nhận hoàn tiền demo",
    return_requested: "Khách gửi đề nghị trả / đổi lịch trả xe",
    return_rejected: "Admin từ chối đề nghị trả / đổi lịch trả xe",
    return_updated: "Khách sửa đề nghị trả xe",
    return_withdrawn: "Khách rút đề nghị trả xe",
    task_retried: "Đã lập lại công việc",

    demo_confirmed: "Đã nhận tiền giữ chỗ và xác nhận đơn",
    assigned_delivery: "Đã phân công nhân viên",
    auto_assigned: "Hệ thống tự phân công nhân viên",
    delivery_started: "Nhân viên bắt đầu giao xe",
    pickup_started: "Nhân viên đến nhận xe trả",
    report_submitted: "Đã gửi biên bản cho khách",
    customer_received: "Khách đã nhận xe → đang thuê",
    customer_returned: "Khách xác nhận đã trả xe",
    return_planned: "Đã sắp xếp nhận xe trả",
    recovery_eta_updated: "Admin cập nhật dự kiến thu hồi xe",
    report_review: "Khách yêu cầu kiểm tra lại",
    balance_received: "Đã thu khoản còn lại",
    depot_received: "Xe đã về cửa hàng",
    order_completed: "Hoàn thành đơn",
    delivery_failed: "Cần điều phối xử lý",
  };
  function detail(b) {
    const owner = b.userId === user.id;
    const d = current(b, "DELIVERY"),
      r = current(b, "PICKUP");
    let html = `<div class="flow-top"><div><p class="flow-eyebrow">${work ? "CÔNG VIỆC" : "ĐƠN CỦA TÔI"} / ${esc(b.id)}</p><h1>${esc(b.vehicle?.name || b.carId)}</h1><p class="flow-muted">${esc(b.renterName)} · ${esc(b.renterPhone)}</p></div><span class="flow-pill">${label(b)}</span></div><section class="flow-panel">${overdue(b) ? '<p class="flow-notice warn">' + overdue(b) + " · Cần liên hệ và xử lý lịch giao nhận.</p>" : ""}${timeline(b)}${b.availabilityWarning ? '<p class="flow-notice warn">' + esc(b.availabilityWarning) + "</p>" : ""}${b.historic ? '<p class="flow-muted">Đơn cũ: tiến độ dựa trên trạng thái và lịch sử đã lưu; mốc chưa có dữ liệu thời gian được để trống.</p>' : ""}<div class="flow-info">${field("Thời gian thuê", dates(b.pickupDate + "T" + b.pickupTime) + " → " + dates(b.returnDate + "T" + b.returnTime))}${field("Địa điểm giao", d?.address || b.deliveryAddress || b.vehicle?.address)}${field("Nhân viên giao", d?.employee_name || "Đang phân công")}${field("Tiền thuê đã chốt", MiCar.formatVND(b.totalAmount))}</div>${b.status === "confirmed" && !b.cancelRequested && !d?.employee_id ? '<p class="flow-notice">Đơn đã xác nhận, đang phân công nhân viên. Thời gian và địa điểm lấy đúng từ đơn của bạn.</p>' : ""}${d?.status === "ASSIGNED" && !b.cancelRequested ? '<p class="flow-notice">Đã có nhân viên phụ trách; nhân viên sẽ bắt đầu giao theo lịch trong đơn.</p>' : ""}${!b.historic ? '<p class="flow-muted">Khách xác nhận chuyển khoản: hệ thống ghi nhận đã nhận tiền giữ chỗ.</p>' : ""}</section>`;
    if (b.note)
      html += `<section class="flow-panel"><h2>Ghi chú của khách khi đặt xe</h2><p class="flow-muted">${esc(b.note)}</p></section>`;
    if (!b.historic && !b.feePolicy)
      html +=
        '<p class="flow-muted">Đơn được chốt trước quy định phụ phí mới: giữ nguyên khoản đã thỏa thuận, không tính phí hồi tố.</p>';
    html += cancellation(b, owner) + feePanel(b);
    if (b.status === "pending" && !b.historic) {
      html += `<section class="flow-panel">${MiCarUI.renderPayment(b)}</section>`;
    } else if (b.historic) {
      html +=
        '<div class="flow-notice">Đơn tạo trước nâng cấp: giữ nguyên lịch sử và quy trình kết thúc cũ, không tạo biên bản hồi tố.</div>' +
        MiCarUI.renderConditionPhotos(b);
      if (b.status === "ongoing") {
        if (owner && !b.receivedAt)
          html += btn("legacyReceive", "Xác nhận đã nhận xe (đơn cũ)", {
            id: b.id,
          });
        if (work && (admin || b.assignedTo === user.id)) {
          if (!b.balancePaid)
            html += btn("legacyBalance", "Đã thu khoản còn lại (đơn cũ)", {
              id: b.id,
            });
          if (b.balancePaid && b.receivedAt)
            html += btn("legacyComplete", "Đã nhận xe trả và kết thúc đơn cũ", {
              id: b.id,
            });
          else
            html +=
              '<p class="flow-muted">Đơn cũ hoàn tất sau khi khách xác nhận nhận xe và khoản còn lại đã thu đủ.</p>';
          html += `<details class="flow-panel"><summary>Bổ sung ảnh đối chiếu đơn cũ</summary><form class="flow-form" data-legacy-photo>${hidden("bookingId", b.id)}${select(
            "stage",
            "Mốc đối chiếu",
            [
              ["handover", "Lúc giao xe"],
              ["return", "Lúc nhận xe trả"],
            ],
            "return",
          )}<label class="full">Ảnh JPG/PNG/WebP, tối đa 5 MB<input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required></label><label class="full">Ghi chú<input name="note" maxlength="1000"></label>${endForm("Lưu ảnh đơn cũ")}</details>`;
        }
      }
    } else if (["expired", "cancelled"].includes(b.status))
      html +=
        '<div class="flow-notice warn">Đơn không còn hiệu lực. Bạn có thể tạo đơn mới trong danh sách xe.</div>';
    else {
      html +=
        '<section class="flow-panel"><h2>' +
        (work ? "Việc cần làm" : "Thông tin giao nhận") +
        "</h2>";
      const tasks = b.tasks.filter(
        (t) => !["FAILED", "CANCELLED"].includes(t.status),
      );
      html += tasks
        .map((t) => (work ? workerTask(t, b) : customerTask(t, b)))
        .join("");
      const pendingReturn = b.returnRequests.find(
        (q) => q.status === "PENDING",
      );
      if (
        admin &&
        b.status === "ongoing" &&
        (!b.tasks.some((t) => t.type === "PICKUP") || pendingReturn) &&
        (!r || ["PLANNED", "ASSIGNED"].includes(r.status))
      )
        html += `<div class="flow-step"><h3>${pendingReturn ? (r ? "Khách đề nghị đổi lịch nhận trả" : "Khách đề nghị trả xe") : "Sắp xếp nhận xe trả"}</h3>${pendingReturn ? `<div class="flow-info">${field("Lịch đề nghị", dates(pendingReturn.scheduled_start) + " → " + dates(pendingReturn.scheduled_end))}${field("Địa chỉ", pendingReturn.address)}${field("Ghi chú", pendingReturn.note || "—")}</div>` : '<p class="flow-muted">Lịch/địa chỉ lấy từ đơn thuê.</p>'}${btn("planReturn", r ? "Duyệt và áp dụng lịch trả mới" : "Sắp xếp nhận xe trả", { bookingId: b.id, requestId: pendingReturn?.id || "none", requestUpdatedAt: pendingReturn?.updated_at || "" })}${pendingReturn ? `<details><summary>Từ chối đề nghị này</summary><form class="flow-form" data-logistics-form>${hidden("operation", "rejectReturn")}${hidden("requestId", pendingReturn.id)}${hidden("requestUpdatedAt", pendingReturn.updated_at)}${area("reason", "Lý do từ chối")}${endForm("Gửi phản hồi")}</form></details>` : ""}</div>`;
      if (owner && b.status === "ongoing") html += requestReturn(b);
      if (
        work &&
        (!b.balancePaid ||
          (b.customerReturnedAt &&
            b.feeAssessment?.total > 0 &&
            !b.surchargePaid)) &&
        !b.cancelRequested &&
        ["confirmed", "ongoing"].includes(b.status) &&
        (admin ||
          b.tasks.some(
            (t) =>
              String(t.employee_id) === user.id &&
              ["IN_PROGRESS", "RECEIVED", "COMPLETED"].includes(t.status),
          ))
      )
        html += `<div class="flow-money"><div><strong>Còn lại: ${MiCar.formatVND((b.balancePaid ? 0 : b.totalAmount - b.depositAmount) + (b.customerReturnedAt && !b.surchargePaid ? b.feeAssessment?.total || 0 : 0))}</strong><p class="flow-muted">Gồm tiền thuê còn lại và phụ phí đã được khách xác nhận. Chỉ bấm khi đã thu.</p></div>${btn("balance", "Đã thu khoản còn lại", { bookingId: b.id, expectedAmount: (b.balancePaid ? 0 : b.totalAmount - b.depositAmount) + (b.customerReturnedAt && !b.surchargePaid ? b.feeAssessment?.total || 0 : 0) })}</div>`;
      else
        html += `<p class="flow-muted">${b.balancePaid ? "Đã thu đủ tiền thuê." : "Khoản còn lại thanh toán với nhân viên lúc giao hoặc trả xe."}</p>`;
      if (b.customerReturnedAt && !b.returnedAt)
        html +=
          '<div class="flow-notice">Đã trả xe. Nhân viên đang đưa xe về cửa hàng.</div>';
      if (b.returnedAt && b.status !== "completed")
        html +=
          '<div class="flow-notice">Xe đã về cửa hàng. Đơn hoàn thành khi khoản còn lại được ghi nhận đủ.</div>';
      html += "</section>" + comparison(b);
    }
    if (admin && b.needsRecoveryPlan)
      html += `<section class="flow-panel"><h2>Dự kiến thu hồi xe quá hạn</h2><p class="flow-muted">Chưa có mốc còn hiệu lực thì xe chưa nhận đặt tiếp. Đây là thời điểm dự kiến xe về cửa hàng, không phải xác nhận đã thu hồi; đơn sau chỉ được bắt đầu giao khi xe thực sự về.</p><form class="flow-form" data-flow-form>${hidden("operation", "recoveryEta")}${hidden("bookingId", b.id)}${hidden("expectedVersion", b.recoveryExpectedUpdatedAt || "none")}${input("recoveryExpectedAt", "Dự kiến xe về cửa hàng", b.recoveryExpectedAt ? local(new Date(b.recoveryExpectedAt)) : "", "datetime-local")}${endForm("Lưu dự kiến thu hồi")}</section>`;
    const money = b.financialSummary;
    if (money)
      html += `<section class="flow-panel"><h2>Tổng kết chi phí</h2><div class="flow-info">${field("Tiền thuê xe trước giảm giá", MiCar.formatVND(money.baseRent))}${field("Giờ thuê thêm", MiCar.formatVND(money.scheduledHourFee || 0))}${field("Phí giao nhận theo đơn", MiCar.formatVND(money.deliveryFee))}${field("Tổng tiền thuê đã chốt", MiCar.formatVND(money.rentalTotal))}${field("Giảm giá đã tính trong đơn", MiCar.formatVND(money.discount))}${field("Giữ chỗ theo đơn (30%)", MiCar.formatVND(money.reservationDue))}${field("Phụ phí đã xác nhận", MiCar.formatVND(money.approvedSurcharge))}${field("Tổng cần thanh toán", MiCar.formatVND(money.payableTotal))}${field("Đã thu", MiCar.formatVND(money.paidTotal))}${field("Đã hoàn", MiCar.formatVND(money.refunded))}${field("Còn phải thu", MiCar.formatVND(money.remaining))}</div>${money.pendingSurcharge ? '<p class="flow-muted">Phụ phí đang chờ khách xác nhận: ' + MiCar.formatVND(money.pendingSurcharge) + ". Chưa cộng vào số tiền cần thu.</p>" : ""}${money.refundRemaining ? '<p class="flow-muted">Còn phải hoàn: ' + MiCar.formatVND(money.refundRemaining) + "</p>" : ""}<a class="flow-button" target="_blank" rel="noopener" href="booking-summary.html?id=${encodeURIComponent(b.id)}">Xem / in tổng kết và biên bản</a></section>`;
    const rejected = b.tasks.filter((t) =>
      ["FAILED", "CANCELLED"].includes(t.status),
    );
    if (rejected.length)
      html += `<details class="flow-panel"><summary>Biên bản/lần thực hiện trước (${rejected.length})</summary>${rejected.map((t) => `<h3 class="flow-step">${types[t.type]} · phiên bản ${t.attempt_no}</h3><p class="flow-muted">${esc(t.reason)}</p>${report(t)}${admin && ["confirmed", "ongoing"].includes(b.status) && !current(b, t.type) && [...b.tasks].reverse().find((last) => last.type === t.type)?.id === t.id ? btn("retry", "Lập lại công việc", { taskId: t.id }, "") : ""}`).join("")}</details>`;
    html += `<details class="flow-panel"><summary>Lịch sử cập nhật</summary><ol class="flow-history">${b.events
      .map((e) => {
        const info = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
        const legacyStore =
          e.action === "depot_received" &&
          info?.automatic === undefined &&
          String(e.actor_id) === String(b.userId)
            ? [...b.tasks]
                .reverse()
                .find(
                  (t) =>
                    t.type === "PICKUP" &&
                    t.mode === "AT_STORE" &&
                    t.status === "COMPLETED",
                )
            : null;
        const legacyReceiver = legacyStore?.confirmations.find(
          (c) => c.role === "EMPLOYEE",
        )?.actor_name;
        return `<li>${dates(e.created_at)} · ${esc(e.action === "report_submitted" && info?.type === "PICKUP" ? "Nhân viên gửi biên bản tiếp nhận xe trả" : eventLabels[e.action] || e.action)}${info?.automatic || legacyStore ? " · Hệ thống ghi nhận theo biên bản" : ""}${info?.receiverName || legacyReceiver ? " · Nhân viên tiếp nhận: " + esc(info?.receiverName || legacyReceiver) : ""}${e.actor ? (legacyStore ? " · Khách xác nhận: " : " · ") + esc(e.actor) : ""}${e.action === "return_fees_assessed" ? " · " + MiCar.formatVND(info?.total || 0) : ""}${info?.expectedAt ? " · " + dates(info.expectedAt) : ""}${info?.reason ? " · " + esc(info.reason) : ""}</li>`;
      })
      .join("")}</ol></details>`;
    return html;
  }
  function list() {
    const all = bundle.items;
    const filtered = all.filter((b) => {
      const open = !["completed", "expired", "cancelled"].includes(b.status);
      if ((tab === "open" && !open) || (tab === "done" && open)) return false;
      return [b.id, b.renterName, b.vehicle?.name]
        .join(" ")
        .toLowerCase()
        .includes(search);
    });
    return `<div class="flow-top"><div><p class="flow-eyebrow">MICAR / ${admin ? "ĐIỀU PHỐI" : "VIỆC CỦA TÔI"}</p><h1>${admin ? "Sắp xếp và theo dõi đơn" : "Công việc được phân công"}</h1><p class="flow-muted">${admin ? "Chọn nhân viên trống; lịch và địa chỉ tự lấy từ đơn." : "Mở công việc và thực hiện bước tiếp theo."}</p></div><span class="flow-count">${all.filter((b) => !["completed", "expired", "cancelled"].includes(b.status)).length} đơn đang xử lý</span></div>${admin && bundle.depotVehicles?.length ? `<details class="flow-panel"><summary>Xe cần kiểm tra / bảo dưỡng (${bundle.depotVehicles.length})</summary><div class="flow-actions">${bundle.depotVehicles.map((v) => `<button data-maintain="${esc(v.id)}">${esc(v.name)} · Đã xử lý, cho nhận đơn</button>`).join("")}</div></details>` : ""}<div class="flow-tabs"><button data-tab="open" class="${tab === "open" ? "active" : ""}">Đang xử lý</button><button data-tab="done" class="${tab === "done" ? "active" : ""}">Đã kết thúc</button></div><input class="flow-search" id="work-search" aria-label="Tìm đơn" placeholder="Tìm mã đơn, khách hoặc xe…" value="${esc(search)}"><div class="flow-list">${filtered.map((b) => `<article class="flow-row"><div class="flow-order-summary">${MiCarUI.renderOrderImage(b.vehicle)}<div><h2>${esc(b.vehicle?.name || b.carId)}</h2><p class="flow-muted">${MiCar.vehicleTypeLabel(b.vehicle)} · ${esc(b.renterName)} · ${esc(b.id)}<br>${dates(b.pickupDate + "T" + b.pickupTime)} · ${esc(current(b, "DELIVERY")?.address || b.deliveryAddress || b.vehicle?.address)}</p><span class="flow-pill">${label(b)}</span>${overdue(b) ? '<span class="flow-pill overdue">' + overdue(b) + "</span>" : ""}${b.availabilityWarning ? '<p class="flow-notice warn">' + esc(b.availabilityWarning) + "</p>" : ""}${b.cancelRequested ? '<span class="flow-pill">Yêu cầu hủy</span>' : ""}${admin && b.status === "confirmed" && !current(b, "DELIVERY")?.employee_id && Date.now() - Date.parse(b.createdAt) > 3600000 ? '<p class="flow-muted">Đã quá 60 phút; chờ nhân viên phù hợp. Hệ thống tiếp tục thử mỗi phút.</p>' : ""}</div></div><button data-select="${esc(b.id)}">${admin ? "Xem và phân công" : "Mở công việc"}</button></article>`).join("") || '<p class="flow-empty">Chưa có đơn trong mục này.</p>'}</div>`;
  }
  let refreshVersion = 0;
  let refreshing = false;
  async function refresh(force = false) {
    const version = ++refreshVersion;
    const latest = await MiCar.api("deliveryFlow");
    if (version !== refreshVersion || (!force && (dirty || busy))) return;
    bundle = latest;
    render();
  }
  const previewUrls = [];
  function render() {
    previewUrls.splice(0).forEach(URL.revokeObjectURL);
    const b = bundle.items.find((b) => b.id === selected);
    root.innerHTML =
      (selected
        ? `<div class="flow-actions">${work ? '<button class="quiet" data-back>← Danh sách công việc</button>' : ""}<button class="quiet" data-refresh>Làm mới tiến độ</button></div>`
        : "") +
      (selected
        ? b
          ? detail(b)
          : '<div class="flow-empty">Không tìm thấy đơn hoặc bạn chưa được phân công.</div>'
        : work
          ? list()
          : '<div class="flow-empty">Chọn Chi tiết trạng thái trong Đơn của tôi.</div>') +
      '<p class="flow-feedback" id="flow-error" role="status" aria-live="polite"></p>';
    root.querySelectorAll("[data-return-address]").forEach((form) => {
      syncReturnAddress(form, true);
      syncReturnSchedule(form);
    });
    dirty = false;
  }
  function syncReturnSchedule(form) {
    const { returnDate, returnTime, scheduledStart, scheduledEnd } =
      form.elements;
    const value =
      returnDate.value && returnTime.value
        ? returnDate.value + "T" + returnTime.value
        : "";
    scheduledStart.value = value;
    scheduledEnd.value = value
      ? local(+new Date(value + "+07:00") + Number(form.dataset.returnDuration))
      : "";
    updateReturnPreview(form);
  }
  function syncReturnAddress(form, initial = false) {
    const mode = form.elements.mode.value;
    const address = form.elements.address;
    if (!initial && form.dataset.previousMode === "AT_ADDRESS")
      form.dataset.customerAddress = address.value;
    address.value =
      mode === "AT_STORE"
        ? form.dataset.storeAddress
        : form.dataset.customerAddress || "";
    address.readOnly = mode === "AT_STORE";
    address.placeholder =
      mode === "AT_STORE"
        ? "Địa chỉ cửa hàng"
        : "Nhập địa chỉ nhân viên đến nhận xe";
    form.dataset.previousMode = mode;
    updateReturnPreview(form);
  }
  function updateReturnPreview(form) {
    form.querySelector("[data-return-preview]").textContent =
      (form.elements.mode.value === "AT_STORE"
        ? "Trả tại cửa hàng: "
        : "Nhân viên đến nhận tại: ") +
      (form.elements.address.value.trim() || "Chưa nhập địa chỉ đến nhận") +
      (form.elements.scheduledStart.value
        ? " · Lịch bạn chọn: " +
          dates(form.elements.scheduledStart.value + "+07:00")
        : "");
  }
  root.addEventListener("change", (event) => {
    if (
      ["returnDate", "returnTime"].includes(event.target.name) &&
      event.target.closest("[data-return-address]")
    )
      syncReturnSchedule(event.target.form);
    if (
      event.target.name === "mode" &&
      event.target.closest("[data-return-address]")
    )
      syncReturnAddress(event.target.form);
  });
  root.addEventListener("input", (event) => {
    if (
      ["returnDate", "returnTime"].includes(event.target.name) &&
      event.target.closest("[data-return-address]")
    )
      syncReturnSchedule(event.target.form);
    if (
      event.target.name === "address" &&
      event.target.closest("[data-return-address]")
    )
      updateReturnPreview(event.target.form);
  });
  async function mutate(payload, form = null, api = "deliveryFlow") {
    if (busy) return;
    busy = true;
    const box =
      form?.querySelector(".flow-feedback") ||
      document.getElementById("flow-error");
    root.querySelectorAll("button").forEach((b) => (b.disabled = true));
    try {
      await MiCar.api(api, payload);
      await refresh(true);
      MiCar.showToast("Đã cập nhật.");
    } catch (e) {
      box.textContent = e.message;
      MiCar.showToast(e.message, "error");
    } finally {
      busy = false;
      root.querySelectorAll("button").forEach((b) => (b.disabled = false));
    }
  }
  root.addEventListener("input", (e) => {
    if (e.target.id === "work-search") {
      search = e.target.value.toLowerCase();
      const pos = e.target.selectionStart;
      render();
      const searchBox = document.getElementById("work-search");
      searchBox.focus();
      searchBox.setSelectionRange(pos, pos);
    } else dirty = true;
  });
  root.addEventListener("click", async (e) => {
    const button = e.target.closest("button");
    if (!button || busy) return;
    if (
      dirty &&
      (button.hasAttribute("data-back") ||
        button.dataset.select ||
        button.dataset.tab ||
        button.dataset.flowOp ||
        button.dataset.maintain) &&
      !window.MICAR_CONFIRM_LEAVE()
    )
      return;
    if (button.hasAttribute("data-back")) {
      if (dirty && !confirm("Nội dung biên bản chưa gửi sẽ bị mất. Rời trang?"))
        return;
      selected = "";
      history.replaceState(null, "", "manage.html#bookings");
      render();
      return;
    }
    if (button.dataset.maintain) {
      if (confirm("Xe đã kiểm tra/bảo dưỡng xong và sẵn sàng?"))
        await mutate(
          { operation: "vehicleReady", carId: button.dataset.maintain },
          null,
          "logistics",
        );
      return;
    }
    if (button.dataset.select) {
      selected = button.dataset.select;
      history.replaceState(
        null,
        "",
        "?id=" + encodeURIComponent(selected) + "#bookings",
      );
      render();
      return;
    }
    if (button.dataset.tab) {
      tab = button.dataset.tab;
      render();
      return;
    }
    if (button.hasAttribute("data-refresh")) {
      if (refreshing) return;
      if (dirty && !confirm("Bỏ các thay đổi chưa lưu để tải lại?")) return;
      dirty = false;
      refreshing = true;
      button.disabled = true;
      try {
        await refresh();
      } catch (error) {
        document.getElementById("flow-error").textContent =
          "Không tải được tiến độ. Kiểm tra kết nối và bấm Làm mới để thử lại.";
      } finally {
        refreshing = false;
        button.disabled = false;
      }
      return;
    }
    if (button.dataset.flowOp) {
      const op = button.dataset.flowOp;
      if (op.startsWith("legacy")) {
        if (!confirm("Ghi nhận thao tác cho đơn theo quy trình cũ?")) return;
        const payload = JSON.parse(button.dataset.payload);
        return mutate(
          op === "legacyReceive"
            ? payload
            : {
                ...payload,
                operation: op === "legacyBalance" ? "balance" : "complete",
              },
          null,
          op === "legacyReceive" ? "receiveBooking" : "staffUpdate",
        );
      }
      if (
        ["customerConfirm", "balance", "withdrawReturn", "refund"].includes(
          op,
        ) &&
        !confirm(
          op === "balance"
            ? "Bạn đã thu đủ số tiền còn lại hiển thị, gồm phụ phí được khách xác nhận (nếu có)?"
            : op === "withdrawReturn"
              ? "Rút đề nghị trả xe đang chờ xử lý?"
              : op === "refund"
                ? "Ghi nhận đã hoàn khoản thanh toán mô phỏng?"
                : JSON.parse(button.dataset.payload).expectedFeeTotal > 0
                  ? "Tôi đồng ý với biên bản và tổng phụ phí " +
                    MiCar.formatVND(
                      JSON.parse(button.dataset.payload).expectedFeeTotal,
                    ) +
                    "."
                  : "Tôi đã kiểm tra và xác nhận biên bản đúng tình trạng thực tế.",
        )
      )
        return;
      await mutate({ operation: op, ...JSON.parse(button.dataset.payload) });
    }
  });
  root.addEventListener("change", (event) => {
    if (event.target.name !== "photos") return;
    const form = event.target.closest("[data-report]");
    if (!form) return;
    const preview = form.querySelector("[data-photo-preview]");
    preview.innerHTML = "";
    const files = [...event.target.files];
    if (
      files.some(
        (f) =>
          f.size > 5 * 1024 * 1024 ||
          !["image/jpeg", "image/png", "image/webp"].includes(f.type),
      )
    ) {
      event.target.value = "";
      form.querySelector(".flow-feedback").textContent =
        "Mỗi ảnh JPG/PNG/WebP tối đa 5 MB.";
      return;
    }
    form.querySelector(".flow-feedback").textContent = "";
    for (const file of files) {
      const url = URL.createObjectURL(file);
      previewUrls.push(url);
      const image = document.createElement("img");
      image.src = url;
      image.alt = "Ảnh được chọn: " + file.name;
      preview.append(image);
    }
  });
  root.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    if (busy) return;
    if (
      form.matches(
        "[data-flow-form],[data-inspection],[data-return],[data-logistics-form]",
      )
    ) {
      if (
        form.elements.operation.value === "submit" &&
        !confirm(
          "Gửi biên bản đồng nghĩa bạn xác nhận nội dung và khóa bản này. Tiếp tục?",
        )
      )
        return;
      if (
        ["requestCancel", "cancelDecision"].includes(
          form.elements.operation.value,
        ) &&
        !confirm("Xác nhận gửi thao tác xử lý hủy đơn?")
      )
        return;
      if (form.matches("[data-return-address]")) syncReturnSchedule(form);
      return mutate(
        Object.fromEntries(new FormData(form)),
        form,
        form.matches("[data-inspection],[data-return],[data-logistics-form]")
          ? "logistics"
          : "deliveryFlow",
      );
    }
    if (form.matches("[data-legacy-photo]")) {
      busy = true;
      const out = form.querySelector(".flow-feedback");
      form.querySelector("button").disabled = true;
      try {
        await MiCar.uploadConditionPhoto(
          form.elements.bookingId.value,
          form.elements.stage.value,
          form.elements.photo.files[0],
          form.elements.note.value,
        );
        await refresh(true);
      } catch (error) {
        out.textContent = error.message;
      } finally {
        busy = false;
        form.querySelector("button").disabled = false;
      }
      return;
    }
    if (form.matches("[data-report]")) {
      if (!confirm("Bạn đã kiểm tra thông tin và ảnh, gửi cho khách xác nhận?"))
        return;
      busy = true;
      const out = form.querySelector(".flow-feedback");
      const files = [...form.elements.photos.files];
      let saved = 0;
      root.querySelectorAll("button").forEach((b) => (b.disabled = true));
      try {
        if (
          files.some(
            (f) =>
              f.size > 5 * 1024 * 1024 ||
              !["image/jpeg", "image/png", "image/webp"].includes(f.type),
          )
        )
          throw Error("Mỗi ảnh JPG/PNG/WebP tối đa 5 MB.");
        const t = bundle.items
          .flatMap((b) => b.tasks)
          .find((t) => String(t.id) === form.elements.taskId.value);
        if (t.photos.length + files.length > 10)
          throw Error("Tối đa 10 ảnh mỗi biên bản.");
        if (!files.length && !t.photos.length)
          throw Error("Cần ít nhất một ảnh biên bản.");
        const inspection = Object.fromEntries(new FormData(form));
        delete inspection.photos;
        delete inspection.caption;
        delete inspection.condition;
        delete inspection.dirty;
        delete inspection.damageFee;
        await MiCar.api("logistics", {
          ...inspection,
          operation: "inspection",
        });
        for (const file of files) {
          const data = new FormData();
          data.append("taskId", form.elements.taskId.value);
          data.append("photo", file);
          data.append("caption", form.elements.caption.value);
          await MiCar.uploadLogisticsPhoto(data);
          saved++;
          out.textContent = `Đã tải ${saved}/${files.length} ảnh…`;
        }
        await MiCar.api("deliveryFlow", {
          operation: "submit",
          taskId: form.elements.taskId.value,
          condition: form.elements.condition?.value,
          dirty: form.elements.dirty?.value || "0",
          damageFee: form.elements.damageFee?.value || 0,
        });
        await refresh(true);
      } catch (e) {
        try {
          bundle = await MiCar.api("deliveryFlow");
          const currentTask = bundle.items
            .flatMap((b) => b.tasks)
            .find((t) => String(t.id) === form.elements.taskId.value);
          if (saved) {
            form.elements.photos.value = "";
            form.elements.photos.required = !currentTask?.photos.length;
          }
        } catch {}
        out.textContent =
          (saved ? "Đã tải " + saved + " ảnh. " : "") + e.message;
      } finally {
        busy = false;
        root.querySelectorAll("button").forEach((b) => (b.disabled = false));
      }
    }
  });
  window.MICAR_CONFIRM_LEAVE = () => {
    if (!dirty) return true;
    if (!confirm("Nội dung biên bản chưa gửi sẽ bị mất. Rời trang?"))
      return false;
    dirty = false;
    return true;
  };
  document.addEventListener(
    "click",
    (event) => {
      const link = event.target.closest("a[href]");
      if (link && link.target !== "_blank" && !window.MICAR_CONFIRM_LEAVE()) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );
  window.addEventListener("beforeunload", (event) => {
    if (dirty) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  window.addEventListener("change", (event) => {
    if (event.target.closest("[data-report]")) dirty = true;
  });
  await refresh();
  setInterval(() => {
    if (
      !busy &&
      !refreshing &&
      !dirty &&
      !document.hidden &&
      !root.querySelector("input:focus,textarea:focus,select:focus")
    )
      refresh().catch(() => {
        const box = document.getElementById("flow-error");
        if (box)
          box.textContent =
            "Mất kết nối cập nhật tiến độ. Bấm Làm mới để thử lại.";
      });
  }, 15000);
})().catch((e) => {
  const target = document.getElementById("flow-root");
  target.innerHTML =
    '<div class="flow-empty">Không tải được tiến độ. Kiểm tra kết nối rồi thử lại.<br><br><button type="button" id="retry-flow">Thử lại</button></div>';
  document.getElementById("retry-flow").onclick = () => location.reload();
});
