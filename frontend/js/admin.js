(async () => {
  const content = document.getElementById("content");
  const feedback = document.getElementById("feedback");
  const dialog = document.getElementById("detail");
  const dialogContent = document.getElementById("dialog-content");
  const esc = MiCar.escapeHTML;
  const money = MiCar.formatVND;
  const labels = {
    pending: "Chờ xác nhận",
    confirmed: "Đã xác nhận",
    ongoing: "Đang thuê",
    completed: "Hoàn thành",
    cancelled: "Đã hủy",
    expired: "Hết hạn",
    new: "Mới",
    processing: "Đang xử lý",
    done: "Đã xử lý",
  };
  const pages = {
    overview: [
      "◫",
      "Tổng quan",
      "Theo dõi hoạt động và xử lý công việc trong ngày.",
    ],
    bookings: [
      "▤",
      "Quản lý đơn thuê",
      "Theo dõi lịch thuê, thanh toán và trạng thái chuyến.",
    ],
    vehicles: [
      "▱",
      "Quản lý xe thuê",
      "Quản lý giá thuê và tình trạng nhận đơn của từng xe.",
    ],
    customers: [
      "♙",
      "Quản lý tài khoản",
      "Quản lý vai trò tài khoản và xác minh giấy tờ thuê xe.",
    ],
    promotions: [
      "◇",
      "Quản lý ưu đãi",
      "Quản lý mã ưu đãi và thời gian áp dụng.",
    ],
    reviews: [
      "☆",
      "Đánh giá chuyến",
      "Theo dõi trải nghiệm của khách sau mỗi chuyến đi.",
    ],
    contacts: [
      "☏",
      "Hỗ trợ khách hàng",
      "Tiếp nhận và theo dõi yêu cầu hỗ trợ của khách.",
    ],
  };
  pages.content = [
    "⚙",
    "Nội dung website",
    "Cập nhật thông tin liên hệ và câu hỏi thường gặp.",
  ];
  const navigationPaths = {
    content: '<path d="M4 4h16v16H4zM8 8h8M8 12h8M8 16h5"/>',
    overview:
      '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    bookings:
      '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2m6 2V2M9 10h6m-6 4h6m-6 4h4"/>',
    vehicles:
      '<path d="m4 10 2-6h12l2 6M3 10h18v8H3zM6 18v3m12-3v3M6 14h2m8 0h2"/>',
    customers:
      '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3m2-16a3 3 0 0 1 0 6m1 4a5 5 0 0 1 3 4v2"/>',
    promotions:
      '<path d="M3 3h8l10 10-8 8L3 11z"/><circle cx="7.5" cy="7.5" r="1"/>',
    reviews:
      '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z"/>',
    contacts:
      '<path d="M4 13v-1a8 8 0 0 1 16 0v5a4 4 0 0 1-4 4h-3"/><rect x="2" y="11" width="4" height="7" rx="2"/><rect x="18" y="11" width="4" height="7" rx="2"/>',
  };
  let data;
  let isAdmin = false;
  let tab = "overview";
  let keyword = "";
  let vehicleKind = "";
  let filter = "";
  let busy = false;
  const date = (value) =>
    value
      ? new Date(value).toLocaleString("vi-VN", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "—";
  const badge = (status) =>
    '<span class="badge ' +
    esc(status) +
    '">' +
    esc(labels[status] || status) +
    "</span>";
  function message(text, error = false) {
    feedback.textContent = text;
    feedback.classList.toggle("error", error);
  }
  function profile(row) {
    return typeof row.profile === "string"
      ? JSON.parse(row.profile)
      : row.profile || {};
  }
  function contact(row) {
    return typeof row.data === "string" ? JSON.parse(row.data) : row.data || {};
  }
  function carName(id) {
    return data.vehicles.find((car) => car.id === id)?.name || id;
  }
  function open(title, html) {
    document.getElementById("dialog-title").textContent = title;
    dialogContent.innerHTML = html;
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  function field(label, value) {
    return (
      '<div><span class="field-label">' +
      esc(label) +
      '</span><span class="field-value">' +
      esc(value === "" ? "—" : (value ?? "—")) +
      "</span></div>"
    );
  }
  function button(action, id, text, primary = false) {
    return (
      '<button type="button" class="button small ' +
      (primary ? "primary" : "") +
      '" data-action="' +
      action +
      '" data-id="' +
      esc(id) +
      '">' +
      esc(text) +
      "</button>"
    );
  }
  function table(headers, rows) {
    return (
      '<div class="table-wrap"><table><thead><tr>' +
      headers.map((header) => "<th>" + header + "</th>").join("") +
      "</tr></thead><tbody>" +
      (rows.length
        ? rows.join("")
        : '<tr><td colspan="' +
          headers.length +
          '"><div class="empty">Chưa có dữ liệu phù hợp.</div></td></tr>') +
      '</tbody></table></div><div class="panel-footer">' +
      rows.length +
      " kết quả</div>"
    );
  }
  function toolbar(options = [], extra = "") {
    return (
      '<div class="toolbar"><input id="search" class="search" placeholder="Tìm kiếm…" aria-label="Tìm kiếm" value="' +
      esc(keyword) +
      '">' +
      (options.length
        ? '<select id="filter" aria-label="Lọc trạng thái"><option value="">Tất cả trạng thái</option>' +
          options
            .map(
              ([value, label]) =>
                '<option value="' +
                value +
                '" ' +
                (filter === value ? "selected" : "") +
                ">" +
                esc(label) +
                "</option>",
            )
            .join("") +
          "</select>"
        : "") +
      extra +
      '</div><div id="results"></div>'
    );
  }
  function matches(values) {
    return values
      .join(" ")
      .toLocaleLowerCase("vi")
      .includes(keyword.toLocaleLowerCase("vi"));
  }
  function bookingRows(rows) {
    return rows.map(
      (row) =>
        '<tr><td><strong class="code">' +
        esc(row.id) +
        "</strong><small>" +
        date(row.createdAt) +
        "</small></td><td><strong>" +
        esc(row.renterName) +
        "</strong><small>" +
        esc(row.renterPhone) +
        "</small></td><td>" +
        esc(carName(row.carId)) +
        "<small>" +
        esc(row.pickupDate) +
        " → " +
        esc(row.returnDate) +
        "</small></td><td>" +
        badge(row.status) +
        (row.cancelRequested ? "<small>Yêu cầu hủy</small>" : "") +
        "</td><td><strong>" +
        money(row.totalAmount) +
        "</strong><small>Giữ chỗ " +
        money(row.depositAmount) +
        "</small></td><td>" +
        button("booking", row.id, "Chi tiết") +
        "</td></tr>",
    );
  }
  function renderResults() {
    let rows = [];
    let headers = [];
    if (tab === "bookings") {
      headers = [
        "Mã đơn",
        "Khách hàng",
        "Xe & lịch thuê",
        "Trạng thái",
        "Tổng tiền",
        "",
      ];
      rows = bookingRows(
        data.bookings.filter(
          (row) =>
            matches([
              row.id,
              row.renterName,
              row.renterPhone,
              carName(row.carId),
            ]) &&
            (!filter || row.status === filter),
        ),
      );
    } else if (tab === "vehicles") {
      headers = ["Xe", "Địa điểm", "Giá / ngày", "Phí giao", "Trạng thái", ""];
      rows = data.vehicles
        .filter(
          (row) =>
            matches([row.name, row.id, row.city]) &&
            (!vehicleKind || (row.vehicleType || "car") === vehicleKind) &&
            (!filter || (row.active === false ? "off" : "on") === filter),
        )
        .map(
          (row) =>
            '<tr><td><div class="vehicle-cell"><img src="' +
            esc(row.image || row.images?.[0] || "") +
            '" alt="" loading="lazy"><div><strong>' +
            esc(row.name) +
            "</strong><small>" +
            MiCar.vehicleTypeLabel(row) +
            " · " +
            esc(row.brand) +
            " · " +
            esc(row.seats) +
            " chỗ</small></div></div></td><td>" +
            esc(row.city) +
            "</td><td><strong>" +
            money(row.pricePerDay) +
            "</strong></td><td>" +
            money(row.deliveryFee) +
            "</td><td>" +
            badge(row.active === false ? "Tạm ngừng" : "Đang nhận đơn") +
            "</td><td>" +
            button("vehicle", row.id, "Chỉnh sửa") +
            "</td></tr>",
        );
    } else if (tab === "customers") {
      headers = [
        "Tài khoản",
        "Email",
        "Điện thoại",
        "Giấy tờ / nhận việc",
        "Số chuyến",
        "",
      ];
      rows = data.users
        .filter(
          (row) =>
            matches([profile(row).fullName, row.email, row.phone]) &&
            (!filter ||
              (profile(row).licenseVerified ? "verified" : "pending") ===
                filter),
        )
        .map(
          (row) =>
            "<tr><td><strong>" +
            esc(profile(row).fullName) +
            "</strong><small>" +
            { admin: "Admin", staff: "Nhân viên", customer: "Người dùng" }[
              row.role
            ] +
            " · #" +
            row.id +
            "</small></td><td>" +
            esc(row.email) +
            "</td><td>" +
            esc(row.phone) +
            "</td><td>" +
            (row.role === "customer"
              ? badge(
                  profile(row).licenseVerified
                    ? "Đã xác minh"
                    : "Chưa xác minh",
                )
              : '<span class="muted">Không áp dụng giấy tờ thuê</span>') +
            (row.role === "staff"
              ? "<small>" +
                (row.logistics_active === false
                  ? "Tạm nghỉ nhận việc"
                  : "Đang nhận việc") +
                "</small>"
              : "") +
            "</td><td>" +
            data.bookings.filter((booking) => booking.userId === String(row.id))
              .length +
            "</td><td>" +
            button("customer", row.id, "Xem hồ sơ") +
            "</td></tr>",
        );
    } else if (tab === "promotions") {
      headers = [
        "Mã ưu đãi",
        "Nội dung",
        "Mức giảm",
        "Hạn dùng",
        "Trạng thái",
        "",
      ];
      rows = data.promotions
        .filter((row) => matches([row.code, row.title]))
        .map(
          (row) =>
            '<tr><td><strong class="code">' +
            esc(row.code) +
            "</strong></td><td>" +
            esc(row.title) +
            "<small>Từ " +
            (row.minDays || 1) +
            " ngày thuê</small></td><td>" +
            (row.discountPercent
              ? row.discountPercent + "%"
              : money(row.discountFixed || 0)) +
            "</td><td>" +
            esc(row.validUntil) +
            "</td><td>" +
            badge(row.active === false ? "Tạm dừng" : "Đang bật") +
            "</td><td>" +
            button("promotion", row.code, "Chỉnh sửa") +
            "</td></tr>",
        );
    } else if (tab === "reviews") {
      headers = ["Khách hàng", "Xe & đơn thuê", "Đánh giá", "Hiển thị", ""];
      rows = data.reviews
        .filter(
          (row) =>
            matches([row.author, row.comment, carName(row.car_id)]) &&
            (!filter || String(row.rating) === filter),
        )
        .map(
          (row) =>
            "<tr><td>" +
            esc(row.author) +
            "<small>" +
            date(row.created_at) +
            "</small></td><td>" +
            esc(carName(row.car_id)) +
            "<small>" +
            esc(row.booking_id) +
            '</small></td><td><span class="rating">' +
            "★".repeat(row.rating) +
            "</span><small>" +
            esc(row.comment.slice(0, 65)) +
            "</small></td><td>" +
            badge(row.hidden ? "Đang ẩn" : "Công khai") +
            "</td><td>" +
            button("review", row.id, "Chi tiết") +
            "</td></tr>",
        );
    } else if (tab === "contacts") {
      headers = [
        "Mã phiếu",
        "Người gửi",
        "Chủ đề",
        "Thời gian",
        "Trạng thái",
        "",
      ];
      rows = data.contacts
        .filter(
          (row) =>
            matches([
              row.id,
              contact(row).name,
              contact(row).email,
              contact(row).topic,
            ]) &&
            (!filter || (contact(row).status || "new") === filter),
        )
        .map(
          (row) =>
            '<tr><td class="code">HT-' +
            row.id +
            "</td><td><strong>" +
            esc(contact(row).name) +
            "</strong><small>" +
            esc(contact(row).email) +
            "</small></td><td>" +
            esc(contact(row).topic) +
            "</td><td>" +
            date(row.created_at) +
            "</td><td>" +
            badge(contact(row).status || "new") +
            "</td><td>" +
            button("contact", row.id, "Xử lý") +
            "</td></tr>",
        );
    }
    document.getElementById("results").innerHTML = table(headers, rows);
  }
  function overview() {
    const pending = data.bookings.filter(
      (row) => row.status === "pending",
    ).length;
    const ongoing = data.bookings.filter(
      (row) => row.status === "ongoing",
    ).length;
    const cancellations = data.bookings.filter(
      (row) => row.cancelRequested,
    ).length;
    const received = data.payments
      .filter((row) => row.kind === "deposit")
      .reduce((sum, row) => sum + Number(row.amount), 0);
    const refunded = data.payments
      .filter((row) => row.kind === "refund")
      .reduce((sum, row) => sum + Number(row.amount), 0);
    content.innerHTML =
      '<div class="stats">' +
      [
        [pending, "Đơn chờ xác nhận", "Giữ chỗ trong 15 phút"],
        [ongoing, "Chuyến đang thuê", "Theo dõi bàn giao và trả xe"],
        [cancellations, "Yêu cầu hủy", "Cần nhân viên xử lý"],
        [
          data.vehicles.filter((row) => row.active !== false).length,
          "Xe đang nhận đơn",
          "Trong danh mục MiCar",
        ],
      ]
        .map(
          ([value, label, caption]) =>
            '<div class="stat"><div class="stat-label">' +
            label +
            '</div><div class="stat-value ' +
            (label === "Đơn chờ xác nhận" ? "green" : "") +
            '">' +
            value +
            '</div><div class="stat-caption">' +
            caption +
            "</div></div>",
        )
        .join("") +
      '</div><section class="panel"><div class="panel-header"><h2>Đơn thuê gần đây</h2><a class="muted" href="#bookings">Xem tất cả →</a></div>' +
      table(
        [
          "Mã đơn",
          "Khách hàng",
          "Xe & lịch thuê",
          "Trạng thái",
          "Tổng tiền",
          "",
        ],
        bookingRows(data.bookings.slice(0, 6)),
      ) +
      '</section><div class="split"><section class="panel"><div class="panel-header"><h2>Công việc cần xử lý</h2></div>' +
      [
        [
          "Hồ sơ chưa xác minh",
          "Kiểm tra thông tin và ảnh giấy tờ",
          data.users.filter(
            (row) => row.role === "customer" && !profile(row).licenseVerified,
          ).length,
          "customers",
        ],
        [
          "Liên hệ mới",
          "Tiếp nhận yêu cầu từ khách hàng",
          data.contacts.filter(
            (row) => (contact(row).status || "new") === "new",
          ).length,
          "contacts",
        ],
      ]
        .map(
          ([title, caption, count, target]) =>
            '<a class="work-item" href="#' +
            target +
            '"><div><strong>' +
            title +
            "</strong><small>" +
            caption +
            "</small></div><b>" +
            count +
            " ↗</b></a>",
        )
        .join("") +
      '</section><section class="panel"><div class="panel-header"><h2>Tiền giữ chỗ</h2><span class="muted">Toàn bộ thời gian</span></div><div class="work-item"><div><strong>Đã nhận</strong><small>Giao dịch được nhân viên xác nhận</small></div><strong>' +
      money(received) +
      '</strong></div><div class="work-item"><div><strong>Đã hoàn</strong><small>Các khoản hoàn đã được ghi nhận</small></div><strong>' +
      money(refunded) +
      "</strong></div></section></div>";
  }
  function renderContent() {
    const site = data.content.site || {};
    const fields = [
      ["companyName", "Tên đơn vị"],
      ["phone", "Số điện thoại"],
      ["email", "Email hỗ trợ"],
      ["hours", "Giờ làm việc"],
      ["address", "Địa chỉ đơn vị"],
      ["registration", "Mã đăng ký kinh doanh"],
      ["officeHn", "Văn phòng Hà Nội"],
      ["officeDn", "Văn phòng Đà Nẵng"],
      ["officeHcm", "Văn phòng TP. Hồ Chí Minh"],
    ];
    content.innerHTML =
      '<section class="panel"><div class="panel-header"><h2>Thông tin hiển thị trên website</h2></div><form id="site-content-form" class="form-grid" style="padding:24px">' +
      fields
        .map(
          ([key, label]) =>
            "<label>" +
            esc(label) +
            '<input name="' +
            key +
            '" value="' +
            esc(site[key] || "") +
            '" ' +
            (key === "email" ? 'type="email"' : "") +
            "></label>",
        )
        .join("") +
      '<h3 class="wide form-section">Câu hỏi thường gặp</h3><div id="faq-editor" class="wide"></div><div class="wide actions"><button type="button" class="button" id="add-faq">Thêm câu hỏi</button><button type="submit" class="button primary">Lưu nội dung</button></div><p id="content-error" class="wide" role="alert"></p></form></section>';
    const editor = document.getElementById("faq-editor");
    function addFaq(faq = { q: "", a: "" }) {
      const row = document.createElement("div");
      row.className = "faq-edit-row";
      row.innerHTML =
        '<label>Câu hỏi<input name="question" value="' +
        esc(faq.q) +
        '" required></label><label>Trả lời<textarea name="answer" rows="3" required>' +
        esc(faq.a) +
        '</textarea></label><button type="button" class="button small danger">Bỏ câu hỏi</button>';
      row.querySelector("button").addEventListener("click", () => row.remove());
      editor.append(row);
    }
    (data.content.faqs || []).forEach(addFaq);
    document
      .getElementById("add-faq")
      .addEventListener("click", () => addFaq());
    document
      .getElementById("site-content-form")
      .addEventListener("submit", async (event) => {
        event.preventDefault();
        if (busy) return;
        busy = true;
        const submit = event.target.querySelector("[type=submit]");
        submit.disabled = true;
        const site = Object.fromEntries(
          fields.map(([key]) => [key, event.target.elements[key].value.trim()]),
        );
        const faqs = [...editor.children].map((row) => ({
          q: row.querySelector("[name=question]").value.trim(),
          a: row.querySelector("[name=answer]").value.trim(),
        }));
        try {
          await MiCar.api("adminContent", { site, faqs });
          message("Đã lưu nội dung website.");
          await load();
        } catch (error) {
          document.getElementById("content-error").textContent = error.message;
        } finally {
          busy = false;
          submit.disabled = false;
        }
      });
  }
  function render() {
    tab = pages[location.hash.slice(1)]
      ? location.hash.slice(1)
      : isAdmin
        ? "overview"
        : "bookings";
    document.title = pages[tab][1] + " — MiCar Admin";
    document.getElementById("title").textContent = pages[tab][1];
    document.getElementById("subtitle").textContent = pages[tab][2];
    document.querySelectorAll("#navigation a").forEach((link) => {
      link.classList.toggle("active", link.hash === "#" + tab);
      if (link.hash === "#" + tab) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    if (tab === "content") {
      renderContent();
      return;
    }
    if (tab === "overview") {
      overview();
      return;
    }
    const options =
      tab === "bookings"
        ? Object.entries(labels).slice(0, 6)
        : tab === "vehicles"
          ? [
              ["on", "Đang nhận đơn"],
              ["off", "Tạm ngừng"],
            ]
          : tab === "customers"
            ? [
                ["verified", "Đã xác minh"],
                ["pending", "Chưa xác minh"],
              ]
            : tab === "contacts"
              ? Object.entries(labels).slice(6)
              : tab === "reviews"
                ? [5, 4, 3, 2, 1].map((value) => [
                    String(value),
                    value + " sao",
                  ])
                : [];
    content.innerHTML =
      '<section class="panel">' +
      toolbar(
        options,
        tab === "promotions"
          ? button("promotion", "", "+ Thêm mã", true)
          : tab === "vehicles"
            ? '<select id="vehicle-kind" aria-label="Phân loại xe"><option value="">Tất cả loại xe</option><option value="car">Ô tô</option><option value="motorbike">Xe máy</option></select>' +
              button("createVehicle", "", "+ Thêm xe", true)
            : "",
      ) +
      "</section>";
    renderResults();
    const kind = document.getElementById("vehicle-kind");
    if (kind) {
      kind.value = vehicleKind;
      kind.onchange = () => {
        vehicleKind = kind.value;
        renderResults();
      };
    }
    document.getElementById("search").addEventListener("input", (event) => {
      keyword = event.target.value;
      renderResults();
    });
    document.getElementById("filter")?.addEventListener("change", (event) => {
      filter = event.target.value;
      renderResults();
    });
  }
  async function load() {
    data = isAdmin
      ? await MiCar.api("adminData")
      : {
          bookings: (await MiCar.api("staffBookings")).bookings,
          vehicles: MICAR_DATA.vehicles,
          users: [],
          contacts: [],
          reviews: [],
          promotions: [],
          payments: [],
        };
    render();
  }
  async function mutate(action, payload, form = null) {
    if (busy) return;
    busy = true;
    const disabled = [
      ...dialogContent.querySelectorAll("button"),
      document.getElementById("close-dialog"),
    ].map((button) => [button, button.disabled]);
    disabled.forEach(([button]) => (button.disabled = true));
    const errorHost = form || dialogContent;
    errorHost
      .querySelectorAll("[data-dialog-error]")
      .forEach((element) => element.remove());
    try {
      await MiCar.api(action, payload);
    } catch (error) {
      message(error.message, true);
      MiCar.showFieldErrors(
        form || dialogContent.querySelector("form"),
        error.data?.errors,
      );
      const inlineError = document.createElement("p");
      inlineError.dataset.dialogError = "true";
      inlineError.className = "wide action-error";
      inlineError.setAttribute("role", "alert");
      inlineError.textContent = error.message;
      errorHost.append(inlineError);
      inlineError.scrollIntoView({ block: "nearest" });
      return;
    } finally {
      busy = false;
      disabled.forEach(
        ([button, wasDisabled]) => (button.disabled = wasDisabled),
      );
    }
    dialog.close();
    message("Đã lưu thay đổi.");
    try {
      await load();
    } catch (error) {
      message(
        "Đã lưu thay đổi nhưng chưa tải lại được danh sách. Bấm Làm mới để cập nhật.",
        true,
      );
    }
  }

  function formInput(name, label, value = "", type = "text", wide = false) {
    return (
      '<label class="' +
      (wide ? "wide" : "") +
      '">' +
      esc(label) +
      '<input name="' +
      name +
      '" type="' +
      type +
      '" value="' +
      esc(value) +
      '" ' +
      (type === "number" ? 'min="0"' : "") +
      " required></label>"
    );
  }
  function editForm(html, handler) {
    dialogContent.querySelector("form").addEventListener("submit", (event) => {
      event.preventDefault();
      handler(Object.fromEntries(new FormData(event.target)));
    });
  }
  function showBooking(id) {
    const row = data.bookings.find((row) => row.id === id);
    if (!row) return;
    dialogContent.dataset.bookingId = id;
    let actions = "";
    if (!isAdmin && row.status === "pending" && !row.assignedTo)
      actions += button("accept", id, "Tiếp nhận đơn", true);
    if (
      row.status === "pending" &&
      (isAdmin || row.assignedTo === MiCar.getCurrentUser().id)
    )
      actions += button(
        "confirm",
        id,
        "Xác nhận đã nhận " + money(row.depositAmount),
        true,
      );
    if (
      !row.logisticsEnabled &&
      row.status === "confirmed" &&
      (row.deliveryMode !== "delivery" || row.deliveryStatus === "delivered")
    )
      actions += button("start", id, "Bàn giao xe", true);
    if (["confirmed", "ongoing"].includes(row.status) && !row.balancePaid)
      actions += button(
        "balance",
        id,
        "Xác nhận đã thu " +
          money(row.totalAmount - row.depositAmount) +
          " còn lại",
      );
    if (
      row.status === "ongoing" &&
      (!row.logisticsEnabled || row.returnedAt) &&
      row.balancePaid &&
      row.receivedAt &&
      (row.deliveryMode !== "delivery" || row.deliveryStatus === "delivered")
    )
      actions += button(
        "complete",
        id,
        row.logisticsEnabled
          ? "Tất toán đơn sau thu hồi"
          : "Xác nhận trả xe và hoàn tất",
        true,
      );
    if (isAdmin && ["pending", "confirmed"].includes(row.status))
      actions += button(
        "cancel",
        id,
        row.cancelRequested ? "Duyệt yêu cầu hủy" : "Hủy đơn",
      );
    if (isAdmin && row.cancelRequested)
      actions += button("rejectCancel", id, "Từ chối yêu cầu hủy");
    if (isAdmin && row.status === "cancelled" && row.paymentStatus === "paid")
      actions += button(
        "refund",
        id,
        "Ghi nhận đã hoàn " + money(row.refundAmount || 0),
      );
    if (
      !row.logisticsEnabled &&
      ["confirmed", "ongoing"].includes(row.status) &&
      row.deliveryMode === "delivery"
    ) {
      if (row.deliveryStatus === "waiting")
        actions += button("delivery", id, "Bắt đầu giao xe");
      if (row.deliveryStatus === "delivering")
        actions += button("delivered", id, "Xác nhận đã giao");
    }
    if (isAdmin && ["pending", "confirmed", "ongoing"].includes(row.status)) {
      actions +=
        '<form id="assign-form" class="assignment"><select name="staffId" aria-label="Nhân viên phụ trách" required><option value="">Chọn nhân viên phụ trách</option>' +
        data.users
          .filter((user) => user.role === "staff")
          .map(
            (user) =>
              '<option value="' +
              user.id +
              '" ' +
              (String(user.id) === row.assignedTo ? "selected" : "") +
              ">" +
              esc(profile(user).fullName || user.email) +
              "</option>",
          )
          .join("") +
        '</select><button type="submit" class="button small">Phân công</button></form>';
    }
    if (
      isAdmin ||
      (row.assignedTo === MiCar.getCurrentUser().id &&
        ["pending", "confirmed", "ongoing"].includes(row.status))
    )
      actions +=
        '<a class="button small" target="_blank" rel="noopener" href="api/index.php?action=documents&kind=license&userId=' +
        encodeURIComponent(row.userId) +
        '">Xem GPLX</a><a class="button small" target="_blank" rel="noopener" href="api/index.php?action=documents&kind=identity&userId=' +
        encodeURIComponent(row.userId) +
        '">Xem CCCD</a>';
    open(
      "Đơn thuê " + id,
      '<div class="detail-grid">' +
        field("Khách hàng", row.renterName) +
        field("Trạng thái", labels[row.status]) +
        field("Số điện thoại", row.renterPhone) +
        field("Email", row.renterEmail) +
        field("Xe thuê", carName(row.carId)) +
        field(
          "Ngày nhận / trả",
          row.pickupDate +
            " " +
            row.pickupTime +
            " → " +
            row.returnDate +
            " " +
            row.returnTime,
        ) +
        field(
          "Hình thức nhận",
          row.deliveryMode === "delivery" ? "Giao tận nơi" : "Nhận tại xe",
        ) +
        field("Địa chỉ", row.deliveryAddress) +
        field("Hết hạn giữ chỗ", date(row.expiresAt)) +
        field(
          "Thanh toán",
          row.paymentStatus === "paid"
            ? "Đã nhận tiền giữ chỗ"
            : row.paymentStatus === "refunded"
              ? "Đã ghi nhận hoàn theo chính sách"
              : row.paymentReportedAt
                ? "Khách báo đã chuyển — chờ đối soát"
                : "Chưa xác nhận",
        ) +
        field(
          "Khoản còn lại",
          row.balancePaid
            ? "Đã thu " + money(row.totalAmount - row.depositAmount)
            : "Chưa thu " + money(row.totalAmount - row.depositAmount),
        ) +
        (row.status === "cancelled"
          ? field(
              "Phần giữ chỗ được hoàn",
              money(row.depositRefund ?? row.refundAmount ?? 0),
            ) +
            field("Phần còn lại được hoàn", money(row.balanceRefund ?? 0)) +
            field(
              "Tiền giữ lại theo chính sách",
              money(row.retainedAmount ?? 0),
            ) +
            field("Tổng cần hoàn", money(row.refundAmount ?? 0))
          : "") +
        field("Ghi chú", row.note || "—") +
        field(
          "Yêu cầu hủy",
          row.cancelRequested
            ? row.cancelReason || "Đang chờ xử lý"
            : row.cancelReason || "—",
        ) +
        '</div><div class="detail-grid">' +
        field("Tiền thuê", money(row.pricePerDay * row.days)) +
        field("Phí giao", money(row.deliveryFee)) +
        field("Bảo hiểm", money(row.insuranceFee)) +
        field("Giảm giá", money(row.discountAmount)) +
        '</div><div class="detail-total"><div>Tổng tiền <strong>' +
        money(row.totalAmount) +
        "</strong></div><div>Giữ chỗ 30% <strong>" +
        money(row.depositAmount) +
        '</strong></div></div><div class="actions">' +
        (actions || '<span class="muted">Đơn này đã kết thúc xử lý.</span>') +
        "</div>",
    );
    if (row.logisticsEnabled)
      dialogContent.insertAdjacentHTML(
        "beforeend",
        '<p class="muted">Giao nhận và biên bản được quản lý riêng; hoàn tất đơn chỉ là tất toán sau khi xe về kho.</p><a class="button primary" href="manage.html?id=' +
          encodeURIComponent(row.id) +
          '">Mở giao nhận / biên bản</a>',
      );
    else
      dialogContent.insertAdjacentHTML(
        "beforeend",
        MiCarUI.renderConditionPhotos(row),
      );
    if (
      !row.logisticsEnabled &&
      (isAdmin || row.assignedTo === MiCar.getCurrentUser().id) &&
      ["confirmed", "ongoing"].includes(row.status)
    ) {
      dialogContent.insertAdjacentHTML(
        "beforeend",
        `<form id="condition-upload" class="condition-upload"><h3>Thêm ảnh tình trạng xe</h3><label>Mốc đối chiếu<select name="stage"><option value="handover">Lúc giao xe</option>${row.status === "ongoing" ? '<option value="return">Lúc nhận xe trả</option>' : ""}</select></label><label>Ảnh JPG/PNG/WebP, tối đa 5 MB mỗi ảnh · 10 ảnh mỗi mốc<input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple required></label><label>Ghi chú tình trạng<textarea name="note" maxlength="1000" placeholder="Ví dụ: vết xước cản trước, mức nhiên liệu…"></textarea></label><button type="submit" class="primary">Tải ảnh lên</button><p role="status" id="condition-feedback"></p></form>`,
      );
      const form = dialogContent.querySelector("#condition-upload");
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const button = form.querySelector("button");
        if (button.disabled) return;
        const feedback = form.querySelector("#condition-feedback");
        const files = [...form.elements.photos.files];
        const stage = form.elements.stage.value;
        let saved = 0;
        button.disabled = true;
        feedback.textContent = "Đang tải ảnh…";
        try {
          if (
            files.some(
              (f) =>
                !["image/jpeg", "image/png", "image/webp"].includes(f.type) ||
                f.size > 5 * 1024 * 1024,
            )
          )
            throw new Error("Mỗi ảnh phải là JPG/PNG/WebP tối đa 5 MB.");
          const existing = (row.conditionPhotos || []).filter(
            (p) => p.stage === stage,
          ).length;
          if (existing + files.length > 10)
            throw new Error(
              "Tối đa 10 ảnh mỗi mốc. Hiện có " + existing + " ảnh.",
            );
          for (const file of files) {
            const result = await MiCar.uploadConditionPhoto(
              id,
              stage,
              file,
              form.elements.note.value,
            );
            row.conditionPhotos = result.photos;
            saved++;
          }
          dialogContent.querySelector(".condition-evidence").outerHTML =
            MiCarUI.renderConditionPhotos(row);
          form.reset();
          feedback.textContent = "Đã lưu " + saved + " ảnh.";
        } catch (error) {
          feedback.textContent =
            (saved ? "Đã lưu " + saved + " ảnh. " : "") + error.message;
          dialogContent.querySelector(".condition-evidence").outerHTML =
            MiCarUI.renderConditionPhotos(row);
        } finally {
          button.disabled = false;
        }
      });
    }
  }
  function detail(action, id) {
    if (action === "booking") {
      showBooking(id);
      return;
    }
    if (action === "createVehicle" || action === "vehicle") {
      const editing = action === "vehicle";
      const existing = editing
        ? data.vehicles.find((vehicle) => vehicle.id === id)
        : null;
      const select = (name, label, options) =>
        "<label>" +
        label +
        '<select name="' +
        name +
        '">' +
        options
          .map(
            ([value, text]) =>
              '<option value="' + esc(value) + '">' + esc(text) + "</option>",
          )
          .join("") +
        "</select></label>";
      const choices = (values) => values.map((value) => [value, value]);
      open(
        editing ? "Chỉnh sửa thông tin xe" : "Thêm xe cho thuê",
        '<form class="form-grid">' +
          '<h3 class="wide form-section">Thông tin xe</h3>' +
          formInput("name", "Tên xe") +
          formInput("id", "Mã xe duy nhất (vd. toyota-vios-2025)") +
          select("vehicleType", "Phân loại", [
            ["car", "Ô tô"],
            ["motorbike", "Xe máy"],
          ]) +
          formInput("brand", "Hãng xe") +
          formInput(
            "year",
            "Năm sản xuất",
            new Date().getFullYear(),
            "number",
          ) +
          select(
            "bodyType",
            "Kiểu xe",
            choices(["Sedan", "SUV/CUV", "SUV", "Hatchback", "MPV", "Pickup"]),
          ) +
          formInput("seats", "Số chỗ", 5, "number") +
          select("transmission", "Hộp số", choices(["Tự động", "Số sàn"])) +
          select(
            "fuel",
            "Nhiên liệu",
            choices(["Xăng", "Dầu", "Dầu diesel", "Điện", "Hybrid"]),
          ) +
          formInput("consumption", "Tiêu hao / quãng đường", "Chưa cập nhật") +
          formInput("ownerName", "Tên chủ xe / đơn vị cho thuê") +
          '<h3 class="wide form-section">Địa điểm & giá thuê</h3>' +
          select(
            "cityId",
            "Thành phố",
            MiCar.getCurrentUser()
              ? MICAR_DATA.cities.map((city) => [city.id, city.name])
              : [],
          ) +
          formInput("district", "Quận / huyện") +
          formInput("address", "Địa chỉ nhận xe", "", "text", true) +
          formInput("pricePerDay", "Giá thuê / ngày (đ)", "", "number") +
          formInput("deliveryFee", "Phí giao xe (đ)", 0, "number") +
          formInput(
            "kmLimit",
            "Giới hạn km / ngày (theo quy định)",
            500,
            "number",
          ) +
          formInput("overKmFee", "Phí vượt km (đ/km)", 20000, "number") +
          formInput("overTimeFee", "Phí quá giờ (đ/giờ)", 100000, "number") +
          formInput(
            "cleaningFee",
            "Phí vệ sinh nếu bẩn (đ)",
            200000,
            "number",
          ) +
          '<h3 class="wide form-section">Ảnh & giới thiệu</h3>' +
          '<label class="wide">Link ảnh xe, mỗi dòng một link (tối đa 10 ảnh)<textarea name="images" rows="3" placeholder="https://..." required></textarea></label>' +
          '<label class="wide">Tiện ích, ngăn cách bằng dấu phẩy<input name="features" placeholder="Bluetooth, Camera lùi, Túi khí"></label>' +
          '<label class="wide">Mô tả xe<textarea name="description" rows="3"></textarea></label>' +
          '<div class="wide checkbox-row"><label><input type="checkbox" name="delivery">Giao tận nơi</label><label><input type="checkbox" name="noDeposit">Miễn thế chấp tài sản</label><label><input type="checkbox" name="active" checked>Đang nhận đặt xe</label></div>' +
          '<p id="vehicle-form-error" class="wide" role="alert"></p>' +
          '<button class="button primary" type="submit">Thêm xe cho thuê</button></form>',
      );
      const vehicleForm = dialogContent.querySelector("form");
      for (const [key, value] of Object.entries({
        kmLimit: 500,
        overKmFee: 20000,
        overTimeFee: 100000,
        cleaningFee: 200000,
      })) {
        vehicleForm.elements[key].value = value;
        vehicleForm.elements[key].readOnly = true;
      }
      const photoField = document.createElement("label");
      photoField.className = "wide";
      photoField.innerHTML =
        'Tải ảnh xe từ thiết bị (tối đa 10 ảnh, mỗi ảnh 5 MB)<input type="file" id="vehicle-photos" accept="image/jpeg,image/png,image/webp" multiple><span id="photo-upload-status" role="status"></span>';
      vehicleForm
        .querySelector("[name=images]")
        .parentElement.before(photoField);
      photoField
        .querySelector("input")
        .addEventListener("change", async (event) => {
          const files = [...event.target.files];
          const images = vehicleForm.elements.images;
          const existing = images.value
            .split(/\r?\n/)
            .map((value) => value.trim())
            .filter(Boolean);
          const status = photoField.querySelector("span");
          if (existing.length + files.length > 10) {
            status.textContent = "Mỗi xe tối đa 10 ảnh.";
            return;
          }
          const submit = vehicleForm.querySelector("[type=submit]");
          submit.disabled = true;
          try {
            for (const file of files) {
              status.textContent = "Đang tải " + file.name;
              const url = await MiCar.uploadVehiclePhoto(file);
              existing.push(url);
              images.value = existing.join("\n");
            }
            status.textContent =
              "Đã tải " + files.length + " ảnh. Lưu xe để áp dụng.";
          } catch (error) {
            status.textContent = error.message;
          } finally {
            submit.disabled = false;
            event.target.value = "";
          }
        });

      if (editing) {
        for (const [key, value] of Object.entries(existing)) {
          const element = vehicleForm.elements.namedItem(key);
          if (!element) continue;
          if (element.type === "checkbox") element.checked = value === true;
          else if (key === "images") element.value = value.join("\n");
          else if (key === "features") element.value = value.join(", ");
          else if (typeof value !== "object") element.value = value;
        }
        vehicleForm.elements.ownerName.value = existing.owner.name;
        vehicleForm.elements.id.readOnly = true;
        vehicleForm.elements.id.dataset.manual = "true";
        vehicleForm.querySelector("[type=submit]").textContent = "Lưu thay đổi";
      }

      const syncVehicleType = (keep = false) => {
        const motor = vehicleForm.elements.vehicleType.value === "motorbike";
        const setOptions = (key, values) => {
          const field = vehicleForm.elements[key],
            previous = field.value;
          field.innerHTML = values
            .map((value) => "<option>" + esc(value) + "</option>")
            .join("");
          if (keep && values.includes(previous)) field.value = previous;
        };
        setOptions(
          "bodyType",
          motor
            ? ["Xe tay ga", "Xe số", "Xe côn tay"]
            : ["Sedan", "SUV/CUV", "SUV", "Hatchback", "MPV", "Pickup"],
        );
        setOptions(
          "transmission",
          motor ? ["Tay ga", "Số", "Côn tay"] : ["Tự động", "Số sàn"],
        );
        vehicleForm.elements.seats.min = "2";
        vehicleForm.elements.seats.max = motor ? "2" : "50";
        if (!keep) vehicleForm.elements.seats.value = motor ? "2" : "5";
      };
      for (const [key, value] of Object.entries({
        kmLimit: 500,
        overKmFee: 20000,
        overTimeFee: 100000,
        cleaningFee: 200000,
      }))
        vehicleForm.elements[key].value = value;
      // Populate valid options before restoring an existing motorcycle's values.
      if (existing) {
        vehicleForm.elements.vehicleType.value = existing.vehicleType || "car";
        syncVehicleType();
        vehicleForm.elements.bodyType.value = existing.bodyType;
        vehicleForm.elements.transmission.value = existing.transmission;
        vehicleForm.elements.seats.value = existing.seats;
      } else syncVehicleType();
      vehicleForm.elements.vehicleType.onchange = () => syncVehicleType();

      vehicleForm
        .querySelector("[name=name]")
        .addEventListener("input", (event) => {
          const idInput = vehicleForm.querySelector("[name=id]");
          if (!idInput.dataset.manual)
            idInput.value = event.target.value
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .replace(/đ/gi, "d")
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-|-$/g, "");
        });
      vehicleForm
        .querySelector("[name=id]")
        .addEventListener(
          "input",
          (event) => (event.target.dataset.manual = "true"),
        );
      vehicleForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (busy) return;
        const payload = Object.fromEntries(new FormData(vehicleForm));
        payload.images = payload.images
          .split(/\r?\n/)
          .map((url) => url.trim())
          .filter(Boolean);
        for (const key of ["delivery", "noDeposit", "active"])
          payload[key] = vehicleForm.elements[key].checked;
        payload.instantBook = editing ? existing.instantBook === true : false;
        const submit = vehicleForm.querySelector("[type=submit]");
        busy = true;
        submit.disabled = true;
        try {
          await MiCar.api(
            editing ? "adminSaveVehicle" : "adminCreateVehicle",
            payload,
          );
          dialog.close();
          message(
            (editing ? "Đã cập nhật xe " : "Đã thêm xe ") + payload.name + ".",
          );
          await load();
        } catch (error) {
          MiCar.showFieldErrors(vehicleForm, error.data?.errors);
          document.getElementById("vehicle-form-error").textContent =
            error.message;
        } finally {
          busy = false;
          submit.disabled = false;
        }
      });
      return;
    }
    if (action === "customer") {
      const row = data.users.find((row) => String(row.id) === id);
      if (!row) return;
      const p = profile(row);
      const self = String(row.id) === String(MiCar.getCurrentUser().id);
      const documentLink = (available, kind, label) =>
        available
          ? `<a class="button" target="_blank" rel="noopener" href="api/index.php?action=documents&kind=${kind}&userId=${encodeURIComponent(id)}">${label} ↗</a>`
          : `<span class="muted">Chưa có ảnh ${label.replace("Xem ", "")}</span>`;
      const verificationReady = !!(
        p.cccd &&
        p.licenseNumber &&
        row.hasIdentityDocument &&
        row.hasLicenseDocument
      );
      open(
        "Hồ sơ " + (p.fullName || row.email),
        '<div class="detail-grid">' +
          field("Họ tên", p.fullName) +
          field("Email", row.email) +
          field("Số điện thoại", row.phone) +
          field("Địa chỉ", p.address) +
          "</div>" +
          (row.role === "customer" ||
          row.hasIdentityDocument ||
          row.hasLicenseDocument
            ? '<section class="account-section"><h3>Giấy tờ thuê xe</h3><div class="detail-grid">' +
              field("CCCD", p.cccd) +
              field("GPLX", p.licenseNumber) +
              field(
                "Trạng thái",
                p.licenseVerified
                  ? "Đã xác minh"
                  : p.verificationStatus === "rejected"
                    ? "Đã từ chối"
                    : "Chưa xác minh",
              ) +
              '</div><div class="document-links">' +
              documentLink(row.hasIdentityDocument, "identity", "Xem CCCD") +
              documentLink(row.hasLicenseDocument, "license", "Xem GPLX") +
              "</div>" +
              (!verificationReady
                ? '<p class="muted">Chưa đủ số và ảnh CCCD/GPLX để duyệt xác minh. Giấy tờ được đối chiếu khi giao xe trong bản demo.</p>'
                : "") +
              (verificationReady ||
              row.hasIdentityDocument ||
              row.hasLicenseDocument
                ? '<form id="account-verification" class="form-grid"><label class="wide">Ghi chú xác minh (không bắt buộc)<input name="note" maxlength="1000" value="' +
                  esc(p.verificationNote || "") +
                  '"></label><label>Quyết định<select name="status" required><option value="">Chọn quyết định</option>' +
                  (verificationReady
                    ? '<option value="verified">Duyệt xác minh</option>'
                    : "") +
                  '<option value="rejected">Từ chối xác minh</option></select></label><button class="button primary" type="submit">Lưu kết quả</button></form>'
                : "") +
              "</section>"
            : ""),
      );
      const verification = dialogContent.querySelector("#account-verification");
      verification?.addEventListener("submit", (event) => {
        event.preventDefault();
        mutate(
          "adminVerify",
          { ...Object.fromEntries(new FormData(verification)), id },
          verification,
        );
      });
      if (row.role === "staff") {
        const activityForm = document.createElement("form");
        activityForm.className = "form-grid account-section";
        activityForm.id = "account-availability";
        activityForm.innerHTML =
          '<h3 class="wide">Trạng thái nhận việc</h3><label>Phân công giao nhận<select name="active"><option value="true">Đang nhận việc</option><option value="false">Tạm nghỉ nhận việc</option></select></label><button class="button" type="submit">Lưu trạng thái nhận việc</button><p class="wide muted">Chỉ tạm nghỉ khi đã xử lý hoặc chuyển hết công việc đang mở.</p>';
        activityForm.elements.active.value = String(
          row.logistics_active !== false,
        );
        activityForm.onsubmit = (event) => {
          event.preventDefault();
          if (confirm("Cập nhật trạng thái nhận việc của nhân viên?"))
            mutate(
              "logistics",
              {
                operation: "employeeActive",
                employeeId: row.id,
                active: activityForm.elements.active.value === "true",
              },
              activityForm,
            );
        };
        dialogContent.append(activityForm);
      }
      const roleForm = document.createElement("form");
      roleForm.className = "form-grid account-section";
      roleForm.id = "account-role";
      roleForm.innerHTML =
        '<h3 class="wide">Phân quyền tài khoản</h3><label>Vai trò tài khoản<select name="role"' +
        (self ? " disabled" : "") +
        ">" +
        [
          ["customer", "Người dùng"],
          ["staff", "Nhân viên"],
          ["admin", "Admin"],
        ]
          .map(
            ([value, label]) =>
              '<option value="' +
              value +
              '"' +
              (row.role === value ? " selected" : "") +
              ">" +
              label +
              "</option>",
          )
          .join("") +
        "</select></label>" +
        (self
          ? '<p class="muted">Nhờ một Admin khác thay đổi quyền của bạn.</p>'
          : '<button class="button" type="submit" disabled>Lưu phân quyền</button>');
      if (!self) {
        roleForm.elements.role.addEventListener(
          "change",
          () =>
            (roleForm.querySelector("button").disabled =
              roleForm.elements.role.value === row.role),
        );
        roleForm.addEventListener("submit", (event) => {
          event.preventDefault();
          if (
            roleForm.elements.role.value !== row.role &&
            confirm("Cập nhật quyền của tài khoản này?")
          )
            mutate(
              "adminRole",
              { id, role: roleForm.elements.role.value },
              roleForm,
            );
        });
      }
      dialogContent.append(roleForm);
      if (!self) {
        const passwordForm = document.createElement("form");
        passwordForm.id = "account-password";
        passwordForm.className = "form-grid account-section";
        passwordForm.innerHTML =
          '<h3 class="wide">Hỗ trợ đặt lại mật khẩu</h3><label>Mật khẩu Admin hiện tại<input name="currentAdminPassword" type="password" autocomplete="current-password" required></label><label>Mật khẩu mới của tài khoản<input name="newPassword" type="password" autocomplete="new-password" minlength="8" required></label><button class="button" type="submit">Đặt lại mật khẩu</button>';
        passwordForm.addEventListener("submit", (event) => {
          event.preventDefault();
          if (
            confirm(
              "Đặt lại mật khẩu và đăng xuất các phiên hiện có của tài khoản này?",
            )
          )
            mutate(
              "adminResetPassword",
              {
                id,
                currentAdminPassword:
                  passwordForm.elements.currentAdminPassword.value,
                newPassword: passwordForm.elements.newPassword.value,
              },
              passwordForm,
            );
        });
        dialogContent.append(passwordForm);
      }
      return;
    }
    if (action === "promotion") {
      const row = data.promotions.find((row) => row.code === id) || {
        code: "",
        title: "",
        validUntil: "",
        discountPercent: 10,
        maxDiscount: 200000,
        minDays: 1,
      };
      open(
        id ? "Chỉnh sửa ưu đãi" : "Thêm mã ưu đãi",
        '<form class="form-grid">' +
          formInput("code", "Mã ưu đãi", row.code) +
          formInput("title", "Tên chương trình", row.title) +
          '<label class="wide">Mô tả mã giảm giá<textarea name="desc" rows="3" maxlength="2000" placeholder="Nhập nội dung ưu đãi và điều kiện áp dụng">' +
          esc(row.desc || "") +
          "</textarea></label>" +
          formInput("validUntil", "Hạn dùng (dd/mm/yyyy)", row.validUntil) +
          formInput(
            "discountPercent",
            "Giảm phần trăm (0 nếu giảm cố định)",
            row.discountPercent || 0,
            "number",
          ) +
          formInput(
            "discountFixed",
            "Số tiền giảm cố định",
            row.discountFixed || 0,
            "number",
          ) +
          formInput(
            "maxDiscount",
            "Giảm tối đa (0 = không giới hạn)",
            row.maxDiscount || 0,
            "number",
          ) +
          formInput(
            "minDays",
            "Số ngày thuê tối thiểu",
            row.minDays || 1,
            "number",
          ) +
          '<label>Trạng thái<select name="active"><option value="true">Đang bật</option><option value="false" ' +
          (row.active === false ? "selected" : "") +
          '>Tạm dừng</option></select></label><button class="button primary" type="submit">Lưu mã ưu đãi</button></form>',
      );
      if (id) dialogContent.querySelector("[name=code]").readOnly = true;
      editForm("", (values) =>
        mutate("adminPromotion", {
          ...values,
          active: values.active === "true",
        }),
      );
      return;
    }
    if (action === "contact") {
      const row = data.contacts.find((row) => String(row.id) === id);
      const p = contact(row);
      open(
        "Phiếu hỗ trợ HT-" + id,
        '<div class="detail-grid">' +
          field("Người gửi", p.name) +
          field("Chủ đề", p.topic) +
          field("Email", p.email) +
          field("Điện thoại", p.phone) +
          '</div><p class="text-block">' +
          esc(p.message) +
          '</p><form class="form-grid"><label>Trạng thái<select name="status">' +
          ["new", "processing", "done"]
            .map(
              (status) =>
                '<option value="' +
                status +
                '" ' +
                ((p.status || "new") === status ? "selected" : "") +
                ">" +
                labels[status] +
                "</option>",
            )
            .join("") +
          '</select></label><label>Ghi chú xử lý<textarea name="note" rows="3">' +
          esc(p.note || "") +
          '</textarea></label><label class="wide">Phản hồi cho khách<textarea name="reply" rows="3">' +
          esc(p.reply || "") +
          '</textarea></label><button class="button primary" type="submit">Lưu xử lý</button></form>',
      );
      editForm("", (values) => mutate("adminContact", { ...values, id }));
      return;
    }
    if (action === "review") {
      const row = data.reviews.find((row) => String(row.id) === id);
      open(
        "Đánh giá của " + row.author,
        '<div class="detail-grid">' +
          field("Xe", carName(row.car_id)) +
          field("Đơn thuê", row.booking_id) +
          '</div><p class="rating">' +
          "★".repeat(row.rating) +
          '</p><p class="text-block">' +
          esc(row.comment) +
          '</p><div class="actions">' +
          button(
            "toggleReview",
            id,
            row.hidden ? "Hiện đánh giá" : "Ẩn đánh giá",
            true,
          ) +
          "</div>",
      );
    }
  }
  dialogContent.addEventListener("submit", (event) => {
    if (event.target.id !== "assign-form") return;
    event.preventDefault();
    const id = dialogContent.dataset.bookingId;
    if (id)
      mutate("staffUpdate", {
        id,
        operation: "assign",
        staffId: event.target.elements.staffId.value,
      });
  });
  document.addEventListener("click", (event) => {
    const target = event.target.closest("[data-action]");
    if (!target || busy) return;
    const { action, id } = target.dataset;
    if (
      [
        "booking",
        "vehicle",
        "createVehicle",
        "customer",
        "promotion",
        "contact",
        "review",
      ].includes(action)
    ) {
      detail(action, id);
      return;
    }
    if (action === "toggleReview") {
      const row = data.reviews.find((row) => String(row.id) === id);
      mutate("adminReview", { id, hidden: !row.hidden });
      return;
    }
    if (
      ["confirm", "cancel", "refund", "complete", "balance"].includes(action) &&
      !window.confirm(target.textContent + "?")
    )
      return;
    if (action === "rejectCancel") {
      const reason = window.prompt("Nhập lý do từ chối yêu cầu hủy:");
      if (reason?.trim())
        mutate("staffUpdate", { id, operation: action, reason: reason.trim() });
      return;
    }
    if (
      ![
        "accept",
        "start",
        "delivery",
        "confirm",
        "cancel",
        "refund",
        "complete",
        "balance",
        "delivered",
        "delivering",
        "approveCancel",
      ].includes(action)
    )
      return;
    mutate("staffUpdate", {
      id,
      operation: action === "delivered" ? "delivery" : action,
      deliveryStatus: action === "delivered" ? "delivered" : "delivering",
    });
  });
  document.getElementById("close-dialog").addEventListener("click", () => {
    if (!busy) dialog.close();
  });
  dialog.addEventListener("cancel", (event) => {
    if (busy) event.preventDefault();
  });
  document.getElementById("refresh").addEventListener("click", () =>
    load()
      .then(() => message("Dữ liệu đã được cập nhật."))
      .catch((error) => message(error.message, true)),
  );
  try {
    await (window.MICAR_WORKSPACE_READY || MiCar.initialize());
    const user = MiCar.getCurrentUser();
    if (!user || !["admin", "staff"].includes(user.role)) {
      content.innerHTML =
        '<div class="empty">Vui lòng đăng nhập bằng tài khoản nhân viên.<br><br><a class="button primary" href="login.html?redirect=manage.html">Đăng nhập</a></div>';
      return;
    }
    isAdmin = user.role === "admin";
    if (!isAdmin) {
      location.replace("manage.html#bookings");
      return;
    }
    if (isAdmin) {
      for (const key of Object.keys(pages))
        if (!["vehicles", "customers", "promotions"].includes(key))
          delete pages[key];
      if (!pages[location.hash.slice(1)])
        history.replaceState(null, "", "#vehicles");
    }
    if (!isAdmin) {
      for (const key of Object.keys(pages))
        if (key !== "bookings") delete pages[key];
      if (!pages[location.hash.slice(1)])
        history.replaceState(null, "", "#bookings");
      document.querySelector(".logo small").textContent = "NHÂN VIÊN";
      document.querySelector(".eyebrow").textContent = "MICAR / NHÂN VIÊN";
    }
    document.getElementById("staff-name").textContent =
      user.fullName || "Nhân viên";
    document.getElementById("avatar").textContent = (
      user.fullName || "M"
    ).slice(0, 1);
    await load();
  } catch (error) {
    content.innerHTML =
      '<div class="empty">Không tải được dữ liệu quản trị. Hãy kiểm tra kết nối và thử làm mới.</div>';
    message(error.message, true);
  }
})();
