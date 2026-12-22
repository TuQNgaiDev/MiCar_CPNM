// MiCar - Reusable UI components (Header, Footer, Car Card, Icons)
(function () {
  const esc = (s) => window.MiCar.escapeHTML(s);

  const ICONS = {
    pin: `<svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 21s7-4.5 7-11a7 7 0 1 0-14 0c0 6.5 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/></svg>`,
    star: `<svg class="w-4 h-4 shrink-0 text-amber-400 fill-amber-400" viewBox="0 0 20 20"><path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.286 3.96a1 1 0 0 0 .95.69h4.162c.969 0 1.371 1.24.588 1.81l-3.367 2.447a1 1 0 0 0-.364 1.118l1.287 3.96c.3.921-.755 1.688-1.54 1.118l-3.366-2.447a1 1 0 0 0-1.176 0l-3.366 2.447c-.784.57-1.838-.197-1.539-1.118l1.287-3.96a1 1 0 0 0-.364-1.118L2.063 9.387c-.783-.57-.38-1.81.588-1.81h4.162a1 1 0 0 0 .95-.69l1.286-3.96Z"/></svg>`,
    bolt: `<svg class="w-3.5 h-3.5 shrink-0" fill="currentColor" viewBox="0 0 20 20"><path d="M11.3 1.046A1 1 0 0 1 12 2v5h4a1 1 0 0 1 .82 1.573l-7 10A1 1 0 0 1 8 18v-5H4a1 1 0 0 1-.82-1.573l7-10a1 1 0 0 1 1.12-.38Z"/></svg>`,
    check: `<svg class="w-4 h-4 shrink-0 text-[#10a352]" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="m5 13 4 4L19 7"/></svg>`,
    menu: `<svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16"/></svg>`,
    chevronDown: `<svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="m6 9 6 6 6-6"/></svg>`,
    logo: `<svg class="w-7 h-7 shrink-0" viewBox="0 0 32 32" fill="none"><rect width="32" height="32" rx="8" fill="#10a352"/><path d="M7.5 19.5h17l-2.1-5.8a2 2 0 0 0-1.9-1.2h-9a2 2 0 0 0-1.9 1.2L7.5 19.5Z" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><path d="M7.5 19.5v3h2.5v-1.5h12V22.5h2.5v-3" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="11" cy="17.5" r="1" fill="#fff"/><circle cx="21" cy="17.5" r="1" fill="#fff"/></svg>`,
  };

  function getInitials(name) {
    if (!name) return "U";
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0][0].toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function renderHeader(activePage) {
    const mount = document.getElementById("site-header");
    if (!mount) return;
    const user = window.MiCar.getCurrentUser();

    const navItem = (href, label, key) => {
      const isActive = activePage === key;
      return `<a href="${href}" class="text-sm font-medium transition-colors whitespace-nowrap ${
        isActive ? "text-[#10a352]" : "text-neutral-700 hover:text-neutral-950"
      }">${label}</a>`;
    };

    const authDesktop = user
      ? `
        <div class="relative" id="user-menu-wrap">
          <button id="user-menu-btn" type="button" class="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full border border-neutral-200 hover:border-neutral-300 bg-white transition-colors">
            <span class="w-7 h-7 rounded-full bg-[#10a352] text-white text-xs font-semibold flex items-center justify-center">${esc(getInitials(user.fullName))}</span>
            <span class="text-sm font-medium text-neutral-800 max-w-[130px] truncate">${esc(user.fullName)}</span>
            ${ICONS.chevronDown}
          </button>
          <div id="user-menu-panel" class="hidden absolute right-0 mt-2 w-56 rounded-xl bg-white border border-neutral-200 shadow-lg py-1.5 z-50">
            <div class="px-3.5 py-2 border-b border-neutral-100">
              <p class="text-sm font-semibold text-neutral-900 truncate">${esc(user.fullName)}</p>
              <p class="text-xs text-neutral-500 truncate">${esc(user.email)}</p>
            </div>
            ${["admin", "staff"].includes(user.role) ? '<a href="manage.html" class="block px-3.5 py-2 text-sm font-semibold text-[#10a352] hover:bg-emerald-50">' + (user.role === "admin" ? "Trang quản trị" : "Trang nhân viên") + "</a>" : ""}
            <a href="profile.html" class="block px-3.5 py-2 text-sm text-neutral-700 hover:bg-neutral-50">Thông tin cá nhân</a>
            <a href="my-bookings.html" class="block px-3.5 py-2 text-sm text-neutral-700 hover:bg-neutral-50">Đơn thuê của tôi</a>
            <div class="border-t border-neutral-100 mt-1 pt-1">
              <button type="button" data-action="logout" class="w-full text-left px-3.5 py-2 text-sm text-red-600 hover:bg-red-50">Đăng xuất</button>
            </div>
          </div>
        </div>
      `
      : `
        <a href="register.html" class="header-auth-link header-auth-register">Đăng ký</a>
        <a href="login.html" class="header-auth-link header-auth-login">Đăng nhập</a>
      `;

    const authMobile = user
      ? `
        <div class="pt-3 mt-3 border-t border-neutral-100 flex flex-col gap-1">
          <p class="px-3 py-1 text-xs font-semibold text-neutral-500 uppercase tracking-wide">${esc(user.fullName)}</p>
          ${["admin", "staff"].includes(user.role) ? '<a href="manage.html" class="px-3 py-2.5 text-sm font-semibold text-[#10a352] rounded-lg hover:bg-emerald-50">' + (user.role === "admin" ? "Trang quản trị" : "Trang nhân viên") + "</a>" : ""}
          <a href="profile.html" class="px-3 py-2.5 text-sm font-medium text-neutral-800 rounded-lg hover:bg-neutral-100">Thông tin cá nhân</a>
          <a href="my-bookings.html" class="px-3 py-2.5 text-sm font-medium text-neutral-800 rounded-lg hover:bg-neutral-100">Đơn thuê của tôi</a>
          <button type="button" data-action="logout" class="text-left px-3 py-2.5 text-sm font-medium text-red-600 rounded-lg hover:bg-red-50">Đăng xuất</button>
        </div>
      `
      : `
        <div class="pt-3 mt-3 border-t border-neutral-100 grid grid-cols-2 gap-2 px-1">
          <a href="register.html" class="header-auth-link header-auth-register">Đăng ký</a>
          <a href="login.html" class="header-auth-link header-auth-login">Đăng nhập</a>
        </div>
      `;

    mount.innerHTML = `
      <header class="sticky top-0 z-40 bg-white border-b border-neutral-200">
        <div class="site-header-row max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <a href="index.html" class="site-header-brand flex items-center gap-2 shrink-0">
            <span class="micar-brand"><svg class="micar-brand-car" aria-hidden="true" viewBox="0 0 32 24" fill="currentColor"><path d="M9 2h14a3 3 0 0 1 3 2.5l1 4.5h1a3 3 0 0 1 3 3v6a2 2 0 0 1-2 2v1a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-1H8v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1a2 2 0 0 1-2-2v-6a3 3 0 0 1 3-3h1l1-4.5A3 3 0 0 1 9 2Zm.1 3L8.3 9h15.4l-.8-4H9.1ZM6 12v4h5v-4H6Zm15 0v4h5v-4h-5Z"/></svg>Mi<span>Car</span></span>
          </a>

          <nav class="site-header-nav hidden lg:flex items-center gap-7" aria-label="Điều hướng chính">
            ${navItem("index.html", "Trang chủ", "home")}
            ${navItem("vehicles.html", "Thuê xe", "vehicles")}
            ${navItem("my-bookings.html", "Đơn của tôi", "bookings")}


          </nav>

          <div class="site-header-account hidden lg:flex items-center gap-2 shrink-0">
            ${authDesktop}
          </div>

          <button id="mobile-menu-btn" type="button" class="lg:hidden p-2 rounded-lg text-neutral-700 hover:bg-neutral-100" aria-label="Mở menu" aria-expanded="false">
            ${ICONS.menu}
          </button>
        </div>

        <div id="mobile-menu-panel" class="hidden lg:hidden border-t border-neutral-200 bg-white px-4 py-3">
          <nav class="flex flex-col gap-1">
            <a href="index.html" class="px-3 py-2.5 text-sm font-medium rounded-lg ${activePage === "home" ? "bg-emerald-50 text-[#10a352]" : "text-neutral-800 hover:bg-neutral-100"}">Trang chủ</a>
            <a href="vehicles.html" class="px-3 py-2.5 text-sm font-medium rounded-lg ${activePage === "vehicles" ? "bg-emerald-50 text-[#10a352]" : "text-neutral-800 hover:bg-neutral-100"}">Thuê xe</a>
            <a href="my-bookings.html" class="px-3 py-2.5 text-sm font-medium rounded-lg ${activePage === "bookings" ? "bg-emerald-50 text-[#10a352]" : "text-neutral-800 hover:bg-neutral-100"}">Đơn của tôi</a>
          </nav>

          ${authMobile}
        </div>
      </header>
    `;

    // Bind dropdown & mobile menu
    const userBtn = document.getElementById("user-menu-btn");
    const userPanel = document.getElementById("user-menu-panel");
    if (userBtn && userPanel) {
      userBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        userPanel.classList.toggle("hidden");
      });
      document.addEventListener("click", (e) => {
        if (
          !userPanel.classList.contains("hidden") &&
          !e.target.closest("#user-menu-wrap")
        ) {
          userPanel.classList.add("hidden");
        }
      });
    }

    const mobileBtn = document.getElementById("mobile-menu-btn");
    const mobilePanel = document.getElementById("mobile-menu-panel");
    if (mobileBtn && mobilePanel) {
      mobileBtn.addEventListener("click", () => {
        const isHidden = mobilePanel.classList.toggle("hidden");
        mobileBtn.setAttribute("aria-expanded", String(!isHidden));
      });
    }

    mount.querySelectorAll('[data-action="logout"]').forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await window.MiCar.logout();
        } catch (error) {
          window.MiCar.showToast(error.message, "error");
          return;
        }
        window.MiCar.showToast("Đã đăng xuất khỏi tài khoản", "info");
        setTimeout(() => {
          window.location.href = "index.html";
        }, 400);
      });
    });
  }

  function renderFooter() {
    const mount = document.getElementById("site-footer");
    if (!mount) return;
    const site = window.MICAR_DATA.site || {};
    mount.innerHTML = `
      <footer class="bg-white border-t border-neutral-200 mt-16">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div class="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-12 gap-8 lg:gap-10">
            <div class="md:col-span-3 lg:col-span-5">
              <a href="index.html" class="inline-flex items-center gap-2 mb-3.5">
                <span class="micar-brand"><svg class="micar-brand-car" aria-hidden="true" viewBox="0 0 32 24" fill="currentColor"><path d="M9 2h14a3 3 0 0 1 3 2.5l1 4.5h1a3 3 0 0 1 3 3v6a2 2 0 0 1-2 2v1a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-1H8v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1a2 2 0 0 1-2-2v-6a3 3 0 0 1 3-3h1l1-4.5A3 3 0 0 1 9 2Zm.1 3L8.3 9h15.4l-.8-4H9.1ZM6 12v4h5v-4H6Zm15 0v4h5v-4h-5Z"/></svg>Mi<span>Car</span></span>
              </a>
              <p class="text-sm text-neutral-600 leading-relaxed max-w-md">
                MiCar giúp bạn đặt xe, theo dõi giao nhận và đối chiếu tình trạng xe rõ ràng trong từng chuyến. Demo tại Hà Nội, Đà Nẵng và TP.HCM.
              </p>
            </div>

            <div class="lg:col-span-2">
              <h3 class="text-sm font-semibold text-neutral-900 mb-3.5">Dịch vụ xe</h3>
              <ul class="space-y-2.5 text-sm text-neutral-600">
                <li><a href="vehicles.html" class="hover:text-[#10a352] transition-colors">Thuê xe tự lái</a></li>
                <li><a href="my-bookings.html" class="hover:text-[#10a352] transition-colors">Quản lý đơn thuê</a></li><li><a href="policies.html" class="hover:text-[#10a352] transition-colors">Quy định thuê xe</a></li>
              </ul>
            </div>

            <div class="lg:col-span-3"><h3 class="text-sm font-semibold text-neutral-900 mb-3.5">Hành trình của bạn</h3><ul class="space-y-2.5 text-sm text-neutral-600"><li><a href="vehicles.html">Chọn xe và đặt lịch</a></li><li><a href="my-bookings.html">Theo dõi đơn & biên bản</a></li><li><a href="profile.html">Tài khoản cá nhân</a></li></ul></div>
            <div class="lg:col-span-2">
              <h3 class="text-sm font-semibold text-neutral-900 mb-3.5">Khu vực hoạt động</h3>
              <ul class="space-y-2.5 text-sm text-neutral-600">
                <li><a href="vehicles.html?city=hn" class="hover:text-[#10a352] transition-colors">Thuê xe Hà Nội</a></li>
                <li><a href="vehicles.html?city=dn" class="hover:text-[#10a352] transition-colors">Thuê xe Đà Nẵng</a></li>
                <li><a href="vehicles.html?city=hcm" class="hover:text-[#10a352] transition-colors">Thuê xe TP. Hồ Chí Minh</a></li>
              </ul>
            </div>
          </div>

          <div class="mt-10 pt-6 border-t border-neutral-200/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-neutral-500">
            <p>© ${new Date().getFullYear()} ${esc(site.companyName || "MiCar")}${site.registration ? " · ĐKKD: " + esc(site.registration) : ""}</p>
            <p>${esc(site.address || "Thuê xe tự lái · Hà Nội · Đà Nẵng · TP.HCM")}</p>
          </div>
        </div>
      </footer>
    `;
  }

  function renderCarCard(car, queryString = "") {
    const detailHref = `vehicle-detail.html?id=${encodeURIComponent(car.id)}${queryString ? "&" + queryString : ""}`;
    const imgSrc = (car.images && car.images[0]) || "";

    return `
      <article class="car-card bg-white border border-neutral-200 rounded-xl overflow-hidden flex flex-col">
        <div class="relative aspect-[4/3] bg-neutral-100 overflow-hidden">
          <a href="${detailHref}" class="block w-full h-full">
            <img
              src="${esc(imgSrc)}"
              alt="${esc(car.name)}"
              loading="lazy"
              class="car-thumb w-full h-full object-cover"
              onerror="this.src='https://placehold.co/640x480/f3f4f6/6b7280?text=${encodeURIComponent(car.brand)}'"
            />
          </a>
          <div class="absolute bottom-2.5 left-2.5 flex items-center gap-1.5">
            ${car.isRented ? '<span class="px-2 py-0.5 rounded-md bg-neutral-900/80 text-white text-[11px] font-medium">Đang cho thuê</span>' : ""}
            ${car.discountTag ? `<span class="px-2 py-0.5 rounded-md bg-orange-500 text-white text-[11px] font-semibold">Giảm ${esc(car.discountTag.replace("-", ""))}</span>` : ""}
            ${car.noDeposit ? `<span class="px-2 py-0.5 rounded-md bg-neutral-900/80 text-white text-[11px] font-medium" title="Vẫn thanh toán giữ chỗ 30%">Miễn thế chấp tài sản</span>` : ""}
          </div>
        </div>

        <a href="${detailHref}" class="p-3.5 flex flex-col flex-1">
          <div class="flex flex-wrap items-center gap-1.5 mb-2">
            <span class="px-2 py-0.5 rounded bg-neutral-100 text-neutral-700 text-[11px] font-medium">${MiCar.vehicleTypeLabel(car)}</span>
            <span class="px-2 py-0.5 rounded bg-emerald-50 text-[#0d8a44] text-[11px] font-medium">${esc(car.transmission)}</span>
            <span class="px-2 py-0.5 rounded bg-neutral-100 text-neutral-700 text-[11px] font-medium">${car.seats} chỗ</span>
            ${car.delivery ? `<span class="px-2 py-0.5 rounded bg-sky-50 text-sky-700 text-[11px] font-medium">Giao tận nơi</span>` : ""}
          </div>

          <h3 class="text-[15px] font-bold text-neutral-900 leading-snug mb-1.5 line-clamp-1">${esc(car.name)}</h3>

          <div class="flex items-center gap-1 text-xs text-neutral-500 mb-3">
            ${ICONS.pin}
            <span class="truncate">${esc(car.district)}, ${esc(car.city)}</span>
          </div>

          <div class="mt-auto pt-2.5 border-t border-neutral-100 flex items-end justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1 text-xs text-neutral-600">
              ${car.trips > 0 ? "<span>" + car.trips + " chuyến</span>" : ""}
            </div>
            <div class="text-right leading-tight">
              ${car.originalPrice > car.pricePerDay ? `<span class="block text-[11px] text-neutral-400 line-through">${window.MiCar.formatShortPrice(car.originalPrice)}</span>` : ""}
              <span class="text-base font-bold text-[#10a352]">${window.MiCar.formatShortPrice(car.pricePerDay)}</span><span class="text-xs text-neutral-500 font-normal">/ngày</span>
            </div>
          </div>
        </a>
      </article>
    `;
  }

  function renderAccountSidebar(activeTab) {
    const user = window.MiCar.getCurrentUser();
    if (!user) return "";
    const item = (href, label, key) =>
      `<a href="${href}" class="block px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
        activeTab === key
          ? "bg-emerald-50 text-[#0d8a44]"
          : "text-neutral-700 hover:bg-neutral-50 hover:text-neutral-950"
      }">${label}</a>`;

    return `
      <aside class="bg-white border border-neutral-200 rounded-xl p-5 lg:sticky lg:top-24">
        <div class="flex items-center gap-3 pb-4 mb-4 border-b border-neutral-100">
          <div class="w-12 h-12 rounded-full bg-[#10a352] text-white font-bold flex items-center justify-center shrink-0">
            ${esc(getInitials(user.fullName))}
          </div>
          <div class="min-w-0">
            <p class="font-bold text-neutral-900 truncate">${esc(user.fullName)}</p>
            <p class="text-xs text-neutral-500">Thành viên từ ${esc(user.joined || "2025")}</p>
          </div>
        </div>
        <nav class="space-y-1">
          ${item("profile.html", "Thông tin cá nhân", "info")}

          ${item("my-bookings.html", "Đơn thuê", "bookings")}
          ${item("profile.html?tab=password", "Đổi mật khẩu", "password")}
        </nav>
        <div class="pt-3 mt-3 border-t border-neutral-100">
          <button type="button" id="sidebar-logout-btn" class="w-full text-left px-3.5 py-2.5 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 transition-colors">Đăng xuất</button>
        </div>
      </aside>
    `;
  }

  function statusMeta(status) {
    switch (status) {
      case "pending":
        return {
          label: "Chờ xác nhận",
          cls: "bg-amber-50 text-amber-800 border-amber-200",
        };
      case "confirmed":
        return {
          label: "Đã xác nhận",
          cls: "bg-emerald-50 text-[#0d8a44] border-emerald-200",
        };
      case "ongoing":
        return {
          label: "Đang thuê",
          cls: "bg-sky-50 text-sky-800 border-sky-200",
        };
      case "completed":
        return {
          label: "Hoàn thành",
          cls: "bg-neutral-100 text-neutral-700 border-neutral-200",
        };
      case "expired":
        return {
          label: "Hết hạn giữ chỗ",
          cls: "bg-neutral-100 text-neutral-700 border-neutral-200",
        };
      case "cancelled":
        return {
          label: "Đã hủy",
          cls: "bg-red-50 text-red-700 border-red-200",
        };
      default:
        return {
          label: status,
          cls: "bg-neutral-100 text-neutral-700 border-neutral-200",
        };
    }
  }

  function renderConditionPhotos(booking) {
    const photos = booking.conditionPhotos || [];
    return `<section class="condition-evidence"><h3>Ảnh đối chiếu tình trạng xe</h3><div class="condition-stages">${[
      ["handover", "Lúc giao xe"],
      ["return", "Lúc nhận xe trả"],
    ]
      .map(
        ([stage, label]) =>
          `<div><h4>${label}</h4><div class="condition-gallery">${
            photos
              .filter((p) => p.stage === stage)
              .map((p) => {
                const url =
                  "api/index.php?action=conditionPhotos&bookingId=" +
                  encodeURIComponent(booking.id) +
                  "&photoId=" +
                  encodeURIComponent(p.id);
                return `<figure><a href="${esc(url)}" target="_blank" rel="noopener"><img src="${esc(url)}" alt="${label}" loading="lazy" /></a><figcaption>${esc(p.actorName)} · ${esc(new Date(p.createdAt).toLocaleString("vi-VN"))}${p.note ? `<br>${esc(p.note)}` : ""}</figcaption></figure>`;
              })
              .join("") || '<p class="condition-empty">Chưa có ảnh.</p>'
          }</div></div>`,
      )
      .join("")}</div></section>`;
  }

  function renderPayment(booking) {
    if (booking.status !== "pending") return "";
    const bank = booking.paymentInstructions;
    if (!bank) return "";
    const expired = Date.parse(booking.expiresAt) <= Date.now();
    const reported = Boolean(booking.paymentReportedAt);
    const query = new URLSearchParams({
      amount: String(booking.depositAmount),
      addInfo: bank.content,
      accountName: bank.accountName,
    });
    const qr =
      "https://img.vietqr.io/image/" +
      encodeURIComponent(bank.bankBin) +
      "-" +
      encodeURIComponent(bank.account) +
      "-compact2.png?" +
      query;
    return `<section class="mt-5 p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 text-left" data-payment-panel data-expires="${esc(booking.expiresAt)}">
      <h3 class="font-semibold">Thanh toán giữ chỗ</h3><p class="text-sm font-medium text-[#10a352] mt-2">Quét mã và xác nhận đã chuyển khoản để hệ thống ghi nhận tiền giữ chỗ.</p>
      ${expired ? "" : `<img src="${esc(qr)}" alt="Mã VietQR chuyển khoản giữ chỗ" referrerpolicy="no-referrer" class="mx-auto my-3 w-60 max-w-full rounded-lg" />`}
      <p class="text-sm mt-2">${esc(bank.bank)} · <strong>${esc(bank.account)}</strong><br>${esc(bank.accountName)}</p>
      <p class="text-sm mt-2">Số tiền: <strong>${MiCar.formatVND(booking.depositAmount)}</strong><br>Nội dung: <strong>${esc(bank.content)}</strong></p>
      <p class="text-xs text-neutral-600 mt-3">Sau khi bạn xác nhận đã chuyển khoản, hệ thống ghi nhận đã nhận tiền giữ chỗ 30% và xác nhận đơn. Thời hạn giữ chỗ 15 phút áp dụng trước khi xác nhận.</p>
      <button type="button" data-report-payment="${esc(booking.id)}" ${expired || reported ? "disabled" : ""} class="mt-3 px-4 py-2 rounded-lg bg-[#10a352] text-white text-sm font-semibold disabled:opacity-60">${expired ? "Đã hết thời gian giữ chỗ" : reported ? "Đơn đã xác nhận" : "Xác nhận đã chuyển khoản"}</button>
      <p data-payment-message role="status" class="mt-2 text-sm"></p>
    </section>`;
  }
  document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-report-payment]");
    if (!button || button.disabled) return;
    const panel = button.closest("[data-payment-panel]");
    const message = panel.querySelector("[data-payment-message]");
    button.disabled = true;
    try {
      const result = await MiCar.api("reportPayment", {
        id: button.dataset.reportPayment,
      });
      button.textContent = "Đơn đã xác nhận";
      const complete = document.getElementById("step-3-ind");
      if (complete) {
        complete.className =
          "flex items-center gap-2 text-[#10a352] font-semibold";
        complete.querySelector("span").className =
          "w-6 h-6 rounded-full bg-[#10a352] text-white text-xs flex items-center justify-center";
        document.getElementById("step-2-ind")?.removeAttribute("aria-current");
        complete.setAttribute("aria-current", "step");
      }
      panel.removeAttribute("data-expires");
      message.textContent = result.message;
      setTimeout(
        () =>
          (location.href =
            "booking-status.html?id=" +
            encodeURIComponent(button.dataset.reportPayment)),
        700,
      );
    } catch (error) {
      message.textContent = error.message;
      button.disabled = false;
    }
  });
  setInterval(() => {
    document.querySelectorAll("[data-payment-panel]").forEach((panel) => {
      if (
        !panel.dataset.expires ||
        Date.parse(panel.dataset.expires) > Date.now()
      )
        return;
      const button = panel.querySelector("[data-report-payment]");
      button.disabled = true;
      button.textContent = "Đã hết thời gian giữ chỗ";
      panel.querySelector("img")?.remove();
    });
  }, 1000);

  function renderOrderImage(car) {
    const src = car?.images?.[0] || "assets/car-placeholder.svg";
    return `<img class="flow-car-thumb" src="${esc(src)}" alt="${esc(car?.name || "Xe thuê")}" loading="lazy" />`;
  }
  document.addEventListener(
    "error",
    (event) => {
      const image = event.target;
      if (
        image instanceof HTMLImageElement &&
        image.classList.contains("flow-car-thumb") &&
        !image.dataset.fallback
      ) {
        image.dataset.fallback = "true";
        image.src = "assets/car-placeholder.svg";
      }
    },
    true,
  );
  window.MiCarUI = {
    ICONS,
    renderOrderImage,
    renderPayment,
    renderConditionPhotos,
    renderHeader,
    renderFooter,
    renderCarCard,
    renderAccountSidebar,
    statusMeta,
  };
})();
