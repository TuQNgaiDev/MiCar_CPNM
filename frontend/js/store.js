// MiCar — API client, session cache, formatting and notifications.
(function () {
  window.MICAR_DATA = {
    vehicles: [],
    cities: [],
    promos: [],
    reviews: [],
    faqs: [],
  };
  // Escape HTML to avoid XSS when rendering user inputs
  function escapeHTML(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatVND(amount) {
    const num = Math.round(Number(amount) || 0);
    return num.toLocaleString("vi-VN") + "đ";
  }

  function formatShortPrice(amount) {
    const num = Number(amount) || 0;
    if (num >= 1000000) {
      const tr = num / 1000000;
      const fixed =
        tr % 1 === 0 ? tr.toFixed(0) : tr.toFixed(2).replace(/0$/, "");
      return fixed + "tr";
    }
    return Math.round(num / 1000) + "K";
  }

  function formatDateVN(isoDate) {
    if (!isoDate) return "";
    const parts = String(isoDate).split("-");
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  function toISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function getDefaultDates() {
    const start = new Date();
    start.setDate(start.getDate() + 1);
    const end = new Date();
    end.setDate(end.getDate() + 3);
    return { pickupDate: toISODate(start), returnDate: toISODate(end) };
  }

  function rentalDuration(
    pickupDate,
    returnDate,
    pickupTime = "08:00",
    returnTime = "20:00",
    price = 0,
  ) {
    const seconds =
      (Date.parse(returnDate + "T" + returnTime + ":00+07:00") -
        Date.parse(pickupDate + "T" + pickupTime + ":00+07:00")) /
      1000;
    const days = Math.max(1, Math.floor(seconds / 86400)),
      rentalHours = seconds >= 86400 ? Math.floor((seconds % 86400) / 3600) : 0;
    return {
      days,
      rentalHours,
      hourFee: Math.round((price * rentalHours) / 24),
      subtotal: days * price + Math.round((price * rentalHours) / 24),
    };
  }
  function calcRentalDays(
    pickupDate,
    returnDate,
    pickupTime = "08:00",
    returnTime = "20:00",
  ) {
    return rentalDuration(pickupDate, returnDate, pickupTime, returnTime).days;
  }
  function serviceOpen(value) {
    const h = Number(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        hourCycle: "h23",
      }).format(new Date(value)),
    );
    return h >= 5 && h < 22;
  }
  function validatePromo(code, subtotal, days) {
    const clean = String(code || "")
      .trim()
      .toUpperCase();
    if (!clean) return { valid: false, discount: 0, message: "" };
    const promo = (window.MICAR_DATA.promos || []).find(
      (p) => p.code === clean,
    );
    const parts = promo?.validUntil?.split("/");
    const expired =
      parts &&
      new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]) + 1) <=
        new Date();
    if (!promo || expired) {
      return {
        valid: false,
        discount: 0,
        message: "Mã giảm giá không tồn tại hoặc đã hết hạn.",
      };
    }
    if (promo.minDays && days < promo.minDays) {
      return {
        valid: false,
        discount: 0,
        message: `Mã ${promo.code} áp dụng cho đơn thuê từ ${promo.minDays} ngày trở lên.`,
      };
    }
    let discount = 0;
    if (promo.discountPercent) {
      discount = Math.round((subtotal * promo.discountPercent) / 100);
      if (promo.maxDiscount) discount = Math.min(discount, promo.maxDiscount);
    } else if (promo.discountFixed) {
      discount = promo.discountFixed;
    }
    return {
      valid: true,
      code: promo.code,
      discount,
      message: `Đã áp dụng mã ${promo.code} (-${formatVND(discount)})`,
    };
  }

  // Toast helper
  function showToast(message, type = "success") {
    let container = document.getElementById("toast-container");
    if (!container) {
      container = document.createElement("div");
      container.id = "toast-container";
      document.body.appendChild(container);
    }
    container.replaceChildren();
    const toast = document.createElement("div");
    const toneClass =
      type === "error"
        ? "bg-red-700 text-white border-red-800"
        : type === "info"
          ? "bg-neutral-900 text-white border-neutral-800"
          : "bg-neutral-900 text-white border-neutral-800";
    const dotClass =
      type === "error"
        ? "bg-red-300"
        : type === "info"
          ? "bg-sky-300"
          : "bg-emerald-400";

    toast.className = `toast-item flex items-center gap-2.5 px-4 py-3 rounded-lg border text-sm font-medium shadow-lg ${toneClass}`;
    toast.innerHTML = `<span class="w-2 h-2 rounded-full shrink-0 ${dotClass}"></span><span>${escapeHTML(
      message,
    )}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transition = "opacity 180ms ease";
      setTimeout(() => toast.remove(), 200);
    }, 3000);
  }

  function normalizePhone(value) {
    const clean = String(value ?? "")
      .replace(/[\s().-]+/gu, "")
      .replace(/^(?:\+84|84)([35789][0-9]{8})$/, "0$1");
    if (!/^0[35789][0-9]{8}$/.test(clean))
      throw Error(
        "Số điện thoại di động Việt Nam cần 10 chữ số, bắt đầu bằng 03, 05, 07, 08 hoặc 09; có thể dùng +84.",
      );
    return clean;
  }
  function accountToday() {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  }
  function validateAccount(data) {
    const clean = { ...data },
      errors = {};
    for (const key of ["fullName", "renterName"])
      if (Object.hasOwn(clean, key)) {
        const name = String(clean[key] ?? "")
          .replace(/\s+/gu, " ")
          .trim();
        if (!name || [...name].length > 100)
          errors[key] =
            "Họ tên cần từ 1 đến 100 ký tự, không chỉ gồm khoảng trắng.";
        clean[key] = name;
      }
    for (const key of ["phone", "renterPhone"])
      if (Object.hasOwn(clean, key))
        try {
          clean[key] = normalizePhone(clean[key]);
        } catch (e) {
          errors[key] = e.message;
        }
    if (Object.hasOwn(clean, "dob") && clean.dob) {
      const d = String(clean.dob),
        parsed = new Date(d + "T00:00:00Z"),
        today = accountToday();
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(d) ||
        Number.isNaN(+parsed) ||
        parsed.toISOString().slice(0, 10) !== d ||
        d > today
      )
        errors.dob = "Ngày sinh phải là ngày hợp lệ và không được ở tương lai.";
    }
    if (Object.keys(errors).length) {
      const error = Error(Object.values(errors)[0]);
      error.errors = errors;
      throw error;
    }
    return clean;
  }
  function showFieldErrors(form, errors = {}, map = {}) {
    if (!form || !errors) return;
    let first;
    for (const [key, message] of Object.entries(errors)) {
      const field =
        form.elements.namedItem(key) ||
        document.getElementById(map[key] || key);
      if (!field || !form.contains(field)) continue;
      field.setAttribute("aria-invalid", "true");
      field.setCustomValidity(message);
      field.addEventListener(
        "input",
        () => {
          field.setCustomValidity("");
          field.removeAttribute("aria-invalid");
        },
        { once: true },
      );
      first ||= field;
    }
    if (first) {
      first.focus();
      first.reportValidity();
    }
  }
  let currentUser = null;
  let bookings = [];
  let csrf = "";
  async function api(action, payload) {
    let response;
    try {
      response = await fetch(
        "api/index.php?action=" + encodeURIComponent(action),
        {
          method: payload === undefined ? "GET" : "POST",
          headers:
            payload === undefined
              ? {}
              : { "Content-Type": "application/json", "X-CSRF-Token": csrf },
          credentials: "same-origin",
          body: payload === undefined ? undefined : JSON.stringify(payload),
        },
      );
    } catch (cause) {
      throw new Error("Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.");
    }
    let result;
    try {
      result = await response.json();
    } catch (cause) {
      throw new Error(
        "Máy chủ chưa trả về dữ liệu hợp lệ. Vui lòng tải lại để kiểm tra trạng thái trước khi thử lại.",
      );
    }
    if (!result || typeof result !== "object")
      throw new Error(
        "Máy chủ chưa trả về dữ liệu hợp lệ. Vui lòng tải lại để kiểm tra trạng thái.",
      );
    if (!response.ok) {
      const error = new Error(result.message || "Không thể xử lý yêu cầu.");
      error.status = response.status;
      error.data = result;
      throw error;
    }
    return result;
  }
  async function getAvailability(params) {
    let response;
    try {
      response = await fetch(
        "api/index.php?action=availability&" + new URLSearchParams(params),
        { credentials: "same-origin" },
      );
    } catch {
      throw Error("Không kiểm tra được lịch xe. Kiểm tra kết nối và thử lại.");
    }
    const data = await response.json().catch(() => null);
    if (!data || !response.ok || !Array.isArray(data.unavailable))
      throw Error(data?.message || "Chưa tải được lịch xe. Vui lòng thử lại.");
    return data;
  }
  async function initialize() {
    const result = await api("bootstrap");
    csrf = result.csrf;
    currentUser = result.user;
    Object.assign(window.MICAR_DATA, result.catalog);
    document.querySelectorAll("[data-site]").forEach((element) => {
      element.textContent =
        window.MICAR_DATA.site?.[element.dataset.site] || "Chưa cập nhật";
    });
    if (currentUser) bookings = (await api("bookings")).bookings;
  }
  function getCurrentUser() {
    return currentUser;
  }
  async function login(identifier, password) {
    try {
      if (!identifier.includes("@")) {
        try {
          identifier = normalizePhone(identifier);
        } catch (error) {
          error.errors = { identifier: error.message };
          throw error;
        }
      }
      const result = await api("login", { identifier, password });
      currentUser = result.user;
      bookings = (await api("bookings")).bookings;
      return result;
    } catch (error) {
      return {
        ok: false,
        message: error.message,
        errors: error.errors || error.data?.errors,
      };
    }
  }
  async function register(payload) {
    try {
      payload = validateAccount(payload);
      const result = await api("register", payload);
      currentUser = result.user;
      return result;
    } catch (error) {
      return {
        ok: false,
        message: error.message,
        errors: error.errors || error.data?.errors,
      };
    }
  }
  async function logout() {
    await api("logout", {});
    currentUser = null;
    bookings = [];
  }
  async function updateProfile(patch) {
    try {
      patch = validateAccount(patch);
      const result = await api("updateProfile", patch);
      currentUser = result.user;
      return result;
    } catch (error) {
      return {
        ok: false,
        message: error.message,
        errors: error.errors || error.data?.errors,
      };
    }
  }
  async function changePassword(currentPassword, newPassword) {
    try {
      return await api("changePassword", { currentPassword, newPassword });
    } catch (error) {
      return { ok: false, message: error.message };
    }
  }
  function getBookings() {
    return bookings;
  }
  async function createBooking(data) {
    if (data.totalAmount === undefined || data.depositAmount === undefined) {
      const result = await api("quote", data);
      data = { ...data, ...result.quote };
    }
    const result = await api("createBooking", data);
    bookings.unshift(result.booking);
    return result.booking;
  }
  async function cancelBooking(id, reason) {
    await api("cancelBooking", { id, reason });
    bookings = (await api("bookings")).bookings;
    return true;
  }
  function getReviewsByCar(car) {
    return (window.MICAR_DATA.reviews || [])
      .filter((review) => review.car_id === car.id)
      .map((review) => ({
        ...review,
        date: new Date(review.date).toLocaleDateString("vi-VN"),
      }));
  }
  async function addReview(carId, review) {
    await api("review", { carId, ...review });
    const result = await api("bootstrap");
    window.MICAR_DATA.reviews = result.catalog.reviews;
  }
  function getCarById(id) {
    return (
      window.MICAR_DATA.vehicles.find((car) => car.id === id) ||
      bookings.find((booking) => booking.carId === id)?.vehicle ||
      null
    );
  }
  async function saveContactMessage(data) {
    return (await api("contact", data)).entry;
  }

  function prepareDocumentFile(file) {
    if (!["image/jpeg", "image/png"].includes(file.type))
      throw new Error("Chọn ảnh JPG hoặc PNG.");
    if (file.size > 5 * 1024 * 1024)
      throw new Error("Mỗi ảnh tối đa 5 MB. Hãy chọn ảnh nhỏ hơn.");
    return file;
  }

  async function uploadDocument(kind, file) {
    const form = new FormData();
    form.append("kind", kind);
    form.append("document", await prepareDocumentFile(file));
    const response = await fetch("api/index.php?action=documents", {
      method: "POST",
      headers: { "X-CSRF-Token": csrf },
      body: form,
      credentials: "same-origin",
    });
    const result = await response.json().catch(() => ({
      message:
        response.status === 413
          ? "Ảnh quá lớn. Hãy chọn ảnh tối đa 5 MB."
          : "Không tải được ảnh. Hãy thử lại.",
    }));
    if (!response.ok) throw new Error(result.message);
    return result;
  }
  async function uploadVehiclePhoto(file) {
    const form = new FormData();
    form.append("photo", file);
    const response = await fetch("api/index.php?action=vehiclePhoto", {
      method: "POST",
      headers: { "X-CSRF-Token": csrf },
      credentials: "same-origin",
      body: form,
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message);
    return result.url;
  }
  async function uploadConditionPhoto(bookingId, stage, file, note) {
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    )
      throw new Error("Chọn ảnh JPG/PNG/WebP tối đa 5 MB.");
    const form = new FormData();
    form.append("bookingId", bookingId);
    form.append("stage", stage);
    form.append("photo", file);
    form.append("note", note);
    const response = await fetch("api/index.php?action=conditionPhotos", {
      method: "POST",
      headers: { "X-CSRF-Token": csrf },
      credentials: "same-origin",
      body: form,
    });
    const result = await response.json().catch(() => ({
      message: "Không tải được ảnh. Kiểm tra ảnh tối đa 5 MB rồi thử lại.",
    }));
    if (!response.ok) throw new Error(result.message);
    return result;
  }
  async function uploadLogisticsPhoto(form) {
    const response = await fetch("api/index.php?action=logisticsPhoto", {
      method: "POST",
      headers: { "X-CSRF-Token": csrf },
      credentials: "same-origin",
      body: form,
    });
    const result = await response
      .json()
      .catch(() => ({ message: "Không tải được ảnh; mỗi ảnh tối đa 5 MB." }));
    if (!response.ok) throw new Error(result.message);
    return result;
  }
  window.MiCar = {
    uploadLogisticsPhoto,
    uploadConditionPhoto,
    uploadVehiclePhoto,
    uploadDocument,
    prepareDocumentFile,
    getRentalPolicy: () =>
      window.MICAR_DATA.rentalPolicy || {
        dailyKm: 500,
        kmThreshold: 10,
        kmRate: 20000,
        lateThresholdMinutes: 120,
        hourRate: 100000,
      },
    vehicleTypeLabel: (car) =>
      car?.vehicleType === "motorbike" ? "Xe máy" : "Ô tô",
    getAvailability,
    accountToday,
    normalizePhone,
    validateAccount,
    showFieldErrors,
    initialize,
    api,
    escapeHTML,
    formatVND,
    formatShortPrice,
    formatDateVN,
    toISODate,
    getDefaultDates,
    rentalDuration,
    serviceOpen,
    calcRentalDays,
    validatePromo,
    showToast,
    getCurrentUser,
    login,
    register,
    logout,
    updateProfile,
    changePassword,
    getBookings,
    createBooking,
    cancelBooking,
    getReviewsByCar,
    addReview,
    getCarById,
    saveContactMessage,
  };
})();
