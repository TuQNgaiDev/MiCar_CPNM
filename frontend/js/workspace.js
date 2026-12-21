// One dashboard for administration and assigned delivery work.
(async () => {
  window.MICAR_WORKSPACE_READY = MiCar.initialize();
  await window.MICAR_WORKSPACE_READY;
  const user = MiCar.getCurrentUser();
  const root = document.getElementById("orders-workspace");
  root.hidden = false;
  if (!user || !["admin", "staff"].includes(user.role)) {
    root.innerHTML = user
      ? '<div class="flow-empty">Bạn đã đăng nhập nhưng không có quyền truy cập trang quản lý.<br><br><a class="flow-button" href="index.html">Về trang chủ</a></div>'
      : '<div class="flow-empty">Vui lòng đăng nhập bằng tài khoản admin hoặc nhân viên.<br><br><a class="flow-button" href="login.html?redirect=manage.html">Đăng nhập</a></div>';
    return;
  }
  const admin = user.role === "admin";
  const getView = () =>
    admin &&
    ["vehicles", "customers", "promotions"].includes(location.hash.slice(1))
      ? location.hash.slice(1)
      : "bookings";
  const view = getView();
  if (!admin && location.hash !== "#bookings")
    history.replaceState(
      null,
      "",
      location.pathname + location.search + "#bookings",
    );
  document.querySelector(".logo small").textContent = admin
    ? "QUẢN TRỊ"
    : "NHÂN VIÊN";
  document.querySelector(".topbar > span").textContent = admin
    ? "Dashboard quản trị"
    : "Dashboard nhân viên";
  document.getElementById("staff-name").textContent = user.fullName;
  document.getElementById("avatar").textContent = (user.fullName || "M").slice(
    0,
    1,
  );
  const icons = {
    bookings:
      '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2m6 2V2M9 10h6m-6 4h6m-6 4h4"/>',
    vehicles:
      '<path d="m4 10 2-6h12l2 6M3 10h18v8H3zM6 18v3m12-3v3M6 14h2m8 0h2"/>',
    customers:
      '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3m2-16a3 3 0 0 1 0 6m1 4a5 5 0 0 1 3 4v2"/>',
  };
  icons.promotions =
    '<path d="M3 3h8l10 10-8 8L3 11z"/><circle cx="7" cy="7" r="1"/>';
  const items = [["bookings", admin ? "Đơn thuê" : "Công việc"]];
  if (admin)
    items.push(
      ["vehicles", "Xe cho thuê"],
      ["customers", "Tài khoản"],
      ["promotions", "Quản lý ưu đãi"],
    );
  document.getElementById("navigation").innerHTML = items
    .map(
      ([key, label]) =>
        `<a href="manage.html#${key}" class="${key === view ? "active" : ""}" ${key === view ? 'aria-current="page"' : ""}><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${icons[key]}</svg></span><span class="nav-label">${label}</span></a>`,
    )
    .join("");
  document.getElementById("logout").onclick = async () => {
    if (window.MICAR_CONFIRM_LEAVE && !window.MICAR_CONFIRM_LEAVE()) return;
    try {
      await MiCar.logout();
      location.href = "login.html?redirect=manage.html";
    } catch (error) {
      MiCar.showToast(error.message, "error");
    }
  };
  // Switching sections resets local form state and loads only its controller.
  window.addEventListener("hashchange", () => {
    if (getView() !== view) location.reload();
  });
  root.hidden = view !== "bookings";
  document.getElementById("management-workspace").hidden = view === "bookings";
  document.title = (admin ? "Quản trị" : "Công việc") + " — MiCar";
  const script = document.createElement("script");
  const entry = document.getElementById("workspace-entry");
  script.src =
    view === "bookings" ? entry.dataset.flowSrc : entry.dataset.adminSrc;
  script.onerror = () =>
    MiCar.showToast(
      "Không tải được giao diện. Vui lòng tải lại trang.",
      "error",
    );
  document.body.append(script);
})().catch((error) => {
  document.getElementById("orders-workspace").hidden = false;
  document.getElementById("flow-root").textContent = error.message;
});
