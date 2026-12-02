const state = {
  user: null, status: null, view: "dashboard", staffTab: "staff", search: "", studentStatus: "",
  studentPage: 1, studentPageSize: 25, studentSort: "name", studentDirection: "asc",
  buildingId: null, roomId: null, bedId: null, studentId: null, buildingSearch: "", roomSearch: "", roomBuildingId: "all", roomStatus: "all", roomFloor: "all", roomLayout: "grid",
  roomDirectorySearch: "", roomDirectoryFloor: "all", roomDirectoryStatus: "all", bedSearch: "", bedBuildingId: "all", bedStatus: "all", dormitoryCache: null
};
const titles = {
  dashboard: "Genel Bakış", students: "Öğrenciler", rooms: "Odalar", buildings: "Binalar", beds: "Yataklar",
  "building-detail": "Bina Detayı", "room-detail": "Oda Detayı", "student-detail": "Öğrenci Profili", assignments: "Yatak Atamaları",
  departures: "Ayrılış İşlemleri", finance: "Ücret ve Ödemeler", operations: "İzin ve Hareketler", profile: "Profilim",
  reports: "Raporlar", staff: "Personel", users: "Kullanıcılar", audit: "İşlem Geçmişi"
};
const t = key => window.YurtI18n.t(key);
const localeTag = window.YurtI18n.localeTag;
const displayValue = (group, value) => {
  const key = `${group}.${value}`;
  const translated = t(key);
  return translated === key ? value : translated;
};
const roleNames = Object.fromEntries(["Admin", "Dormitory Manager", "Accounting Staff"].map(role => [role, displayValue("roles", role)]));
const page = document.querySelector("#page-content");
const modal = document.querySelector("#modal");
const breadcrumbList = document.querySelector("#breadcrumb-list");
const breadcrumbSeparator = document.querySelector("#breadcrumb-separator");
const currentPageTitle = document.querySelector("#current-page-title");
let activeViewController = null;
let activeViewRequestId = 0;
const iconPaths = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  students: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm11 10v-2a4 4 0 0 0-3-3.87M17 3.13a4 4 0 0 1 0 7.75"/>',
  building: '<path d="M3 21h18M5 21V5l7-3 7 3v16M9 9h.01M15 9h.01M9 13h.01M15 13h.01M10 21v-4h4v4"/>',
  bed: '<path d="M3 18v-7m0 4h18v3m-18 0v3m18-3v3M3 13h5a3 3 0 0 1 3 3v-1a3 3 0 0 1 3-3h4a3 3 0 0 1 3 3"/>',
  chart: '<path d="M3 3v18h18M8 16V9m5 7V5m5 11v-4"/>',
  wallet: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18m-13 5h3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  chevron: '<path d="m7 10 5 5 5-5"/>',
  back: '<path d="m15 18-6-6 6-6M9 12h12"/>',
  close: '<path d="m18 6-12 12M6 6l12 12"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9A7 7 0 0 1 18 7l2 5M4 12l2 5a7 7 0 0 0 12.4-2"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  user: '<path d="M20 21a8 8 0 0 0-16 0m8-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"/>',
  shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>'
};
const icon = (name, size = 18) => `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || iconPaths.chart}</svg>`;

const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const numberFormatter = new Intl.NumberFormat(localeTag, { maximumFractionDigits: 1, numberingSystem: window.YurtI18n.dateSettings.numberingSystem });
const validationNumberFormatter = new Intl.NumberFormat(localeTag, { maximumFractionDigits: 2, numberingSystem: window.YurtI18n.dateSettings.numberingSystem });
const moneyFormatter = new Intl.NumberFormat(localeTag, { style: "currency", currency: "TRY", maximumFractionDigits: 2, numberingSystem: window.YurtI18n.dateSettings.numberingSystem });
const number = value => numberFormatter.format(Number(value || 0));
const validationNumber = value => validationNumberFormatter.format(Number(value || 0));
const money = value => moneyFormatter.format(Number(value || 0));
const date = value => window.YurtDatePicker.date(value);
const dateTime = value => window.YurtDatePicker.dateTime(value);
const initials = value => String(value || "Y").trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toLocaleUpperCase("tr-TR") || "").join("");
const isAdmin = () => state.user?.roles?.includes("Admin");
const isManager = () => state.user?.roles?.some(role => ["Admin", "Dormitory Manager"].includes(role));
const isFinance = () => state.user?.roles?.some(role => ["Admin", "Accounting Staff"].includes(role));

async function api(url, options = {}) {
  const isRead = String(options.method || "GET").toUpperCase() === "GET";
  const viewRequestId = isRead && activeViewController ? activeViewRequestId : null;
  const signal = options.signal || (viewRequestId !== null ? activeViewController.signal : undefined);
  if (signal?.aborted) throw createAbortError();
  const response = await fetch(url, {
    credentials: "same-origin",
    ...options,
    ...(signal ? { signal } : {}),
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) }
  });
  if (viewRequestId !== null && viewRequestId !== activeViewRequestId) throw createAbortError();
  const isLoginAttempt = url === "/api/auth/login" &&
    String(options.method || "GET").toUpperCase() === "POST";
  if (response.status === 401 && !isLoginAttempt) {
    showAuth();
    throw new Error("Oturumunuz sona erdi. Yeniden giriş yapın.");
  }
  if (response.status === 204) return null;
  const contentType = response.headers.get("content-type") || "";
  const result = contentType.includes("json") ? await response.json() : await response.text();
  if (viewRequestId !== null && viewRequestId !== activeViewRequestId) throw createAbortError();
  if (!response.ok) {
    const validation = result?.errors ? Object.values(result.errors).flat().join(" ") : "";
    throw new Error(validation || result?.detail || result?.title || `İstek tamamlanamadı (${response.status}).`);
  }
  return result;
}

function createAbortError() {
  const error = new Error("Sayfa isteği güncelliğini yitirdi.");
  error.name = "AbortError";
  return error;
}

function toast(message, error = false) {
  const region = document.querySelector("#toast-region");
  const item = document.createElement("div");
  item.className = `toast${error ? " error" : ""}`;
  item.innerHTML = `<span class="toast-icon">${error ? "!" : "✓"}</span><span>${esc(message)}</span>`;
  region.append(item);
  setTimeout(() => item.remove(), 4200);
}

async function init() {
  document.documentElement.lang = "tr";
  document.documentElement.dir = "ltr";
  document.title = t("brand.title");
  try {
    const appMode = await api("/api/app-mode", { cache: "no-store" });
    if (appMode.mode === "demo") {
      const banner = document.querySelector("#demo-mode-banner");
      banner.textContent = "TEST / DEMO MODU — YurtYonetimDB_Test · Yalnızca kurgusal veriler";
      banner.hidden = false;
    } else if (appMode.mode !== "normal") {
      throw new Error("Uygulama modu doğrulanamadı.");
    }
  } catch {
    document.querySelector("#loading p").textContent = "Uygulama modu doğrulanamadı. Güvenliğiniz için giriş durduruldu.";
    document.querySelector("#loading .spinner").hidden = true;
    return;
  }
  window.YurtI18n.observe(document.documentElement);
  document.querySelectorAll("[data-i18n]").forEach(element => { element.textContent = t(element.dataset.i18n); });
  document.querySelectorAll("[data-i18n-aria-label]").forEach(element => { element.setAttribute("aria-label", t(element.dataset.i18nAriaLabel)); });
  document.querySelector("#today-date").textContent = date(new Date());
  document.querySelector("#mobile-menu").addEventListener("click", () => document.querySelector("#sidebar").classList.toggle("open"));
  document.querySelector("#refresh-button").addEventListener("click", () => { state.dormitoryCache = null; loadView(state.view); });
  document.querySelector("#auth-screen").addEventListener("click", handleAuthClick);
  window.addEventListener("popstate", restoreLocation);
  document.querySelector("#app-shell").addEventListener("click", handleClick);
  document.querySelector("#app-shell").addEventListener("submit", handleSubmit);
  document.querySelector("#auth-screen").addEventListener("submit", handleSubmit);
  modal.addEventListener("submit", handleSubmit);
  modal.addEventListener("click", event => { if (event.target === modal) modal.close(); });
  window.YurtDatePicker.attach(modal);
  modal.addEventListener("input", normalizeNumericInput);
  restoreLocation(false);
  document.addEventListener("click", event => {
    if (!event.target.closest("[data-account-wrap]")) closeAccountMenus();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeAccountMenus();
  });

  try {
    state.status = await api("/api/auth/status");
    try {
      state.user = await api("/api/auth/me");
      showApp();
    } catch {
      showAuth();
    }
  } catch (error) {
    state.status = { databaseConfigured: false, databaseConnected: false };
    showAuth(error.message || "Uygulama servisine ulaşılamıyor.");
  }
}

function closeAccountMenus() {
  document.querySelectorAll("[data-account-wrap]").forEach(wrapper => {
    const menu = wrapper.querySelector(".account-dropdown");
    const button = wrapper.querySelector("[data-account-toggle]");
    if (menu) menu.hidden = true;
    button?.setAttribute("aria-expanded", "false");
  });
}

const allowedViews = new Set(["dashboard", "buildings", "rooms", "beds", "building-detail", "room-detail", "students", "student-detail", "assignments", "departures", "finance", "operations", "reports", "staff", "users", "audit", "profile"]);
function routeUrl() {
  const params = new URLSearchParams();
  if (state.view !== "dashboard") params.set("view", state.view);
  if (["building-detail", "room-detail"].includes(state.view) && state.buildingId) params.set("building", String(state.buildingId));
  if (state.view === "room-detail" && state.roomId) params.set("room", String(state.roomId));
  if (state.view === "room-detail" && state.bedId) params.set("bed", String(state.bedId));
  if (state.view === "student-detail" && state.studentId) params.set("student", String(state.studentId));
  if (state.view === "building-detail" && state.roomFloor !== "all") params.set("floor", state.roomFloor);
  if (state.view === "rooms") {
    if (state.roomBuildingId !== "all") params.set("buildingFilter", state.roomBuildingId);
    if (state.roomDirectoryFloor !== "all") params.set("floor", state.roomDirectoryFloor);
    if (state.roomDirectoryStatus !== "all") params.set("status", state.roomDirectoryStatus);
    if (state.roomDirectorySearch) params.set("q", state.roomDirectorySearch);
  }
  if (state.view === "beds") {
    if (state.bedBuildingId !== "all") params.set("buildingFilter", state.bedBuildingId);
    if (state.bedStatus !== "all") params.set("status", state.bedStatus);
    if (state.bedSearch) params.set("q", state.bedSearch);
  }
  const query = params.toString();
  return `${window.location.pathname}${query ? `?${query}` : ""}`;
}

function syncRoute({ replace = false } = {}) {
  const next = routeUrl();
  if (`${window.location.pathname}${window.location.search}` !== next) {
    const method = replace ? "replaceState" : "pushState";
    window.history[method]({ view: state.view }, "", next);
  }
}

function restoreLocation(shouldRender = true) {
  const params = new URLSearchParams(window.location.search);
  const requested = params.get("view") || "dashboard";
  state.view = allowedViews.has(requested) ? requested : "dashboard";
  state.buildingId = Number(params.get("building")) || null;
  state.roomId = Number(params.get("room")) || null;
  state.bedId = Number(params.get("bed")) || null;
  state.studentId = Number(params.get("student")) || null;
  if (requested === "building-detail") state.roomFloor = params.get("floor") || "all";
  if (requested === "rooms") {
    state.roomDirectoryFloor = params.get("floor") || "all";
    state.roomDirectoryStatus = params.get("status") || "all";
    state.roomDirectorySearch = params.get("q") || "";
    state.roomBuildingId = params.get("buildingFilter") || "all";
  }
  if (requested === "beds") {
    state.bedStatus = params.get("status") || "all";
    state.bedSearch = params.get("q") || "";
    state.bedBuildingId = params.get("buildingFilter") || "all";
  }
  if (shouldRender && state.user) loadView(state.view, { syncHistory: false });
}

function navigate(view, context = {}) {
  if (!allowedViews.has(view)) view = "dashboard";
  const previousBuildingId = state.buildingId;
  state.view = view;
  state.buildingId = context.buildingId ?? (["building-detail", "room-detail"].includes(view) ? state.buildingId : null);
  state.roomId = context.roomId ?? (view === "room-detail" ? state.roomId : null);
  state.bedId = context.bedId ?? (view === "room-detail" ? state.bedId : null);
  state.studentId = context.studentId ?? (view === "student-detail" ? state.studentId : null);
  if (view === "building-detail" && context.floor === undefined && Number(context.buildingId) !== Number(previousBuildingId)) {
    state.roomFloor = "all"; state.roomSearch = ""; state.roomStatus = "all"; state.roomLayout = "grid";
  }
  if (context.floor !== undefined) state.roomFloor = String(context.floor);
  syncRoute();
  return loadView(view, { syncHistory: false });
}

function renderBreadcrumbs(parts) {
  const current = parts.at(-1) || { label: titles[state.view] || titles.dashboard };
  const ancestors = parts.slice(0, -1);
  if (ancestors.length) {
    breadcrumbList.innerHTML = ancestors.map((part, index) => `${index ? `<span class="crumb-separator" aria-hidden="true">/</span>` : ""}${part.view ? `<button type="button" data-route-view="${esc(part.view)}"${part.buildingId ? ` data-building-id="${part.buildingId}"` : ""}>${esc(part.label)}</button>` : `<span>${esc(part.label)}</span>`}`).join("");
    breadcrumbSeparator.hidden = false;
  } else {
    breadcrumbList.textContent = "Yurt Yönetimi";
    breadcrumbSeparator.hidden = true;
  }
  currentPageTitle.textContent = current.label;
  document.title = `${current.label} · ${t("brand.title")}`;
}

let authSlideTimer = null;
function setAuthSlide(index) {
  const slides = [...document.querySelectorAll(".auth-slide")];
  if (!slides.length) return;
  const next = (index + slides.length) % slides.length;
  slides.forEach((slide, slideIndex) => {
    const active = slideIndex === next;
    slide.classList.toggle("is-active", active);
    slide.setAttribute("aria-hidden", String(!active));
  });
  document.querySelectorAll("[data-slide-select]").forEach(button => button.setAttribute("aria-pressed", String(Number(button.dataset.slideSelect) === next)));
  state.authSlide = next;
}

function startAuthSlideshow() {
  setAuthSlide(state.authSlide || 0);
  if (authSlideTimer) clearInterval(authSlideTimer);
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) authSlideTimer = setInterval(() => setAuthSlide((state.authSlide || 0) + 1), 6500);
}

function stopAuthSlideshow() {
  if (authSlideTimer) clearInterval(authSlideTimer);
  authSlideTimer = null;
}

function handleAuthClick(event) {
  const passwordButton = event.target.closest("[data-toggle-password]");
  if (passwordButton) {
    const input = document.getElementById(passwordButton.dataset.togglePassword);
    const visible = input?.type === "password";
    if (input) input.type = visible ? "text" : "password";
    passwordButton.setAttribute("aria-pressed", String(visible));
    passwordButton.setAttribute("aria-label", visible ? "Parolayı gizle" : "Parolayı göster");
    return;
  }
  const selected = event.target.closest("[data-slide-select]");
  if (selected) return setAuthSlide(Number(selected.dataset.slideSelect));
  const step = event.target.closest("[data-slide-step]");
  if (step) setAuthSlide((state.authSlide || 0) + Number(step.dataset.slideStep));
}

function showAuth(extraMessage = "") {
  activeViewController?.abort();
  activeViewController = null;
  activeViewRequestId++;
  startAuthSlideshow();
  document.querySelector("#loading").hidden = true;
  document.querySelector("#app-shell").hidden = true;
  document.querySelector("#auth-screen").hidden = false;
  const warning = document.querySelector("#connection-message");
  if (!state.status?.databaseConfigured) {
    warning.textContent = "Veritabanı bağlantısı ayarlanmamış. Uygulamayı başlatmadan önce ConnectionStrings__DormitoryDb ortam değişkenini tanımlayın.";
    warning.hidden = false;
  } else if (!state.status?.databaseConnected) {
    warning.textContent = "YurtYonetimDB veritabanına ulaşılamıyor. SQL Server hizmetini ve bağlantı ayarlarını kontrol edin.";
    warning.hidden = false;
  } else if (state.status?.setupRequired && !state.status?.bootstrapAvailable) {
    warning.textContent = "İlk yönetici hesabı için Bootstrap__Secret ortam değişkenini belirleyin ve sunucuyu yeniden başlatın.";
    warning.hidden = false;
  } else if (extraMessage) {
    warning.textContent = extraMessage;
    warning.hidden = false;
  } else {
    warning.hidden = true;
  }

  const needsSetup = state.status?.setupRequired && state.status?.bootstrapAvailable;
  document.querySelector("#login-form").hidden = Boolean(needsSetup);
  document.querySelector("#bootstrap-wrap").hidden = !needsSetup;
  document.querySelector("#auth-title").textContent = needsSetup ? "Yönetici hesabınızı oluşturun" : "Tekrar hoş geldiniz";
  document.querySelector("#auth-subtitle").textContent = needsSetup
    ? "İlk yönetici hesabı bu yurt veritabanında oluşturulacak."
    : "Devam etmek için hesabınıza giriş yapın.";
}

function showApp() {
  stopAuthSlideshow();
  document.querySelector("#loading").hidden = true;
  document.querySelector("#auth-screen").hidden = true;
  document.querySelector("#app-shell").hidden = false;
  const name = state.user?.userName || "Kullanıcı";
  const role = (state.user?.roles || []).map(value => roleNames[value] || value).join(" · ") || "Personel";
  document.querySelector("#profile-name").textContent = name;
  document.querySelector("#profile-role").textContent = role;
  document.querySelector("#profile-avatar").textContent = initials(name);
  document.querySelector("#top-avatar").textContent = initials(name);
  document.querySelector("#top-user-name").textContent = name;
  document.querySelectorAll(".manager-only").forEach(node => node.hidden = !isManager());
  document.querySelectorAll(".finance-only").forEach(node => node.hidden = !isFinance());
  document.querySelectorAll(".finance-group").forEach(node => node.hidden = !isFinance());
  document.querySelectorAll(".admin-only").forEach(node => node.hidden = !isAdmin());
  loadView(state.view, { syncHistory: false });
}

async function logout() {
  try { await api("/api/auth/logout", { method: "POST" }); } catch { /* The cookie may already have expired. */ }
  state.user = null;
  state.view = "dashboard";
  page.replaceChildren();
  showAuth();
}

async function loadView(view, options = {}) {
  const requestedView = view;
  if (!allowedViews.has(view)) view = "dashboard";
  if (view === "finance" && !isFinance()) view = "dashboard";
  if (["assignments", "departures", "operations", "staff"].includes(view) && !isManager()) view = "dashboard";
  if (["users", "audit"].includes(view) && !isAdmin()) view = "dashboard";
  if (view === "building-detail" && !state.buildingId) view = "buildings";
  if (view === "room-detail" && !state.roomId) view = state.buildingId ? "building-detail" : "buildings";
  if (view === "student-detail" && !state.studentId) view = "students";
  state.view = view;
  if (options.syncHistory !== false) syncRoute();
  else if (requestedView !== view) syncRoute({ replace: true });
  const mainView = view === "building-detail" ? "buildings" : view === "room-detail" ? (state.bedId ? "beds" : "rooms") : view === "student-detail" ? "students" : view;
  document.querySelectorAll("#main-nav .nav-item[data-view]").forEach(node => node.classList.toggle("active", node.dataset.view === mainView));
  renderBreadcrumbs([{ label: "Yurt Yönetimi" }, { label: titles[view] || titles.dashboard }]);
  document.querySelector("#sidebar").classList.remove("open");
  activeViewController?.abort();
  const requestId = ++activeViewRequestId;
  activeViewController = new AbortController();
  page.innerHTML = `<section class="page-skeleton" role="status" aria-label="Bilgiler yükleniyor"><span class="skeleton-line"></span><span class="skeleton-block"></span><span class="skeleton-block"></span></section>`;
  try {
    switch (view) {
      case "profile": await renderProfile(); break;
      case "students": await renderStudents(); break;
      case "student-detail": await renderStudentDetails(state.studentId); break;
      case "buildings": await renderBuildings(); break;
      case "rooms": await renderRoomsDirectory(); break;
      case "beds": await renderBedsDirectory(); break;
      case "building-detail": await renderBuildingDetails(state.buildingId); break;
      case "room-detail": await renderRoomDetails(state.buildingId, state.roomId); break;
      case "assignments": await renderAssignments(); break;
      case "departures": await renderDepartures(); break;
      case "finance": await renderFinance(); break;
      case "operations": await renderOperations(); break;
      case "reports": await renderReports(); break;
      case "staff": await renderStaff(); break;
      case "users": await renderUsers(); break;
      case "audit": await renderAudit(); break;
      default: await renderDashboard(); break;
    }
  } catch (error) {
    if (requestId !== activeViewRequestId || error.name === "AbortError" || document.querySelector("#app-shell").hidden) return;
    page.innerHTML = `<section class="panel empty-state"><span class="empty-icon">!</span><strong>Bu bölüm yüklenemedi</strong><p>${esc(error.message)}</p><button class="button button-secondary" data-reload>Yeniden dene</button></section>`;
  }
}

const heading = (title, subtitle, action = "") => `<header class="page-heading"><div><p class="section-eyebrow">YURT YÖNETİMİ</p><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div><div class="heading-actions">${action}</div></header>`;
const openButton = (type, label) => `<button class="button button-primary" data-open="${esc(type)}">${icon("plus", 18)}<span>${esc(label)}</span></button>`;
const empty = (label, detail) => `<div class="empty-state">${icon("search", 24)}<strong>${esc(label)}</strong><p>${esc(detail)}</p></div>`;
const table = (headers, rows, emptyText = "Gösterilecek kayıt yok.") => rows.length
  ? `<div class="table-wrap"><table><thead><tr>${headers.map(x => `<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`
  : empty("Henüz kayıt bulunmuyor", emptyText);
const statusPill = status => {
  const className = ({ Active: "", Inactive: "neutral", Suspended: "warning", Departed: "danger", Open: "warning", Cancelled: "neutral", Recorded: "", Voided: "danger", Pending: "warning", Approved: "", Rejected: "danger", Entry: "", Exit: "warning" })[status] ?? "neutral";
  const label = status ? displayValue("statuses", status) : "—";
  return `<span class="status-pill ${className}">${esc(label)}</span>`;
};
const personName = value => `${value?.firstName || ""} ${value?.lastName || ""}`.trim() || "—";

async function renderDashboard() {
  const [summary, buildings, rooms] = await Promise.all([api("/api/summary"), api("/api/buildings/"), api("/api/rooms/")]);
  const buildingRows = buildings.filter(building => building.isActive).map(building => ({ building, stats: buildingOccupancy(building, rooms) }));
  const recentStudents = summary.recentRegistrations || [];
  const studentRows = recentStudents.map(student => `<tr>
    <td><div class="table-name"><span class="mini-avatar">${esc(initials(personName(student)))}</span><span><button class="table-name-link" type="button" data-view-student="${student.studentID}">${esc(personName(student))}</button><br><small>${esc(student.studentNumber)}</small></span></div></td>
    <td>${date(student.createdAt)}</td><td>${statusPill(student.studentStatus || "Active")}</td>
  </tr>`);
  const movementRows = (summary.recentMovements || []).map(item => `<tr>
    <td><div class="table-name"><span class="mini-avatar">${esc(initials(item.studentName))}</span><span><strong>${esc(item.studentName)}</strong><br><small>${esc(item.studentNumber)}</small></span></div></td>
    <td>${statusPill(item.eventType)}</td><td>${dateTime(item.eventDateTime)}</td>
  </tr>`);
  const operationRows = (summary.recentOperations || []).map(item => {
    const tableName = displayValue("auditTables", item.tableName);
    const operation = displayValue("auditOperations", item.operationType);
    return `<tr><td>${esc(tableName)}</td><td>${esc(operation)}</td><td>${esc(item.recordID)}</td><td>${dateTime(item.changedAt)}</td></tr>`;
  });
  const metrics = [
    metric("Toplam öğrenci", summary.totalStudents, "students", "blue", "Kayıtlı öğrenci sayısı", "students"),
    metric("Aktif öğrenci", summary.activeStudents, "students", "teal", "Etkin durumdaki öğrenciler", "students"),
    metric("Bina", summary.totalBuildings, "building", "blue", "Kayıtlı yurt binası", "buildings"),
    metric("Oda", summary.totalRooms, "building", "teal", "Kayıtlı yurt odası", "rooms"),
    metric("Toplam yatak", summary.totalBeds, "bed", "orange", `${number(summary.activeBeds)} kullanılabilir yatak`, "beds"),
    metric("Dolu yatak", summary.occupiedBeds, "bed", "blue", "Etkin ataması bulunan yataklar", "beds"),
    metric("Boş yatak", summary.availableBeds, "bed", "teal", "Atamaya açık kullanılabilir yataklar", "beds"),
    metric("Genel doluluk", `%${number(summary.occupancyPercent)}`, "chart", "blue", `${number(summary.occupiedBeds)} / ${number(summary.activeBeds)} kullanılabilir yatak`, "beds")
  ];
  const financialMetrics = summary.financeAvailable ? `
    ${metric("Tahsil edilen", money(summary.totalPayments), "wallet", "teal", `${number(summary.paymentCount)} kayıtlı ödeme`, "finance")}
    ${metric("Açık bakiye", money(summary.outstandingBalance), "clock", "red", `${money(summary.overdueBalance)} gecikmiş bakiye`, "finance")}` : "";
  const occupancyRows = buildingRows.slice(0, 6).map(({ building, stats }) => `<button class="occupancy-building-row" type="button" data-open-building="${building.buildingID}"><span class="occupancy-building-name">${esc(building.buildingName)}<small>${number(stats.rooms.length)} oda · ${number(stats.usableBeds)} yatak</small></span><span class="occupancy-building-track" aria-label="Yüzde ${number(stats.occupancyPercent)} dolu"><span style="width:${stats.occupancyPercent}%"></span></span><strong>%${number(stats.occupancyPercent)}</strong>${icon("chevronRight", 17)}</button>`);
  const quickActions = [
    ...(isManager() ? [{ type: "student", label: "Öğrenci kaydı" }, { type: "building", label: "Bina ekle" }, { type: "room", label: "Oda ekle" }, { type: "bed", label: "Yatak ekle" }, { type: "assignment", label: "Yatak ata" }, { type: "movement", label: "Giriş / çıkış kaydet" }] : []),
    ...(isFinance() ? [{ type: "payment", label: "Ödeme kaydet" }] : [])
  ].map(action => openButton(action.type, action.label)).join("");
  const managementCards = [
    moduleCard("Binalar", "Yurt binaları ve adresleri", `${number(summary.totalBuildings)} bina`, "building", "buildings"),
    moduleCard("Odalar", "Kat ve oda envanteri", `${number(summary.totalRooms)} oda`, "building", "rooms"),
    moduleCard("Yataklar", "Doluluk ve kullanılabilir kapasite", `${number(summary.occupiedBeds)} dolu · ${number(summary.availableBeds)} boş`, "bed", "beds"),
    moduleCard("Öğrenciler", "Kayıtlar ve öğrenci profilleri", `${number(summary.activeStudents)} aktif öğrenci`, "students", "students"),
    ...(isManager() ? [moduleCard("Yatak atamaları", "Güncel ve geçmiş yerleşimler", "Atama kayıtlarını yönet", "arrow", "assignments")] : []),
    ...(isFinance() ? [moduleCard("Ödemeler", "Tahsilatlar ve açık bakiyeler", summary.financeAvailable ? `${number(summary.paymentCount)} ödeme kaydı` : "Finans kayıtlarını görüntüle", "wallet", "finance")] : []),
    ...(isManager() ? [moduleCard("Giriş / çıkış", "Öğrenci hareket kayıtları", "Hareketleri görüntüle", "clock", "operations"), moduleCard("İzinler", "İzin talepleri ve kararlar", "İzin işlemlerini yönet", "clock", "operations"), moduleCard("Personel", "Görevli kullanıcılar", "Personel kayıtlarını görüntüle", "students", "staff")] : []),
    moduleCard("Raporlar", "Doluluk ve dönemsel özetler", "Rapor merkezini aç", "chart", "reports")
  ].join("");
  const emptyState = !summary.hasOperationalData ? `<section class="setup-callout"><span class="setup-icon">${icon("building", 26)}</span><div><p class="section-eyebrow">BAŞLANGIÇ</p><h2>Yurt yönetimine hazır</h2><p>İlk bina, oda ve öğrenci kayıtlarını eklediğinizde operasyon özeti burada görünür.</p></div>${isManager() ? openButton("building", "İlk binayı ekle") : ""}</section>` : "";
  page.innerHTML = `${heading("Yurt genel görünümü", "Bugünkü yurt kapasitesi ve operasyon kayıtları.", isManager() ? openButton("student", "Öğrenci ekle") : "")}
    ${emptyState}<section class="metric-grid dashboard-metrics">${metrics.join("")}${financialMetrics}</section>
    <section class="management-center"><header class="section-toolbar"><div><h2>Yönetim merkezi</h2><p>Rolünüze açık modüllere ve sık kullanılan işlemlere buradan ulaşın.</p></div></header><div class="management-card-grid">${managementCards}</div>${quickActions ? `<div class="quick-action-panel"><div><h3>Hızlı işlemler</h3><p>Yetkiniz olan kayıt ve operasyonları başlatın.</p></div><div class="quick-action-row">${quickActions}</div></div>` : ""}</section>
    <section class="dashboard-grid dashboard-panels">
      <article class="panel dashboard-panel"><header class="panel-header"><div><h2 class="panel-title">Bina dolulukları</h2><p class="panel-subtitle">Kullanılabilir yataklar üzerindeki güncel atamalar</p></div><button class="text-link" data-view="buildings">Tüm binalar ${icon("arrow", 16)}</button></header><div class="panel-body">${occupancyRows.length ? `<div class="occupancy-building-list">${occupancyRows.join("")}</div>` : empty("Bina verisi bulunmuyor", isManager() ? "İlk bina kaydını oluşturabilirsiniz." : "Bir yönetici bina eklediğinde burada görünecek.")}</div></article>
      <article class="panel dashboard-panel"><header class="panel-header"><div><h2 class="panel-title">Son öğrenci kayıtları</h2><p class="panel-subtitle">Yeni oluşturulan kayıtlar</p></div><button class="text-link" data-view="students">Öğrenci listesi ${icon("arrow", 16)}</button></header>${recentStudents.length ? table(["ÖĞRENCİ", "KAYIT TARİHİ", "DURUM"], studentRows) : `<div class="panel-body">${empty("Henüz öğrenci kaydı yok", isManager() ? "Öğrenci ekle eylemiyle başlayabilirsiniz." : "Kayıt oluştuğunda burada görünür.")}</div>`}</article>
      ${isManager() ? `<article class="panel dashboard-panel"><header class="panel-header"><div><h2 class="panel-title">Son hareketler</h2><p class="panel-subtitle">Giriş ve çıkış kayıtları</p></div><button class="text-link" data-view="operations">Tüm hareketler ${icon("arrow", 16)}</button></header>${movementRows.length ? table(["ÖĞRENCİ", "HAREKET", "ZAMAN"], movementRows) : `<div class="panel-body">${empty("Hareket kaydı yok", "Yeni giriş ve çıkışlar burada listelenir.")}</div>`}</article>` : ""}
      ${isAdmin() ? `<article class="panel dashboard-panel"><header class="panel-header"><div><h2 class="panel-title">Son sistem işlemleri</h2><p class="panel-subtitle">Denetim kayıtlarından</p></div><button class="text-link" data-view="audit">Denetim geçmişi ${icon("arrow", 16)}</button></header>${operationRows.length ? table(["KAYIT TÜRÜ", "İŞLEM", "KAYIT NO", "ZAMAN"], operationRows) : `<div class="panel-body">${empty("Denetim kaydı yok", "İşlemler oluştukça burada listelenir.")}</div>`}</article>` : ""}
    </section>`;
}

function moduleCard(title, description, summary, iconName, view) {
  return `<button class="management-card" type="button" data-view="${esc(view)}"><span class="management-card-icon">${icon(iconName, 20)}</span><span class="management-card-copy"><strong>${esc(title)}</strong><small>${esc(description)}</small><b>${esc(summary)}</b></span>${icon("arrow", 17)}</button>`;
}

function metric(label, value, iconName, color, foot, view = "") {
  const display = typeof value === "number" ? number(value) : value;
  const tag = view ? "button" : "article";
  return `<${tag} ${view ? `type="button" data-view="${view}" aria-label="${esc(label)}: ${esc(display)}"` : ""} class="metric-card${view ? " is-clickable" : ""}"><span class="metric-head"><span>${esc(label)}</span><span class="metric-icon ${color}">${icon(iconName, 21)}</span></span><span class="metric-value data-value">${esc(display)}</span><span class="metric-foot">${esc(foot)}</span></${tag}>`;
}

async function renderStudents() {
  const query = new URLSearchParams({
    page: String(state.studentPage), pageSize: String(state.studentPageSize),
    sortBy: state.studentSort === "name" ? "name" : state.studentSort,
    sortDirection: state.studentSort === "name" ? state.studentDirection : "desc"
  });
  if (state.search) query.set("search", state.search);
  if (state.studentStatus) query.set("status", state.studentStatus);
  const response = await api(`/api/students/?${query}`);
  const rows = response.items.map(student => `<tr>
    <td><div class="table-name"><span class="mini-avatar">${esc(initials(personName(student)))}</span><span><button class="table-name-link" type="button" data-view-student="${student.studentID}">${esc(personName(student))}</button><br><small>${esc(student.studentNumber)}</small></span></div></td>
    <td>${esc(student.room || "Atanmamış")}</td><td>${esc(student.email || "—")}</td><td>${date(student.admissionDate)}</td>
    <td>${statusPill(student.studentStatus)}</td><td><div class="table-actions"><button class="button button-quiet button-small" data-view-student="${student.studentID}">${t("students.details")}</button>${isManager() && student.studentStatus !== "Departed" ? `<button class="button button-secondary button-small" data-edit-student="${student.studentID}">Düzenle</button>` : ""}</div></td>
  </tr>`);
  const actions = isManager() ? openButton("student", "Öğrenci ekle") : "";
  const pageCount = Math.max(1, Math.ceil(response.total / response.pageSize));
  const start = response.total === 0 ? 0 : ((response.page - 1) * response.pageSize) + 1;
  const end = Math.min(response.page * response.pageSize, response.total);
  const noResults = state.search || state.studentStatus
    ? empty(t("students.noMatches"), "Arama ve durum filtresini değiştirebilirsiniz.")
    : `<div class="empty-state"><span class="empty-icon">♙</span><strong>${t("common.noRecords")}</strong><p>${t("students.addFirst")}</p>${isManager() ? openButton("student", "Öğrenci ekle") : ""}</div>`;
  page.innerHTML = `${heading("Öğrenciler", "Öğrenci kayıtlarını, durumları ve mevcut oda bilgilerini yönetin.", actions)}
    <div class="toolbar"><div class="toolbar-left"><input id="student-search" class="search-input" value="${esc(state.search)}" placeholder="Ad, numara veya e-posta ara" aria-label="Öğrenci ara"><select id="student-status" class="filter-select" aria-label="Öğrenci durumuna göre filtrele"><option value="">Tüm durumlar</option><option value="Active" ${state.studentStatus === "Active" ? "selected" : ""}>Aktif</option><option value="Inactive" ${state.studentStatus === "Inactive" ? "selected" : ""}>Pasif</option><option value="Suspended" ${state.studentStatus === "Suspended" ? "selected" : ""}>Askıda</option><option value="Departed" ${state.studentStatus === "Departed" ? "selected" : ""}>Ayrıldı</option></select>
      <select id="student-sort" class="filter-select" aria-label="Sıralama"><option value="name-asc" ${state.studentSort === "name" && state.studentDirection === "asc" ? "selected" : ""}>${t("students.sortNameAsc")}</option><option value="name-desc" ${state.studentSort === "name" && state.studentDirection === "desc" ? "selected" : ""}>${t("students.sortNameDesc")}</option><option value="number-desc" ${state.studentSort === "number" ? "selected" : ""}>${t("students.sortNumber")}</option><option value="admission-desc" ${state.studentSort === "admission" ? "selected" : ""}>${t("students.sortAdmission")}</option></select></div><div class="toolbar-right"><span class="muted small">${number(response.total)} öğrenci</span></div></div>
    <section class="panel">${rows.length ? `<div class="table-wrap"><table><thead><tr>${["ÖĞRENCİ", "ODA / YATAK", "E-POSTA", "KAYIT TARİHİ", "DURUM", ""].map(x => `<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>` : noResults}
      ${response.total > 0 ? `<div class="pagination"><span>${number(start)}–${number(end)} / ${number(response.total)}</span><div class="pagination-controls"><button class="button button-secondary button-small" data-student-page="${response.page - 1}" ${response.page <= 1 ? "disabled" : ""}>${t("students.previous")}</button><span>${t("students.page")} ${number(response.page)} ${t("students.of")} ${number(pageCount)}</span><button class="button button-secondary button-small" data-student-page="${response.page + 1}" ${response.page >= pageCount ? "disabled" : ""}>${t("students.next")}</button></div></div>` : ""}
    </section>`;
  document.querySelector("#student-search").addEventListener("input", debounce(event => { state.search = event.target.value; state.studentPage = 1; loadView("students", { syncHistory: false }); }, 250));
  document.querySelector("#student-status").addEventListener("change", event => { state.studentStatus = event.target.value; state.studentPage = 1; loadView("students", { syncHistory: false }); });
  document.querySelector("#student-sort").addEventListener("change", event => {
    const [sort, direction] = event.target.value.split("-");
    state.studentSort = sort;
    state.studentDirection = direction;
    state.studentPage = 1;
    loadView("students", { syncHistory: false });
  });
}

async function loadDormitoryMap() {
  if (state.dormitoryCache) return state.dormitoryCache;
  const [buildings, rooms] = await Promise.all([api("/api/buildings/"), api("/api/rooms/")]);
  state.dormitoryCache = { buildings, rooms };
  return state.dormitoryCache;
}

function roomOccupancy(building, room) {
  const usable = building?.isActive && room.isActive ? room.beds.filter(bed => bed.isActive) : [];
  const occupied = usable.filter(bed => bed.student).length;
  const status = !building?.isActive || !room.isActive || usable.length === 0
    ? "unavailable" : occupied === 0 ? "empty" : occupied >= usable.length ? "full" : "partial";
  return { beds: room.beds.length, usableBeds: usable.length, occupiedBeds: occupied,
    availableBeds: Math.max(0, usable.length - occupied), unavailableBeds: room.beds.length - usable.length, status };
}

function buildingOccupancy(building, rooms) {
  const buildingRooms = rooms.filter(room => room.buildingID === building.buildingID);
  const roomCounts = { full: 0, partial: 0, empty: 0, unavailable: 0 };
  let totalBeds = 0, usableBeds = 0, occupiedBeds = 0;
  for (const room of buildingRooms) {
    const stats = roomOccupancy(building, room);
    roomCounts[stats.status]++;
    totalBeds += stats.beds;
    usableBeds += stats.usableBeds;
    occupiedBeds += stats.occupiedBeds;
  }
  return { rooms: buildingRooms, roomCounts, totalBeds, usableBeds, occupiedBeds,
    availableBeds: usableBeds - occupiedBeds, unavailableBeds: totalBeds - usableBeds,
    occupancyPercent: usableBeds ? Math.round(occupiedBeds * 1000 / usableBeds) / 10 : 0 };
}

const roomStatusLabels = { full: "Dolu", partial: "Kısmen dolu", empty: "Boş", unavailable: "Kullanım dışı" };
const roomStatusClass = { full: "full", partial: "partial", empty: "empty", unavailable: "unavailable" };

function buildingCard(building, rooms) {
  const stats = buildingOccupancy(building, rooms);
  const buildingCode = `Bina ${number(building.buildingID)}`;
  return `<button class="building-card" type="button" data-open-building="${building.buildingID}" aria-label="${esc(building.buildingName)} bina ayrıntılarını aç">
    <span class="building-card-illustration" role="img" aria-label="Fotoğraf yerine kullanılan bina görsel yer tutucusu"><span class="building-card-mark">${icon("building", 33)}</span><span class="building-code">${esc(buildingCode)}<small>Görsel yer tutucusu</small></span></span>
    <span class="building-card-content"><span class="building-card-heading"><strong>${esc(building.buildingName)}</strong>${statusPill(building.isActive ? "Active" : "Inactive")}</span>
      <span class="building-address">${esc(building.addressLine || "Adres bilgisi eklenmemiş")}</span>
      <span class="building-room-stats"><span><strong>${number(stats.rooms.length)}</strong> oda</span><span><strong>${number(stats.totalBeds)}</strong> yatak</span><span><strong>${number(stats.occupiedBeds)}</strong> dolu yatak</span><span><strong>${number(stats.availableBeds)}</strong> boş yatak</span><span><strong>${number(stats.unavailableBeds)}</strong> kullanım dışı</span></span>
      <span class="building-progress"><span><span style="width:${stats.occupancyPercent}%"></span></span><b>%${number(stats.occupancyPercent)}</b></span>
      <span class="building-card-foot">${number(stats.roomCounts.full)} dolu · ${number(stats.roomCounts.partial)} kısmen dolu · ${number(stats.roomCounts.empty)} boş oda · ${number(stats.roomCounts.unavailable)} kullanım dışı</span>
    </span><span class="building-card-arrow">${icon("arrow", 19)}</span>
  </button>`;
}

function roomCard(room, building) {
  const stats = roomOccupancy(building, room);
  const floor = room.floorNumber === null ? "Kat bilgisi yok" : `${number(room.floorNumber)}. kat`;
  const bedIcons = room.beds.length
    ? room.beds.map(bed => `<span class="bed-marker ${!bed.isActive || !building.isActive || !room.isActive ? "is-unavailable" : bed.student ? "is-occupied" : "is-free"}" title="${esc(bed.bedNumber)} · ${!bed.isActive || !building.isActive || !room.isActive ? "Kullanım dışı" : bed.student ? "Dolu" : "Boş"}">${icon("bed", 17)}</span>`).join("")
    : `<span class="small muted">Tanımlı yatak yok</span>`;
  return `<article class="room-card room-card-${roomStatusClass[stats.status]}">
    <button class="room-card-open" type="button" data-open-room="${room.roomID}" data-building-id="${room.buildingID}" aria-label="${esc(room.roomNumber)} numaralı odayı aç">
      <span class="room-card-title"><span><strong>Oda ${esc(room.roomNumber)}</strong><small>${esc(floor)} · ${esc(room.roomType || "Oda")}</small></span>${icon("arrow", 17)}</span>
      <span class="room-card-capacity"><strong>${number(stats.occupiedBeds)} / ${number(stats.usableBeds)}</strong><span>${esc(roomStatusLabels[stats.status])}</span></span>
      <span class="room-card-progress"><span style="width:${stats.usableBeds ? Math.round(stats.occupiedBeds * 100 / stats.usableBeds) : 0}%"></span></span>
    </button><span class="bed-markers" aria-label="Yatak doluluk durumu">${bedIcons}</span>
    <span class="room-card-foot">${number(stats.availableBeds)} boş yatak${stats.unavailableBeds ? ` · ${number(stats.unavailableBeds)} kullanım dışı` : ""}</span>
  </article>`;
}

async function renderBuildings() {
  const { buildings, rooms } = await loadDormitoryMap();
  renderBreadcrumbs([{ label: "Genel Bakış", view: "dashboard" }, { label: "Binalar" }]);
  const filteredBuildings = () => buildings.filter(building => `${building.buildingName} ${building.addressLine || ""} ${building.buildingID}`.toLocaleLowerCase("tr-TR").includes((state.buildingSearch || "").toLocaleLowerCase("tr-TR")));
  const activeBedCount = buildings.reduce((sum, building) => sum + buildingOccupancy(building, rooms).usableBeds, 0);
  const availableBedCount = buildings.reduce((sum, building) => sum + buildingOccupancy(building, rooms).availableBeds, 0);
  page.innerHTML = `${heading("Binalar", "Yurt binalarını, adresleri ve toplam kapasiteleri görüntüleyin.", isManager() ? openButton("building", "Bina ekle") : "")}
    <section class="building-overview-strip" aria-label="Yurt kapasite özeti"><div><span>Toplam bina</span><strong>${number(buildings.length)}</strong></div><div><span>Toplam oda</span><strong>${number(rooms.length)}</strong></div><div><span>Kullanılabilir yatak</span><strong>${number(activeBedCount)}</strong></div><div><span>Boş yatak</span><strong>${number(availableBedCount)}</strong></div></section>
    <div class="section-toolbar"><div><h2>Yurt binaları</h2><p id="building-count"></p></div><label class="search-control">${icon("search", 18)}<input id="building-search" class="search-input" value="${esc(state.buildingSearch)}" placeholder="Bina veya adres ara" aria-label="Bina ara"></label></div>
    <section class="building-grid" id="building-grid"></section>`;
  const paintBuildings = () => {
    const cards = filteredBuildings();
    document.querySelector("#building-count").textContent = `${number(cards.length)} bina listeleniyor`;
    document.querySelector("#building-grid").innerHTML = cards.map(building => buildingCard(building, rooms)).join("") || empty(buildings.length ? "Aramanızla eşleşen bina yok" : "Henüz bina eklenmemiş", buildings.length ? "Arama ifadenizi değiştirebilirsiniz." : "Yönetici rolüyle ilk binayı ekleyebilirsiniz.");
  };
  document.querySelector("#building-search")?.addEventListener("input", event => { state.buildingSearch = event.target.value; paintBuildings(); });
  paintBuildings();
}

async function renderRoomsDirectory() {
  const { buildings, rooms } = await loadDormitoryMap();
  renderBreadcrumbs([{ label: "Genel Bakış", view: "dashboard" }, { label: "Odalar" }]);
  const floors = [...new Set(rooms.map(room => room.floorNumber).filter(value => value !== null))].sort((a, b) => a - b);
  const floorOptions = floors.map(floor => `<option value="${floor}" ${state.roomDirectoryFloor === String(floor) ? "selected" : ""}>${number(floor)}. kat</option>`).join("");
  const buildingOptions = buildings.map(building => `<option value="${building.buildingID}" ${state.roomBuildingId === String(building.buildingID) ? "selected" : ""}>${esc(building.buildingName)}</option>`).join("");
  const filteredRooms = () => rooms.filter(room => {
    const building = buildings.find(item => item.buildingID === room.buildingID);
    if (!building) return false;
    const stats = roomOccupancy(building, room);
    return (state.roomBuildingId === "all" || state.roomBuildingId === String(room.buildingID))
      && (state.roomDirectoryFloor === "all" || String(room.floorNumber ?? "bilinmiyor") === state.roomDirectoryFloor)
      && (state.roomDirectoryStatus === "all" || stats.status === state.roomDirectoryStatus)
      && `${room.roomNumber} ${room.roomType || ""} ${building.buildingName}`.toLocaleLowerCase("tr-TR").includes((state.roomDirectorySearch || "").toLocaleLowerCase("tr-TR"));
  });
  const availableBeds = rooms.reduce((total, room) => {
    const building = buildings.find(item => item.buildingID === room.buildingID);
    return total + (building ? roomOccupancy(building, room).availableBeds : 0);
  }, 0);
  page.innerHTML = `${heading("Odalar", "Bina, kat, doluluk ve yatak durumuna göre odaları inceleyin.", isManager() ? openButton("room", "Oda ekle") : "")}
    <section class="building-overview-strip" aria-label="Oda kapasite özeti"><div><span>Toplam oda</span><strong>${number(rooms.length)}</strong></div><div><span>Bina</span><strong>${number(buildings.length)}</strong></div><div><span>Boş yatak</span><strong>${number(availableBeds)}</strong></div><div><span>Etkin oda</span><strong>${number(rooms.filter(room => room.isActive).length)}</strong></div></section>
    <div class="section-toolbar room-directory-toolbar"><div><h2>Oda envanteri</h2><p id="room-directory-count"></p></div><div class="room-controls"><label class="search-control">${icon("search", 18)}<input id="room-directory-search" class="search-input" value="${esc(state.roomDirectorySearch)}" placeholder="Oda veya bina ara" aria-label="Oda veya bina ara"></label><label class="sr-only" for="room-directory-building">Bina filtresi</label><select id="room-directory-building" class="filter-select"><option value="all">Tüm binalar</option>${buildingOptions}</select><label class="sr-only" for="room-directory-floor">Kat filtresi</label><select id="room-directory-floor" class="filter-select"><option value="all">Tüm katlar</option>${floorOptions}<option value="bilinmiyor" ${state.roomDirectoryFloor === "bilinmiyor" ? "selected" : ""}>Kat bilgisi yok</option></select><label class="sr-only" for="room-directory-status">Oda durumu</label><select id="room-directory-status" class="filter-select"><option value="all">Tüm durumlar</option><option value="empty" ${state.roomDirectoryStatus === "empty" ? "selected" : ""}>Boş</option><option value="partial" ${state.roomDirectoryStatus === "partial" ? "selected" : ""}>Kısmen dolu</option><option value="full" ${state.roomDirectoryStatus === "full" ? "selected" : ""}>Dolu</option><option value="unavailable" ${state.roomDirectoryStatus === "unavailable" ? "selected" : ""}>Kullanım dışı</option></select></div></div>
    <section class="room-card-grid" id="room-directory-grid"></section>`;
  const paintRooms = () => {
    const filtered = filteredRooms();
    document.querySelector("#room-directory-count").textContent = `${number(filtered.length)} / ${number(rooms.length)} oda listeleniyor`;
    document.querySelector("#room-directory-grid").innerHTML = filtered.map(room => roomCard(room, buildings.find(item => item.buildingID === room.buildingID))).join("") || empty("Bu filtrede oda bulunmuyor", "Bina, kat, durum veya arama ölçütlerini değiştirebilirsiniz.");
  };
  document.querySelector("#room-directory-search")?.addEventListener("input", event => {
    state.roomDirectorySearch = event.target.value;
    syncRoute({ replace: true });
    paintRooms();
  });
  document.querySelector("#room-directory-building")?.addEventListener("change", event => { state.roomBuildingId = event.target.value; syncRoute({ replace: true }); paintRooms(); });
  document.querySelector("#room-directory-floor")?.addEventListener("change", event => { state.roomDirectoryFloor = event.target.value; syncRoute({ replace: true }); paintRooms(); });
  document.querySelector("#room-directory-status")?.addEventListener("change", event => { state.roomDirectoryStatus = event.target.value; syncRoute({ replace: true }); paintRooms(); });
  paintRooms();
}

async function renderBedsDirectory() {
  const { buildings, rooms } = await loadDormitoryMap();
  renderBreadcrumbs([{ label: "Genel Bakış", view: "dashboard" }, { label: "Yataklar" }]);
  const buildingMap = new Map(buildings.map(building => [building.buildingID, building]));
  const beds = rooms.flatMap(room => room.beds.map(bed => ({ bed, room, building: buildingMap.get(room.buildingID) }))).filter(item => item.building);
  const statusOf = item => !item.building.isActive || !item.room.isActive || !item.bed.isActive ? "unavailable" : item.bed.student ? "occupied" : "free";
  const filteredBeds = () => beds.filter(item => {
    const status = statusOf(item);
    return (state.bedBuildingId === "all" || state.bedBuildingId === String(item.building.buildingID))
      && (state.bedStatus === "all" || state.bedStatus === status)
      && `${item.bed.bedNumber} ${item.room.roomNumber} ${item.building.buildingName} ${item.bed.student ? `${item.bed.student.firstName} ${item.bed.student.lastName}` : ""}`.toLocaleLowerCase("tr-TR").includes((state.bedSearch || "").toLocaleLowerCase("tr-TR"));
  });
  const counts = { free: 0, occupied: 0, unavailable: 0 };
  beds.forEach(item => counts[statusOf(item)]++);
  const buildingOptions = buildings.map(building => `<option value="${building.buildingID}" ${state.bedBuildingId === String(building.buildingID) ? "selected" : ""}>${esc(building.buildingName)}</option>`).join("");
  page.innerHTML = `${heading("Yataklar", "Yatakları bina ve oda hiyerarşisi içinde, güncel atama durumlarıyla izleyin.")}
    <section class="building-overview-strip bed-overview-strip" aria-label="Yatak durumu özeti"><div><span>Toplam yatak</span><strong>${number(beds.length)}</strong></div><div><span>Boş</span><strong>${number(counts.free)}</strong></div><div><span>Dolu</span><strong>${number(counts.occupied)}</strong></div><div><span>Kullanım dışı</span><strong>${number(counts.unavailable)}</strong></div></section>
    <div class="section-toolbar room-directory-toolbar"><div><h2>Yatak envanteri</h2><p id="bed-directory-count"></p></div><div class="room-controls"><label class="search-control">${icon("search", 18)}<input id="bed-directory-search" class="search-input" value="${esc(state.bedSearch)}" placeholder="Yatak, oda veya bina ara" aria-label="Yatak, oda veya bina ara"></label><label class="sr-only" for="bed-directory-building">Bina filtresi</label><select id="bed-directory-building" class="filter-select"><option value="all">Tüm binalar</option>${buildingOptions}</select><label class="sr-only" for="bed-directory-status">Yatak durumu</label><select id="bed-directory-status" class="filter-select"><option value="all">Tüm durumlar</option><option value="free" ${state.bedStatus === "free" ? "selected" : ""}>Boş</option><option value="occupied" ${state.bedStatus === "occupied" ? "selected" : ""}>Dolu</option><option value="unavailable" ${state.bedStatus === "unavailable" ? "selected" : ""}>Kullanım dışı</option></select></div></div>
    <section class="bed-directory-grid" id="bed-directory-grid"></section>`;
  const paintBeds = () => {
    const filtered = filteredBeds();
    document.querySelector("#bed-directory-count").textContent = `${number(filtered.length)} / ${number(beds.length)} yatak listeleniyor`;
    document.querySelector("#bed-directory-grid").innerHTML = filtered.map(item => {
      const status = statusOf(item);
      const label = status === "unavailable" ? "Kullanım dışı" : status === "occupied" ? "Dolu" : "Boş";
      const resident = item.bed.student;
      return `<button class="bed-directory-card is-${status}" type="button" data-open-bed-room="${item.bed.bedID}" data-building-id="${item.building.buildingID}" data-room-id="${item.room.roomID}" aria-label="${esc(item.building.buildingName)}, oda ${esc(item.room.roomNumber)}, yatak ${esc(item.bed.bedNumber)}: ${label}"><span class="bed-directory-icon">${icon("bed", 22)}</span><span class="bed-directory-copy"><strong>${esc(item.bed.bedNumber)}</strong><span>${esc(item.building.buildingName)} · Oda ${esc(item.room.roomNumber)}</span>${resident ? `<small>${isManager() ? esc(`${resident.firstName} ${resident.lastName}`) : "Atanmış öğrenci"}</small>` : `<small>Atanmış öğrenci yok</small>`}</span><span class="status-pill bed-status-${status}">${label}</span>${icon("chevronRight", 17)}</button>`;
    }).join("") || empty("Bu filtrede yatak bulunmuyor", "Bina veya yatak durumu filtresini değiştirebilirsiniz.");
  };
  document.querySelector("#bed-directory-search")?.addEventListener("input", event => { state.bedSearch = event.target.value; syncRoute({ replace: true }); paintBeds(); });
  document.querySelector("#bed-directory-building")?.addEventListener("change", event => { state.bedBuildingId = event.target.value; syncRoute({ replace: true }); paintBeds(); });
  document.querySelector("#bed-directory-status")?.addEventListener("change", event => { state.bedStatus = event.target.value; syncRoute({ replace: true }); paintBeds(); });
  paintBeds();
}

async function renderBuildingDetails(buildingId) {
  const { buildings, rooms } = await loadDormitoryMap();
  const building = buildings.find(item => item.buildingID === Number(buildingId));
  if (!building) throw new Error("Bina bulunamadı.");
  const stats = buildingOccupancy(building, rooms);
  const floors = [...new Set(stats.rooms.map(room => room.floorNumber).filter(value => value !== null))].sort((a, b) => a - b);
  const filteredRooms = () => stats.rooms.filter(room => {
    const roomStats = roomOccupancy(building, room);
    return (state.roomFloor === "all" || String(room.floorNumber ?? "bilinmiyor") === state.roomFloor)
      && `${room.roomNumber} ${room.roomType}`.toLocaleLowerCase("tr-TR").includes((state.roomSearch || "").toLocaleLowerCase("tr-TR"))
      && (state.roomStatus === "all" || roomStats.status === state.roomStatus);
  });
  const floorOptions = floors.map(floor => `<option value="${floor}" ${state.roomFloor === String(floor) ? "selected" : ""}>${number(floor)}. kat</option>`).join("");
  renderBreadcrumbs([{ label: "Genel Bakış", view: "dashboard" }, { label: "Binalar", view: "buildings" }, { label: building.buildingName }]);
  page.innerHTML = `<div class="detail-backline"><button class="button button-quiet" type="button" data-route-back="buildings">${icon("back", 17)} Bina listesine dön</button>${building.isActive ? statusPill("Active") : statusPill("Inactive")}</div>
    ${heading(building.buildingName, building.addressLine || "Adres bilgisi eklenmemiş", isManager() ? openButton("room", "Bu binaya oda ekle") : "")}
    <section class="building-stats-row"><article><span>Toplam oda</span><strong>${number(stats.rooms.length)}</strong></article><article class="status-full"><span>Dolu oda</span><strong>${number(stats.roomCounts.full)}</strong></article><article class="status-partial"><span>Kısmen dolu</span><strong>${number(stats.roomCounts.partial)}</strong></article><article class="status-empty"><span>Boş oda</span><strong>${number(stats.roomCounts.empty)}</strong></article><article class="status-unavailable"><span>Kullanım dışı oda</span><strong>${number(stats.roomCounts.unavailable)}</strong></article><article class="status-full"><span>Dolu yatak</span><strong>${number(stats.occupiedBeds)} <small>/ ${number(stats.usableBeds)}</small></strong></article><article class="status-empty"><span>Boş yatak</span><strong>${number(stats.availableBeds)}</strong></article><article class="status-unavailable"><span>Kullanım dışı yatak</span><strong>${number(stats.unavailableBeds)}</strong></article><article><span>Doluluk</span><strong>%${number(stats.occupancyPercent)}</strong></article></section>
    <div class="section-toolbar room-toolbar"><div><h2>Odalar</h2><p id="room-count"></p></div><div class="room-controls"><label class="search-control">${icon("search", 18)}<input id="room-search" class="search-input" value="${esc(state.roomSearch)}" placeholder="Oda numarası ara" aria-label="Oda ara"></label><label class="sr-only" for="room-floor-filter">Kat filtresi</label><select id="room-floor-filter" class="filter-select"><option value="all">Tüm katlar</option>${floorOptions}<option value="bilinmiyor" ${state.roomFloor === "bilinmiyor" ? "selected" : ""}>Kat bilgisi yok</option></select><label class="sr-only" for="room-status-filter">Oda durumu</label><select id="room-status-filter" class="filter-select"><option value="all">Tüm durumlar</option><option value="empty" ${state.roomStatus === "empty" ? "selected" : ""}>Boş</option><option value="partial" ${state.roomStatus === "partial" ? "selected" : ""}>Kısmen dolu</option><option value="full" ${state.roomStatus === "full" ? "selected" : ""}>Dolu</option><option value="unavailable" ${state.roomStatus === "unavailable" ? "selected" : ""}>Kullanım dışı</option></select><div class="view-switch" aria-label="Oda görünümü"><button type="button" data-room-layout="grid" class="${state.roomLayout === "grid" ? "active" : ""}" aria-pressed="${state.roomLayout === "grid"}">Kart</button><button type="button" data-room-layout="list" class="${state.roomLayout === "list" ? "active" : ""}" aria-pressed="${state.roomLayout === "list"}">Liste</button></div></div></div>
    <section class="room-card-grid ${state.roomLayout === "list" ? "is-list" : ""}" id="room-card-grid"></section>`;
  const paintRooms = () => {
    const filtered = filteredRooms();
    document.querySelector("#room-count").textContent = `${number(filtered.length)} / ${number(stats.rooms.length)} oda · katlar kayıtlı kat verilerinden gösterilir`;
    const grid = document.querySelector("#room-card-grid");
    grid.classList.toggle("is-list", state.roomLayout === "list");
    grid.innerHTML = filtered.map(room => roomCard(room, building)).join("") || empty(stats.rooms.length ? "Bu filtrede oda bulunmuyor" : "Bu binada oda bulunmuyor", isManager() ? "Oda ekleme işlemiyle başlayabilirsiniz." : "Başka bir kat veya durum seçin.");
    document.querySelectorAll("[data-room-layout]").forEach(button => { button.classList.toggle("active", button.dataset.roomLayout === state.roomLayout); button.setAttribute("aria-pressed", String(button.dataset.roomLayout === state.roomLayout)); });
  };
  document.querySelector("#room-search")?.addEventListener("input", event => { state.roomSearch = event.target.value; paintRooms(); });
  document.querySelector("#room-floor-filter")?.addEventListener("change", event => { state.roomFloor = event.target.value; syncRoute(); paintRooms(); });
  document.querySelector("#room-status-filter")?.addEventListener("change", event => { state.roomStatus = event.target.value; paintRooms(); });
  document.querySelectorAll("[data-room-layout]").forEach(button => button.addEventListener("click", () => { state.roomLayout = button.dataset.roomLayout; paintRooms(); }));
  paintRooms();
}

async function renderRoomDetails(buildingId, roomId) {
  const { buildings, rooms } = await loadDormitoryMap();
  const building = buildings.find(item => item.buildingID === Number(buildingId));
  const room = rooms.find(item => item.roomID === Number(roomId) && item.buildingID === Number(buildingId));
  if (!building || !room) throw new Error("Oda bulunamadı.");
  const stats = roomOccupancy(building, room);
  const floor = room.floorNumber === null ? "Kat bilgisi belirtilmemiş" : `${number(room.floorNumber)}. kat`;
  const beds = [...room.beds].sort((a, b) => a.bedNumber.localeCompare(b.bedNumber, "tr-TR"));
  const bedCards = beds.map(bed => {
    const unavailable = !building.isActive || !room.isActive || !bed.isActive;
    const resident = bed.student;
    const label = unavailable ? "Kullanım dışı" : resident ? "Dolu" : "Boş";
    const action = unavailable ? "" : resident ? `data-bed-student="${resident.studentID}"` : isManager() ? `data-assign-bed="${bed.bedID}"` : "";
    return `<button class="bed-detail-card ${unavailable ? "is-unavailable" : resident ? "is-occupied" : "is-free"}${state.bedId === bed.bedID ? " is-selected" : ""}" type="button" data-bed-detail-id="${bed.bedID}" ${action} ${!action ? "disabled" : ""} aria-label="${esc(bed.bedNumber)} numaralı yatak: ${label}">
      <span class="bed-detail-icon">${icon("bed", 26)}</span><strong>${esc(bed.bedNumber)}</strong><span class="bed-state-label">${label}</span>${resident ? `<span class="bed-resident">${isManager() ? esc(`${resident.firstName} ${resident.lastName}`) : "Atanmış öğrenci"}${resident.startDate ? `<small>Atama ${date(resident.startDate)}</small>` : ""}</span>` : isManager() && !unavailable ? `<span class="bed-action-hint">Öğrenci yerleştir</span>` : ""}
    </button>`;
  }).join("");
  const residents = beds.filter(bed => bed.isActive && bed.student);
  const contextBreadcrumb = state.bedId
    ? [{ label: "Yataklar", view: "beds" }]
    : [{ label: "Binalar", view: "buildings" }];
  renderBreadcrumbs([{ label: "Genel Bakış", view: "dashboard" }, ...contextBreadcrumb, { label: building.buildingName, view: "building-detail", buildingId }, { label: `Oda ${room.roomNumber}` }]);
  page.innerHTML = `<div class="detail-backline"><button class="button button-quiet" type="button" data-route-back="building-detail" data-building-id="${buildingId}">${icon("back", 17)} ${esc(building.buildingName)} odalarına dön</button>${statusPill(room.isActive && building.isActive ? "Active" : "Inactive")}</div>
    ${heading(`Oda ${room.roomNumber}`, `${esc(building.buildingName)} · ${esc(floor)} · ${esc(room.roomType || "Oda")}`, isManager() ? openButton("bed", "Yatak ekle") : "")}
    <section class="room-detail-summary"><article><span>Kullanılabilir kapasite</span><strong>${number(stats.usableBeds)}</strong></article><article><span>Dolu yatak</span><strong>${number(stats.occupiedBeds)}</strong></article><article><span>Boş yatak</span><strong>${number(stats.availableBeds)}</strong></article><article><span>Kullanım dışı</span><strong>${number(stats.unavailableBeds)}</strong></article><article><span>Mevcut sakin</span><strong>${number(residents.length)}</strong></article></section>
    <section class="panel room-inventory-panel"><header class="panel-header"><div><h2 class="panel-title">Yatak envanteri</h2><p class="panel-subtitle">Atamalar mevcut yurt iş akışından kaydedilir.</p></div><span class="status-text status-${roomStatusClass[stats.status]}">${esc(roomStatusLabels[stats.status])}</span></header><div class="bed-detail-grid">${bedCards || empty("Yatak tanımlanmamış", isManager() ? "Bu odaya yatak ekleyebilirsiniz." : "Yatak kaydı bulunmuyor.")}</div></section>
    ${residents.length ? `<section class="panel resident-panel"><header class="panel-header"><div><h2 class="panel-title">Mevcut sakinler</h2><p class="panel-subtitle">Etkin yatak atamalarına göre</p></div><span class="count-badge">${number(residents.length)}</span></header><div class="resident-list">${residents.map(bed => `<button type="button" class="resident-row" data-bed-student="${bed.student.studentID}"><span class="resident-avatar">${esc(initials(`${bed.student.firstName} ${bed.student.lastName}`))}</span><span><strong>${esc(`${bed.student.firstName} ${bed.student.lastName}`)}</strong><small>${esc(bed.student.studentNumber)} · ${esc(bed.bedNumber)} numaralı yatak${bed.student.startDate ? ` · Atama ${date(bed.student.startDate)}` : ""}</small></span>${icon("chevronRight", 18)}</button>`).join("")}</div></section>` : ""}`;
  if (state.bedId) page.querySelector(`[data-bed-detail-id="${state.bedId}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
}

async function renderAssignments() {
  const [students, beds, response] = await Promise.all([
    api("/api/students/?status=Active&page=1&pageSize=100"), api("/api/beds/"), api("/api/assignments/?history=true&page=1&pageSize=100")
  ]);
  const rows = response.items.map(item => `<tr><td><div class="table-name"><span class="mini-avatar">${esc(initials(item.studentName))}</span><span><strong>${esc(item.studentName)}</strong><br><small>${esc(item.studentNumber)}</small></span></div></td><td>${esc(item.room)}</td><td>${date(item.startDate)}</td><td>${item.endDate ? date(item.endDate) : "—"}</td><td>${item.endDate ? statusPill("Inactive") : statusPill("Active")}</td></tr>`);
  page.innerHTML = `${heading("Yatak Atamaları", "Yeni atama aynı gün oda değişimini destekler; geçmiş kayıtlar korunur.", openButton("assignment", "Yatak ata"))}
    <div class="toolbar"><span class="muted small">${number(response.total)} atama kaydı</span><span class="muted small">${number(students.items.length)} aktif öğrenci · ${number(beds.filter(x => x.isActive).length)} aktif yatak</span></div>
    <section class="panel">${table(["ÖĞRENCİ", "ODA / YATAK", "BAŞLANGIÇ", "BİTİŞ", "DURUM"], rows, "Yeni yatak ataması ekleyebilirsiniz.")}</section>`;
}

async function renderDepartures() {
  const [students, departures] = await Promise.all([api("/api/students/?page=1&pageSize=100"), api("/api/departures/")]);
  const rows = departures.map(item => `<tr><td><strong>${esc(item.studentName)}</strong><br><small>${esc(item.studentNumber)}</small></td><td>${date(item.departureDate)}</td><td>${esc(item.reason || "—")}</td><td>${dateTime(item.processedAt)}</td><td>${statusPill("Departed")}</td></tr>`);
  page.innerHTML = `${heading("Ayrılış İşlemleri", "Ayrılış, yatak geçmişi ve öğrenci durumu tek işlemde güncellenir.", openButton("departure", "Ayrılış kaydet"))}
    <div class="toolbar"><span class="muted small">${number(departures.length)} ayrılış kaydı</span><span class="muted small">${number(students.items.filter(x => x.studentStatus !== "Departed").length)} işlem yapılabilir öğrenci</span></div>
    <section class="panel">${table(["ÖĞRENCİ", "AYRILIŞ TARİHİ", "NEDEN", "İŞLEM ZAMANI", "DURUM"], rows, "Henüz ayrılış kaydı bulunmuyor.")}</section>`;
}

async function renderFinance() {
  const [summary, charges, payments] = await Promise.all([
    api("/api/finance/summary"), api("/api/finance/charges?page=1&pageSize=100"), api("/api/finance/payments?page=1&pageSize=100")
  ]);
  const chargeRows = charges.items.map(item => `<tr><td><strong>${esc(item.studentName)}</strong><br><small>${esc(item.studentNumber)}</small></td><td>${esc(item.chargeType)}</td><td>${date(item.issuedAt)}</td><td>${money(item.amount)}</td><td>${money(item.allocated)}</td><td><strong>${money(item.balance)}</strong></td><td>${statusPill(item.chargeStatus)}</td><td>${item.chargeStatus === "Open" && item.allocated === 0 ? `<button class="button button-danger button-small" data-cancel-charge="${item.feeChargeID}">İptal</button>` : ""}</td></tr>`);
  const paymentRows = payments.items.map(item => `<tr><td><strong>${esc(item.studentName)}</strong><br><small>${esc(item.studentNumber)}</small></td><td>${dateTime(item.paymentDate)}</td><td>${esc(displayValue("paymentMethods", item.paymentMethod))}</td><td>${money(item.amount)}</td><td>${money(item.allocated)}</td><td>${money(item.remaining)}</td><td>${statusPill(item.paymentStatus)}</td><td><div class="table-actions"><button class="button button-quiet button-small" data-allocate="${item.paymentID}" ${item.remaining <= 0 || item.paymentStatus !== "Recorded" ? "disabled" : ""}>Tahsis et</button>${item.paymentStatus === "Recorded" && item.allocated === 0 ? `<button class="button button-danger button-small" data-void-payment="${item.paymentID}">İptal</button>` : ""}</div></td></tr>`);
  page.innerHTML = `${heading("Ücret ve Ödemeler", "Ücretleri, tahsilatları ve kalan bakiyeleri takip edin.", `${openButton("fee", "Ücret ekle")} ${openButton("payment", "Ödeme kaydet")}`)}
    <section class="metric-grid">
      ${metric("Açık ücret", summary.openCharges, "▤", "blue", "İptal edilmemiş borç kaydı")}
      ${metric("Toplam tahakkuk", money(summary.totalBilled), "₺", "orange", "Açık ücretler")}
      ${metric("Kalan bakiye", money(summary.outstanding), "◷", "red", "Henüz tahsil edilmemiş")}
      ${metric("Tahsil edilen", money(summary.collected), "✓", "teal", `${money(summary.unallocatedPayments)} tahsis bekliyor`)}
    </section>
    <div class="panel" style="margin-bottom:15px"><div class="panel-header"><div><h2 class="panel-title">Ücret kayıtları</h2><p class="panel-subtitle">Öğrenci borçları ve tahsis bakiyeleri</p></div></div>${table(["ÖĞRENCİ", "ÜCRET TÜRÜ", "DÜZENLEME", "TUTAR", "TAHSİS", "KALAN", "DURUM", ""], chargeRows, "Ücret kaydı ekleyin.")}</div>
    <div class="panel"><div class="panel-header"><div><h2 class="panel-title">Ödeme kayıtları</h2><p class="panel-subtitle">Tahsilatlar ve ücretlere dağıtım</p></div></div>${table(["ÖĞRENCİ", "ÖDEME ZAMANI", "YÖNTEM", "TUTAR", "TAHSİS", "KALAN", "DURUM", ""], paymentRows, "Ödeme kaydı ekleyin.")}</div>`;
}

async function renderOperations() {
  const [leaves, movements] = await Promise.all([api("/api/leave-requests/"), api("/api/entry-exit/?limit=60")]);
  const leaveRows = leaves.map(item => `<tr><td><strong>${esc(item.studentName)}</strong><br><small>${esc(item.studentNumber)}</small></td><td>${dateTime(item.startDate)}</td><td>${dateTime(item.endDate)}</td><td>${esc(item.reason || "—")}</td><td>${statusPill(item.requestStatus)}</td><td>${item.requestStatus === "Pending" ? `<button class="button button-quiet button-small" data-review-leave="${item.leaveRequestID}" data-decision="Approved">Onayla</button> <button class="button button-danger button-small" data-review-leave="${item.leaveRequestID}" data-decision="Rejected">Reddet</button>` : ""}</td></tr>`);
  const movementRows = movements.map(item => `<tr><td><strong>${esc(item.studentName)}</strong><br><small>${esc(item.studentNumber)}</small></td><td>${statusPill(item.eventType)}</td><td>${dateTime(item.eventDateTime)}</td><td>${esc(item.notes || "—")}</td></tr>`);
  page.innerHTML = `${heading("İzin ve Hareketler", "İzin taleplerini değerlendirin, giriş ve çıkış sırasını kaydedin.", `${openButton("leave", "İzin ekle")} ${openButton("movement", "Hareket kaydet")}`)}
    <div class="panel" style="margin-bottom:15px"><div class="panel-header"><div><h2 class="panel-title">İzin talepleri</h2><p class="panel-subtitle">Bekleyen talepleri onaylayın veya reddedin</p></div><span class="muted small">${number(leaves.filter(x => x.requestStatus === "Pending").length)} bekliyor</span></div>${table(["ÖĞRENCİ", "BAŞLANGIÇ", "BİTİŞ", "NEDEN", "DURUM", "İŞLEM"], leaveRows, "Henüz izin talebi yok.")}</div>
    <div class="panel"><div class="panel-header"><div><h2 class="panel-title">Öğrenci giriş / çıkışları</h2><p class="panel-subtitle">Giriş ve çıkış kayıtları sıralı olarak doğrulanır</p></div></div>${table(["ÖĞRENCİ", "HAREKET", "ZAMAN", "NOT"], movementRows, "Henüz hareket kaydı yok.")}</div>`;
}

async function renderReports() {
  const [occupancy, finance] = await Promise.all([api("/api/reports/occupancy"), isFinance() ? api("/api/finance/summary") : Promise.resolve(null)]);
  const allRooms = occupancy.flatMap(x => x.rooms.map(room => ({ ...room, building: x.building })));
  const bars = allRooms.map(room => {
    const percent = room.capacity ? Math.round(room.occupied * 100 / room.capacity) : 0;
    return `<div class="bar-row"><span>${esc(room.building)} / ${esc(room.roomNumber)}</span><div class="bar-track"><div class="bar-fill" style="width:${percent}%"></div></div><strong>${number(room.occupied)} / ${number(room.capacity)}</strong></div>`;
  });
  page.innerHTML = `${heading("Raporlar", "Doluluk ve operasyon verilerini hızlıca inceleyin.")}
    <section class="grid-two">
      <div class="panel"><div class="panel-header"><div><h2 class="panel-title">Oda dolulukları</h2><p class="panel-subtitle">Bina ve oda bazında kullanılan yataklar</p></div></div><div class="panel-body">${bars.length ? `<div class="bar-list">${bars.join("")}</div>` : empty("Oda verisi yok", "Önce oda ve yatak ekleyin.")}</div></div>
      <div class="panel"><div class="panel-header"><div><h2 class="panel-title">Kapasite özeti</h2><p class="panel-subtitle">Aktif yataklar üzerinden</p></div></div><div class="panel-body">${occupancy.map(building => {
        const capacity = building.rooms.reduce((sum, room) => sum + room.capacity, 0);
        const occupied = building.rooms.reduce((sum, room) => sum + room.occupied, 0);
        return `<div class="legend-row" style="padding:10px 0;border-bottom:1px solid #f0f1f5"><span class="legend-dot"></span>${esc(building.building)}<strong>${number(occupied)} / ${number(capacity)}</strong></div>`;
      }).join("") || empty("Bina bulunamadı", "Bina ekleyerek başlayın.")}</div></div>
      ${finance ? `<div class="panel"><div class="panel-header"><div><h2 class="panel-title">Finans özeti</h2><p class="panel-subtitle">Açık ücret ve tahsilat</p></div></div><div class="panel-body"><div class="legend-row" style="padding:10px 0">Kalan bakiye<strong>${money(finance.outstanding)}</strong></div><div class="legend-row" style="padding:10px 0">Tahsil edilen<strong>${money(finance.collected)}</strong></div></div></div>` : ""}
    </section>`;
}

async function renderStaff() {
  const staff = await api("/api/staff/");
  const rows = staff.map(person => `<tr><td><div class="table-name"><span class="mini-avatar">${esc(initials(personName(person)))}</span><span><strong>${esc(personName(person))}</strong><br><small>${esc(person.email || "E-posta yok")}</small></span></div></td><td>${esc(person.phoneNumber || "—")}</td><td>${statusPill(person.isActive ? "Active" : "Inactive")}</td></tr>`);
  page.innerHTML = `${heading("Personel", "Personel kayıtlarını ve çalışma durumlarını görüntüleyin.", openButton("staff", "Personel ekle"))}
    <section class="panel">${table(["PERSONEL", "TELEFON", "DURUM"], rows, "Personel kaydı bulunmuyor.")}</section>`;
}

async function renderUsers() {
  const users = await api("/api/admin/users");
  const rows = users.map(user => `<tr><td><div class="table-name"><span class="mini-avatar">${esc(initials(user.userName))}</span><span><strong>${esc(user.userName)}</strong><br><small>${user.staffID ? `Personel #${number(user.staffID)}` : "Personel bağlantısı yok"}</small></span></div></td><td>${user.roles.map(role => `<span class="status-pill neutral" style="margin-right:4px">${esc(roleNames[role] || role)}</span>`).join("") || "—"}</td><td>${date(user.createdAt)}</td><td>${dateTime(user.lastLoginAt)}</td><td>${statusPill(user.isActive ? "Active" : "Inactive")}</td><td><div class="table-actions"><button class="button button-secondary button-small" data-edit-user-roles="${user.userID}" data-roles="${esc(JSON.stringify(user.roles))}">Roller</button><button class="button button-quiet button-small" data-toggle-user="${user.userID}" data-active="${user.isActive}">${user.isActive ? "Devre dışı" : "Etkinleştir"}</button></div></td></tr>`);
  page.innerHTML = `${heading("Kullanıcılar", "Giriş hesapları ve uygulama yetkilerini yönetin.", openButton("user", "Kullanıcı ekle"))}
    <div class="inline-note" style="margin-bottom:13px">Yönetici, Yurt Müdürü ve Muhasebe Personeli rolleri sunucu tarafında kontrol edilir. Parolalar güvenli biçimde özetlenir; parola değeri hiçbir zaman listelenmez.</div>
    <section class="panel">${table(["HESAP", "ROLLER", "OLUŞTURULMA", "SON GİRİŞ", "DURUM", ""], rows, "Kullanıcı hesabı oluşturabilirsiniz.")}</section>`;
}

async function renderAudit() {
  const entries = await api("/api/admin/audit?limit=100");
  const rows = entries.map(item => `<tr><td>${esc(displayValue("auditTables", item.tableName))}</td>
    <td>${esc(displayValue("auditOperations", item.operationType))}</td><td>${esc(item.recordID)}</td>
    <td>${dateTime(item.changedAt)}</td><td>${item.changedBy ? number(item.changedBy) : "—"}</td></tr>`);
  page.innerHTML = `${heading("İşlem Geçmişi", "Sistemdeki son kayıt değişiklikleri. Hassas alan değerleri bu listede gösterilmez.")}
    <section class="panel">${table(["KAYIT TÜRÜ", "İŞLEM", "KAYIT NO", "TARİH VE SAAT", "KULLANICI NO"], rows, "Henüz denetim kaydı bulunmuyor.")}</section>`;
}

async function renderProfile() {
  const profile = await api("/api/auth/profile");
  page.innerHTML = `${heading(t("account.profileTitle"), t("account.profileDescription"), `<button class="button button-primary" data-account-action="settings">${t("account.settings")}</button>`)}
    <section class="profile-layout">
      <article class="panel profile-card">
        <div class="profile-card-identity"><span class="avatar profile-large-avatar">${esc(initials(profile.userName))}</span><div><h2>${esc(profile.userName)}</h2><p>${esc((profile.roles || []).map(role => roleNames[role] || role).join(" · ") || "Personel")}</p></div></div>
        <dl class="profile-details">
          <div><dt>${t("account.username")}</dt><dd>${esc(profile.userName)}</dd></div>
          <div><dt>${t("account.email")}</dt><dd>${esc(profile.email || t("account.noEmail"))}</dd></div>
          <div><dt>${t("account.roles")}</dt><dd>${(profile.roles || []).map(role => `<span class="status-pill neutral">${esc(roleNames[role] || role)}</span>`).join(" ") || "—"}</dd></div>
          <div><dt>${t("account.createdAt")}</dt><dd>${dateTime(profile.createdAt)}</dd></div>
        </dl>
      </article>
      <article class="panel"><div class="panel-header"><div><h2 class="panel-title">${t("account.permissions")}</h2><p class="panel-subtitle">Etkin rollerinize göre belirlenir.</p></div></div>
        <div class="permission-list">${(profile.permissions || []).map(permission => `<div class="permission-row"><span class="permission-check" aria-hidden="true">✓</span><span>${esc(displayValue("permissions", permission))}</span></div>`).join("") || empty(t("common.noRecords"), "")}</div>
      </article>
    </section>`;
}

async function renderStudentDetails(id) {
  const student = await api(`/api/students/${id}`);
  const [activities, finances] = await Promise.all([
    isManager() ? Promise.all([api(`/api/entry-exit/?studentId=${id}&limit=20`), api(`/api/leave-requests/?studentId=${id}`), api(`/api/departures/?studentId=${id}`)]) : Promise.resolve([[], [], []]),
    isFinance() ? Promise.all([api(`/api/finance/charges?studentId=${id}&page=1&pageSize=50`), api(`/api/finance/payments?studentId=${id}&page=1&pageSize=50`)]) : Promise.resolve(null)
  ]);
  const [movements, leaves, departures] = activities;
  const [charges, payments] = finances || [null, null];
  const currentAssignment = (student.assignments || []).find(item => !item.endDate);
  const assignmentRows = (student.assignments || []).map(item => `<tr><td>${esc(item.room || "—")}</td><td>${date(item.startDate)}</td><td>${item.endDate ? date(item.endDate) : statusPill("Active")}</td></tr>`);
  const movementRows = movements.map(item => `<tr><td>${statusPill(item.eventType)}</td><td>${dateTime(item.eventDateTime)}</td><td>${esc(item.notes || "—")}</td></tr>`);
  const leaveRows = leaves.map(item => `<tr><td>${dateTime(item.startDate)}</td><td>${dateTime(item.endDate)}</td><td>${esc(item.reason || "—")}</td><td>${statusPill(item.requestStatus)}</td></tr>`);
  const departureRows = departures.map(item => `<tr><td>${date(item.departureDate)}</td><td>${esc(item.reason || "—")}</td><td>${dateTime(item.processedAt)}</td></tr>`);
  const chargeRows = charges?.items.map(item => `<tr><td>${esc(item.chargeType)}</td><td>${date(item.issuedAt)}</td><td>${money(item.amount)}</td><td>${money(item.balance)}</td><td>${statusPill(item.chargeStatus)}</td></tr>`) || [];
  const paymentRows = payments?.items.map(item => `<tr><td>${dateTime(item.paymentDate)}</td><td>${esc(displayValue("paymentMethods", item.paymentMethod))}</td><td>${money(item.amount)}</td><td>${money(item.remaining)}</td><td>${statusPill(item.paymentStatus)}</td></tr>`) || [];
  renderBreadcrumbs([{ label: "Genel Bakış", view: "dashboard" }, { label: "Öğrenciler", view: "students" }, { label: personName(student) }]);
  const actions = `${isManager() && student.studentStatus !== "Departed" ? `<button class="button button-secondary" type="button" data-edit-student="${student.studentID}">${icon("user", 17)} Kaydı düzenle</button>` : ""}${isManager() && student.studentStatus === "Active" ? `<button class="button button-primary" type="button" data-open="assignment">${icon("bed", 17)} Yatak ata</button>` : ""}`;
  page.innerHTML = `<div class="detail-backline"><button class="button button-quiet" type="button" data-student-back>${icon("back", 17)} Öğrenci listesine dön</button><div class="heading-actions">${actions}</div></div>
    <section class="student-profile-hero"><span class="student-profile-avatar">${esc(initials(personName(student)))}</span><div><p class="section-eyebrow">ÖĞRENCİ PROFİLİ · ${esc(student.studentNumber)}</p><h1>${esc(personName(student))}</h1><div class="student-profile-meta">${statusPill(student.studentStatus)}<span>Kayıt ${date(student.admissionDate)}</span>${currentAssignment ? `<span>${icon("building", 16)} ${esc(currentAssignment.room)}</span>` : `<span>Etkin yatak ataması yok</span>`}</div></div></section>
    <nav class="detail-anchor-nav" aria-label="Öğrenci profili bölümleri"><a href="#student-information">Genel bilgiler</a><a href="#student-placement">Yatak geçmişi</a>${isManager() ? `<a href="#student-operations">İzin ve hareketler</a>` : ""}${isFinance() ? `<a href="#student-finances">Finans</a>` : ""}</nav>
    <section class="profile-layout student-profile-layout" id="student-information"><article class="panel profile-card"><header class="panel-header"><div><h2 class="panel-title">Kişisel bilgiler</h2><p class="panel-subtitle">Öğrenci kayıt profilinden</p></div></header><dl class="profile-details"><div><dt>Öğrenci numarası</dt><dd>${esc(student.studentNumber)}</dd></div><div><dt>Durum</dt><dd>${statusPill(student.studentStatus)}</dd></div><div><dt>E-posta</dt><dd>${esc(student.email || "—")}</dd></div><div><dt>Telefon</dt><dd>${esc(student.phoneNumber || "—")}</dd></div><div><dt>Doğum tarihi</dt><dd>${date(student.dateOfBirth)}</dd></div><div><dt>Uyruk</dt><dd>${esc(student.nationality || "—")}</dd></div><div><dt>Kayıt tarihi</dt><dd>${date(student.admissionDate)}</dd></div><div><dt>Güncel yerleşim</dt><dd>${esc(currentAssignment?.room || "Atanmamış")}</dd></div></dl></article>
      <article class="panel profile-card" id="student-placement"><header class="panel-header"><div><h2 class="panel-title">Yurt yerleşimi</h2><p class="panel-subtitle">Güncel kayıt ve geçmiş atamalar</p></div><span class="count-badge">${number(student.assignments?.length || 0)}</span></header><div class="student-detail-body">${assignmentRows.length ? `<div class="table-wrap"><table><thead><tr><th>BİNA / ODA / YATAK</th><th>BAŞLANGIÇ</th><th>BİTİŞ / DURUM</th></tr></thead><tbody>${assignmentRows.join("")}</tbody></table></div>` : empty("Yatak geçmişi yok", "Atama oluştuğunda burada listelenir.")}</div></article></section>
    ${isManager() ? `<section class="profile-layout student-profile-layout" id="student-operations"><article class="panel"><header class="panel-header"><div><h2 class="panel-title">Giriş ve çıkış geçmişi</h2><p class="panel-subtitle">${number(movements.length)} son kayıt</p></div></header>${movementRows.length ? table(["HAREKET", "ZAMAN", "NOT"], movementRows) : `<div class="panel-body">${empty("Hareket kaydı yok", "Yeni kayıtlar burada görünür.")}</div>`}</article><article class="panel"><header class="panel-header"><div><h2 class="panel-title">İzin geçmişi</h2><p class="panel-subtitle">${number(leaves.length)} kayıt</p></div></header>${leaveRows.length ? table(["BAŞLANGIÇ", "BİTİŞ", "NEDEN", "DURUM"], leaveRows) : `<div class="panel-body">${empty("İzin kaydı yok", "İzin kayıtları burada görünür.")}</div>`}${departureRows.length ? `<div class="panel-subsection"><h3>Ayrılış kaydı</h3>${table(["TARİH", "NEDEN", "İŞLENDİ"], departureRows)}</div>` : ""}</article></section>` : ""}
    ${isFinance() ? `<section class="panel student-finance-panel" id="student-finances"><header class="panel-header"><div><h2 class="panel-title">Finansal kayıtlar</h2><p class="panel-subtitle">Yalnızca finans rolü olan kullanıcılar görebilir</p></div></header><div class="finance-record-grid"><section><h3>Ücretler <span>${number(charges.total)} kayıt</span></h3>${chargeRows.length ? table(["ÜCRET", "DÜZENLEME", "TUTAR", "KALAN", "DURUM"], chargeRows) : `<div class="panel-body">${empty("Ücret kaydı yok", "Bu öğrenci için ücret bulunmuyor.")}</div>`}</section><section><h3>Ödemeler <span>${number(payments.total)} kayıt</span></h3>${paymentRows.length ? table(["ZAMAN", "YÖNTEM", "TUTAR", "KALAN", "DURUM"], paymentRows) : `<div class="panel-body">${empty("Ödeme kaydı yok", "Bu öğrenci için ödeme bulunmuyor.")}</div>`}</section></div></section>` : ""}`;
}

async function handleClick(event) {
  const accountToggle = event.target.closest("[data-account-toggle]");
  if (accountToggle) {
    const wrapper = accountToggle.closest("[data-account-wrap]");
    const menu = wrapper?.querySelector(".account-dropdown");
    const shouldOpen = Boolean(menu?.hidden);
    closeAccountMenus();
    if (menu && shouldOpen) {
      menu.hidden = false;
      accountToggle.setAttribute("aria-expanded", "true");
    }
    return;
  }
  const accountAction = event.target.closest("[data-account-action]");
  if (accountAction) {
    const action = accountAction.dataset.accountAction;
    closeAccountMenus();
    if (action === "logout") return logout();
    if (action === "settings") return openForm("account-settings");
    if (action === "profile") return navigate("profile");
  }
  const routeView = event.target.closest("[data-route-view]");
  if (routeView) return navigate(routeView.dataset.routeView, { buildingId: Number(routeView.dataset.buildingId) || null });
  const routeBack = event.target.closest("[data-route-back]");
  if (routeBack) {
    const backView = routeBack.dataset.routeBack;
    return navigate(backView, { buildingId: Number(routeBack.dataset.buildingId) || null });
  }
  const openBuilding = event.target.closest("[data-open-building]");
  if (openBuilding) return navigate("building-detail", { buildingId: Number(openBuilding.dataset.openBuilding) });
  const openBedRoom = event.target.closest("[data-open-bed-room]");
  if (openBedRoom) return navigate("room-detail", {
    buildingId: Number(openBedRoom.dataset.buildingId), roomId: Number(openBedRoom.dataset.roomId), bedId: Number(openBedRoom.dataset.openBedRoom)
  });
  const openRoom = event.target.closest("[data-open-room]");
  if (openRoom) return navigate("room-detail", { buildingId: Number(openRoom.dataset.buildingId), roomId: Number(openRoom.dataset.openRoom) });
  const assignBed = event.target.closest("[data-assign-bed]");
  if (assignBed) return openForm("assignment", null, [], Number(assignBed.dataset.assignBed));
  const bedStudent = event.target.closest("[data-bed-student]");
  if (bedStudent) return navigate("student-detail", { studentId: Number(bedStudent.dataset.bedStudent) });
  const view = event.target.closest("[data-view]");
  if (view) return navigate(view.dataset.view);
  const routeStudent = event.target.closest("[data-view-student]");
  if (routeStudent) return navigate("student-detail", { studentId: Number(routeStudent.dataset.viewStudent) });
  if (event.target.closest("[data-student-back]")) return navigate("students");
  if (event.target.closest("[data-reload]")) return loadView(state.view);
  const studentPage = event.target.closest("[data-student-page]");
  if (studentPage) {
    state.studentPage = Number(studentPage.dataset.studentPage);
    return loadView("students", { syncHistory: false });
  }
  const open = event.target.closest("[data-open]");
  if (open) {
    const type = open.dataset.open;
    if (type === "assignment" && open.dataset.bedId) return openForm(type, null, [], Number(open.dataset.bedId));
    return openForm(type);
  }
  const editStudent = event.target.closest("[data-edit-student]");
  if (editStudent) return openForm("student", Number(editStudent.dataset.editStudent));
  const editRoles = event.target.closest("[data-edit-user-roles]");
  if (editRoles) return openForm("user-roles", Number(editRoles.dataset.editUserRoles), JSON.parse(editRoles.dataset.roles || "[]"));
  const activateUser = event.target.closest("[data-toggle-user]");
  if (activateUser) {
    const active = activateUser.dataset.active === "true";
    if (!confirm(active ? "Bu hesabı devre dışı bırakmak istiyor musunuz?" : "Bu hesabı yeniden etkinleştirmek istiyor musunuz?")) return;
    try {
      await api(`/api/admin/users/${activateUser.dataset.toggleUser}/active?isActive=${!active}`, { method: "PUT" });
      toast("Kullanıcı durumu güncellendi.");
      return loadView("users");
    } catch (error) { return toast(error.message, true); }
  }
  const allocate = event.target.closest("[data-allocate]");
  if (allocate) return openForm("allocation", Number(allocate.dataset.allocate));
  const cancelCharge = event.target.closest("[data-cancel-charge]");
  if (cancelCharge) {
    if (!confirm("Bu ücreti iptal etmek istiyor musunuz?")) return;
    try { await api(`/api/finance/charges/${cancelCharge.dataset.cancelCharge}/cancel`, { method: "PUT" }); toast("Ücret iptal edildi."); await loadView("finance"); }
    catch (error) { toast(error.message, true); }
  }
  const voidPayment = event.target.closest("[data-void-payment]");
  if (voidPayment) {
    if (!confirm("Bu ödemeyi iptal etmek istiyor musunuz?")) return;
    try { await api(`/api/finance/payments/${voidPayment.dataset.voidPayment}/void`, { method: "PUT" }); toast("Ödeme iptal edildi."); await loadView("finance"); }
    catch (error) { toast(error.message, true); }
  }
  const review = event.target.closest("[data-review-leave]");
  if (review) {
    try {
      await api(`/api/leave-requests/${review.dataset.reviewLeave}/review`, {
        method: "PUT", body: JSON.stringify({ requestStatus: review.dataset.decision, reviewNotes: null })
      });
      toast(review.dataset.decision === "Approved" ? "İzin onaylandı." : "İzin reddedildi.");
      await loadView("operations");
    } catch (error) { toast(error.message, true); }
  }
}

function normalizeNumericInput(event) {
  const input = event.target.closest("[data-number-input]");
  if (!input || window.YurtI18n.dateSettings.numberingSystem !== "latn") return;
  const start = input.selectionStart;
  const end = input.selectionEnd;
  const normalized = window.YurtDatePicker.normalizeDigits(input.value);
  if (normalized === input.value) return;
  input.value = normalized;
  if (start !== null && end !== null) input.setSelectionRange(start, end);
}

function collectValidatedFormData(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  let firstInvalid = null;
  const validation = key => t("validation." + key);

  for (const control of form.elements) {
    if (!control.name || control.disabled || typeof control.setCustomValidity !== "function") continue;
    control.setCustomValidity("");
    const raw = String(control.value ?? "");
    let message = "";

    if (control.matches("[data-date-input]")) {
      message = window.YurtDatePicker.inputValidationMessage(control);
      if (!message) {
        const canonical = window.YurtDatePicker.toApiValue(raw, control.dataset.dateKind);
        if (canonical && control.dataset.dateKind === "datetime-local" &&
            !window.YurtDatePicker.localDateTimeToIso(canonical)) {
          message = t("datePicker.invalidDateTime");
        } else {
          data[control.name] = canonical;
        }
      }
    } else if (control.matches("[data-number-input]")) {
      const parsed = window.YurtDatePicker.numberInput(raw);
      const minimumAttribute = control.getAttribute("data-min");
      const maximumAttribute = control.getAttribute("data-max");
      const stepAttribute = control.getAttribute("data-step") || "1";
      if (parsed.error) {
        message = parsed.error;
      } else if (parsed.empty) {
        if (control.required) message = validation("required");
        else data[control.name] = "";
      } else {
        const minimum = minimumAttribute === null ? null : Number(minimumAttribute);
        const maximum = maximumAttribute === null ? null : Number(maximumAttribute);
        const step = stepAttribute === "any" ? null : Number(stepAttribute);
        if (minimum !== null && parsed.number < minimum - 1e-9) {
          message = validation("minimum").replace("{value}", validationNumber(minimum));
        } else if (maximum !== null && parsed.number > maximum + 1e-9) {
          message = validation("maximum").replace("{value}", validationNumber(maximum));
        } else if (step && Number.isFinite(step)) {
          const base = minimum ?? 0;
          const increments = (parsed.number - base) / step;
          if (Math.abs(increments - Math.round(increments)) > 1e-7) {
            message = validation("step").replace("{step}", validationNumber(step));
          }
        }
        if (!message) data[control.name] = parsed.canonical;
      }
    } else if (control.required && !raw.trim()) {
      message = validation("required");
    } else if (control.type === "email" && raw && control.validity.typeMismatch) {
      message = validation("email");
    } else if (control.minLength > 0 && raw.length < control.minLength) {
      message = validation("minLength").replace("{count}", number(control.minLength));
    } else if (control.maxLength > 0 && raw.length > control.maxLength) {
      message = validation("maxLength").replace("{count}", number(control.maxLength));
    }

    if (message) {
      control.setCustomValidity(message);
      firstInvalid ||= control;
    }
  }

  if (firstInvalid) {
    firstInvalid.focus();
    form.reportValidity();
    return null;
  }
  return data;
}

async function handleSubmit(event) {
  const form = event.target.closest("form[data-action]");
  if (!form) return;
  event.preventDefault();
  const action = form.dataset.action;
  const data = collectValidatedFormData(form);
  if (!data) return;
  const submit = form.querySelector("[type=submit]");
  if (submit) { submit.disabled = true; submit.dataset.label = submit.textContent; submit.textContent = "Kaydediliyor…"; }
  try {
    await performAction(action, data, form);
    state.dormitoryCache = null;
    if (["login", "bootstrap"].includes(action))
      form.querySelectorAll('input[type="password"]').forEach(input => { input.value = ""; });
    if (form.closest("dialog")?.open) {
      form.querySelectorAll('input[type="password"]').forEach(input => { input.value = ""; });
      modal.close();
    }
    toast(successMessage(action));
    if (["login", "bootstrap"].includes(action)) return;
    await loadView(state.view);
  } catch (error) {
    toast(error.message, true);
  } finally {
    if (submit) { submit.disabled = false; submit.textContent = submit.dataset.label || "Kaydet"; }
  }
}

async function performAction(action, data, form) {
  const body = action === "account-password" ? "" : JSON.stringify(data);
  const optional = value => value === "" ? null : value;
  switch (action) {
    case "login": {
      state.user = await api("/api/auth/login", { method: "POST", body });
      showApp();
      return;
    }
    case "bootstrap": {
      state.user = await api("/api/auth/bootstrap", { method: "POST", body });
      showApp();
      return;
    }
    case "student-create":
    case "student-update": {
      const payload = { ...data, dateOfBirth: optional(data.dateOfBirth), nationality: optional(data.nationality), email: optional(data.email), phoneNumber: optional(data.phoneNumber), studentStatus: data.studentStatus || "Active" };
      if (payload.studentID) payload.studentID = Number(payload.studentID);
      await api(action === "student-create" ? "/api/students/" : `/api/students/${data.studentID}`, { method: action === "student-create" ? "POST" : "PUT", body: JSON.stringify(payload) });
      return;
    }
    case "building-create": await api("/api/buildings/", { method: "POST", body: JSON.stringify({ ...data, addressLine: optional(data.addressLine) }) }); return;
    case "room-create": await api("/api/rooms/", { method: "POST", body: JSON.stringify({ ...data, buildingID: Number(data.buildingID), floorNumber: optional(data.floorNumber) === null ? null : Number(data.floorNumber) }) }); return;
    case "bed-create": await api("/api/beds/", { method: "POST", body: JSON.stringify({ ...data, roomID: Number(data.roomID) }) }); return;
    case "assignment-create": await api("/api/assignments/", { method: "POST", body: JSON.stringify({ ...data, studentID: Number(data.studentID), bedID: Number(data.bedID), assignmentNotes: optional(data.assignmentNotes) }) }); return;
    case "departure-create": await api("/api/departures/", { method: "POST", body: JSON.stringify({ ...data, studentID: Number(data.studentID), reason: optional(data.reason), notes: optional(data.notes) }) }); return;
    case "fee-create": await api("/api/finance/charges", { method: "POST", body: JSON.stringify({ ...data, studentID: Number(data.studentID), amount: Number(data.amount), dueDate: optional(data.dueDate), description: optional(data.description) }) }); return;
    case "payment-create": await api("/api/finance/payments", { method: "POST", body: JSON.stringify({ ...data, studentID: Number(data.studentID), amount: Number(data.amount), referenceNumber: optional(data.referenceNumber) }) }); return;
    case "allocation-create": {
      const payload = { ...data, paymentID: Number(data.paymentID), feeChargeID: Number(data.feeChargeID), allocatedAmount: Number(data.allocatedAmount) };
      await api(`/api/finance/payments/${payload.paymentID}/allocations`, { method: "POST", body: JSON.stringify(payload) });
      return;
    }
    case "leave-create": {
      const startDate = window.YurtDatePicker.localDateTimeToIso(data.startDate);
      const endDate = window.YurtDatePicker.localDateTimeToIso(data.endDate);
      if (!startDate || !endDate) throw new Error(t("datePicker.invalidDateTime"));
      await api("/api/leave-requests/", { method: "POST", body: JSON.stringify({ ...data, studentID: Number(data.studentID), startDate, endDate, reason: optional(data.reason) }) });
      return;
    }
    case "movement-create": {
      const eventDateTime = data.eventDateTime ? window.YurtDatePicker.localDateTimeToIso(data.eventDateTime) : null;
      if (data.eventDateTime && !eventDateTime) throw new Error(t("datePicker.invalidDateTime"));
      await api("/api/entry-exit/", { method: "POST", body: JSON.stringify({ ...data, studentID: Number(data.studentID), eventDateTime, notes: optional(data.notes) }) });
      return;
    }
    case "staff-create": await api("/api/staff/", { method: "POST", body: JSON.stringify({ ...data, email: optional(data.email), phoneNumber: optional(data.phoneNumber) }) }); return;
    case "user-create": {
      const roles = [...form.querySelectorAll("input[name=roles]:checked")].map(input => input.value);
      await api("/api/admin/users", { method: "POST", body: JSON.stringify({ staffID: data.staffID ? Number(data.staffID) : null, userName: data.userName, password: data.password, roles }) });
      return;
    }
    case "user-roles": {
      const roles = [...form.querySelectorAll("input[name=roles]:checked")].map(input => input.value);
      await api(`/api/admin/users/${data.userID}/roles`, { method: "PUT", body: JSON.stringify({ roles }) });
      return;
    }
    case "account-password": {
      if (data.newPassword !== data.newPasswordConfirmation) throw new Error(t("account.passwordMismatch"));
      await api("/api/auth/password", {
        method: "PUT",
        body: JSON.stringify({ currentPassword: data.currentPassword, newPassword: data.newPassword })
      });
      return;
    }
    default: throw new Error("Bu işlem tanımlı değil.");
  }
}

function successMessage(action) {
  return ({ login: "Giriş başarılı.", bootstrap: "Yönetici hesabı oluşturuldu.", "student-create": "Öğrenci kaydedildi.", "student-update": "Öğrenci bilgileri güncellendi.",
    "building-create": "Bina eklendi.", "room-create": "Oda eklendi.", "bed-create": "Yatak eklendi.", "assignment-create": "Yatak ataması kaydedildi.",
    "departure-create": "Ayrılış işlemi tamamlandı.", "fee-create": "Ücret kaydı oluşturuldu.", "payment-create": "Ödeme kaydedildi.", "allocation-create": "Ödeme tahsis edildi.",
    "leave-create": "İzin kaydı oluşturuldu.", "movement-create": "Hareket kaydı eklendi.", "staff-create": "Personel kaydedildi.", "user-create": "Kullanıcı hesabı oluşturuldu.", "user-roles": "Kullanıcı rolleri güncellendi.", "account-password": t("account.passwordUpdated") })[action] || "İşlem tamamlandı.";
}

async function openForm(type, id = null, selectedRoles = [], selectedBedId = null) {
  let reference = {};
  try {
    if (type === "room" && state.view === "building-detail") reference.selectedBuildingID = state.buildingId;
    if (type === "bed" && state.view === "room-detail") reference.selectedRoomID = state.roomId;
    if (type === "assignment") reference.selectedBedID = selectedBedId;
    if (type === "assignment" && state.view === "student-detail") reference.selectedStudentID = state.studentId;
    if (["student", "assignment", "departure", "fee", "payment", "allocation", "leave", "movement"].includes(type)) {
      reference.students = (await api("/api/students/?page=1&pageSize=100")).items;
    }
    if (["room", "bed"].includes(type)) reference.rooms = await api("/api/rooms/");
    if (type === "room") reference.buildings = await api("/api/buildings/");
    if (["bed", "assignment"].includes(type)) reference.beds = await api("/api/beds/");
    if (["fee", "payment", "allocation"].includes(type) && isFinance()) {
      reference.payments = (await api("/api/finance/payments?page=1&pageSize=100")).items;
      reference.charges = (await api("/api/finance/charges?page=1&pageSize=100")).items;
    }
    if (type === "staff") reference.staff = await api("/api/staff/");
    if (type === "user") {
      reference.roles = await api("/api/admin/roles");
      reference.staff = await api("/api/staff/");
    }
    if (type === "user-roles") reference.roles = await api("/api/admin/roles");
    if (type === "student" && id) reference.student = await api(`/api/students/${id}`);
    renderForm(type, reference, id, selectedRoles);
  } catch (error) { toast(error.message, true); }
}

function renderForm(type, refs, id, selectedRoles) {
  const record = refs.student || {};
  const options = (items, value, label, placeholder = "Seçin", selectedValue = null) => `<option value="">${esc(placeholder)}</option>${items.map(item => `<option value="${esc(item[value])}" ${String(item[value]) === String(selectedValue) ? "selected" : ""}>${esc(typeof label === "function" ? label(item) : item[label])}</option>`).join("")}`;
  const field = (label, name, value = "", typeName = "text", required = false, attrs = "") => {
    if (typeName === "date" || typeName === "datetime-local") {
      return window.YurtDatePicker.createField(label, name, value, typeName, required, attrs);
    }
    if (typeName === "number") {
      const minimum = attrs.match(/\bmin=([^\s]+)/)?.[1];
      const maximum = attrs.match(/\bmax=([^\s]+)/)?.[1];
      const step = attrs.match(/\bstep=([^\s]+)/)?.[1] || "1";
      const remainingAttributes = attrs.replace(/\b(?:min|max|step)=[^\s]+/g, "").trim();
      return "<label>" + esc(label) + '<input name="' + esc(name) + '" type="text" inputmode="decimal" dir="ltr" lang="tr" data-number-input value="' + esc(value) + '"' +
        (required ? " required" : "") + (minimum ? ' data-min="' + esc(minimum) + '"' : "") +
        (maximum ? ' data-max="' + esc(maximum) + '"' : "") + ' data-step="' + esc(step) + '" ' +
        remainingAttributes + "></label>";
    }
    return "<label>" + esc(label) + '<input name="' + esc(name) + '" type="' + esc(typeName) + '" value="' + esc(value) + '"' +
      (required ? " required" : "") + " " + attrs + "></label>";
  };
  const select = (label, name, items, valueKey, labelKey, required = true, placeholder = "Seçin", selectedValue = null) => `<label>${esc(label)}<select name="${esc(name)}" ${required ? "required" : ""}>${options(items, valueKey, labelKey, placeholder, selectedValue)}</select></label>`;
  let title = "Yeni kayıt", subtitle = "Bilgileri girip kaydedin.", action = "", body = "";

  switch (type) {
    case "student":
      title = id ? "Öğrenci bilgilerini düzenle" : "Yeni öğrenci kaydı";
      subtitle = "Öğrenci bilgilerini yurt kayıtlarına ekleyin.";
      action = id ? "student-update" : "student-create";
      body = `<div class="form-grid">${field("Öğrenci numarası", "studentNumber", record.studentNumber || "", "text", true, "maxlength=30")}${field("Ad", "firstName", record.firstName || "", "text", true, "maxlength=100")}${field("Soyad", "lastName", record.lastName || "", "text", true, "maxlength=100")}${field("E-posta", "email", record.email || "", "email", false, "maxlength=254")}${field("Telefon", "phoneNumber", record.phoneNumber || "", "tel", false, "maxlength=30")}${field("Doğum tarihi", "dateOfBirth", record.dateOfBirth || "", "date")}${field("Uyruk", "nationality", record.nationality || "")}${field("Kayıt tarihi", "admissionDate", record.admissionDate || window.YurtDatePicker.todayDate(), "date", true)}${id ? `<label>Durum<select name="studentStatus"><option value="Active" ${record.studentStatus === "Active" ? "selected" : ""}>Aktif</option><option value="Inactive" ${record.studentStatus === "Inactive" ? "selected" : ""}>Pasif</option><option value="Suspended" ${record.studentStatus === "Suspended" ? "selected" : ""}>Askıda</option></select></label>` : ""}</div>${id ? `<input type="hidden" name="studentID" value="${id}">` : ""}`;
      break;
    case "building":
      title = "Bina ekle"; action = "building-create";
      body = `<div class="form-grid">${field("Bina adı", "buildingName", "", "text", true, "maxlength=100")}${field("Adres", "addressLine", "", "text", false, "maxlength=250")}</div>`;
      break;
    case "room":
      title = "Oda ekle"; action = "room-create";
      body = `<div class="form-grid">${select("Bina", "buildingID", refs.buildings.filter(x => x.isActive), "buildingID", "buildingName", true, "Seçin", refs.selectedBuildingID)}${field("Oda numarası", "roomNumber", "", "text", true, "maxlength=20")}${field("Kat", "floorNumber", "", "number")}${field("Oda türü", "roomType", "Standart", "text", true, "maxlength=30")}</div>`;
      break;
    case "bed":
      title = "Yatak ekle"; action = "bed-create";
      body = `<div class="form-grid">${select("Oda", "roomID", refs.rooms.filter(x => x.isActive), "roomID", x => `${x.buildingName} / ${x.roomNumber}`, true, "Seçin", refs.selectedRoomID)}${field("Yatak numarası", "bedNumber", "", "text", true, "maxlength=20")}</div>`;
      break;
    case "assignment": {
      title = "Yatak ataması"; action = "assignment-create";
      const activeStudents = refs.students.filter(x => x.studentStatus === "Active");
      const freeBeds = refs.beds.filter(x => x.isActive && x.roomIsActive && x.buildingIsActive && !x.student);
      body = `<div class="form-grid">${select("Öğrenci", "studentID", activeStudents, "studentID", x => `${x.studentNumber} · ${personName(x)}`, true, "Seçin", refs.selectedStudentID)}${select("Boş yatak", "bedID", freeBeds, "bedID", x => `${x.buildingName} / ${x.roomNumber} / ${x.bedNumber}`, true, "Seçin", refs.selectedBedID)}${field("Atama başlangıcı", "startDate", window.YurtDatePicker.todayDate(), "date", true)}<label class="span-2">Not<textarea name="assignmentNotes" maxlength="500" placeholder="İsteğe bağlı"></textarea></label></div><div class="inline-note" style="margin-top:12px">Aktif atama varsa aynı işlem eski yatağı seçilen tarihte kapatır ve yeni yatağı açar. Tarih aralığı [başlangıç, bitiş) olarak değerlendirilir.</div>`;
      break;
    }
    case "departure":
      title = "Öğrenci ayrılışı"; action = "departure-create";
      body = `<div class="form-grid">${select("Öğrenci", "studentID", refs.students.filter(x => x.studentStatus !== "Departed"), "studentID", x => `${x.studentNumber} · ${personName(x)}`)}${field("Ayrılış tarihi", "departureDate", window.YurtDatePicker.todayDate(), "date", true)}<label class="span-2">Ayrılış nedeni<input name="reason" maxlength="250"></label><label class="span-2">Not<textarea name="notes" maxlength="500"></textarea></label></div><div class="inline-note" style="margin-top:12px">İşlem öğrenciyi Ayrıldı durumuna geçirir ve mevcut yatak atamasını aynı tarihte kapatır.</div>`;
      break;
    case "fee":
      title = "Ücret kaydı ekle"; action = "fee-create";
      body = `<div class="form-grid">${select("Öğrenci", "studentID", refs.students.filter(x => x.studentStatus !== "Departed"), "studentID", x => `${x.studentNumber} · ${personName(x)}`)}${field("Ücret türü", "chargeType", "Aylık yurt ücreti", "text", true, "maxlength=40")}${field("Tutar (₺)", "amount", "", "number", true, "min=0.01 step=0.01")}${field("Düzenleme tarihi", "issuedAt", window.YurtDatePicker.todayDate(), "date", true)}${field("Son ödeme tarihi", "dueDate", "", "date")}<label class="span-2">Açıklama<input name="description" maxlength="250"></label></div>`;
      break;
    case "payment":
      title = "Ödeme kaydet"; action = "payment-create";
      body = `<div class="form-grid">${select("Öğrenci", "studentID", refs.students.filter(x => x.studentStatus !== "Departed"), "studentID", x => `${x.studentNumber} · ${personName(x)}`)}${field("Tutar (₺)", "amount", "", "number", true, "min=0.01 step=0.01")}<label>Ödeme yöntemi<select name="paymentMethod" required><option value="Bank Transfer">Banka havalesi</option><option value="Cash">Nakit</option><option value="Card">Kart</option><option value="Online">Çevrim içi</option></select></label>${field("Referans numarası", "referenceNumber", "", "text", false, "maxlength=100")}</div><div class="inline-note" style="margin-top:12px">Ödeme kaydı ücretlere tahsis edilene kadar kullanılabilir bakiye olarak görünür.</div>`;
      break;
    case "allocation": {
      title = "Ödemeyi ücrete tahsis et"; action = "allocation-create";
      const payment = refs.payments.find(x => x.paymentID === id);
      const matchingCharges = refs.charges.filter(x => x.studentID === payment?.studentID && x.chargeStatus === "Open" && x.balance > 0);
      body = `<div class="form-grid"><input type="hidden" name="paymentID" value="${id}"><label class="span-2">Ödeme<select disabled><option>${esc(payment ? `${payment.studentName} · ${money(payment.remaining)} kullanılabilir` : "Ödeme")}</option></select></label>${select("Açık ücret", "feeChargeID", matchingCharges, "feeChargeID", x => `${x.chargeType} · ${date(x.issuedAt)} · kalan ${money(x.balance)}`)}${field("Tahsis tutarı (₺)", "allocatedAmount", "", "number", true, `min=0.01 max=${esc(payment?.remaining || 0)} step=0.01`)}</div>`;
      break;
    }
    case "leave":
      title = "İzin kaydı ekle"; action = "leave-create";
      body = `<div class="form-grid">${select("Öğrenci", "studentID", refs.students.filter(x => x.studentStatus === "Active"), "studentID", x => `${x.studentNumber} · ${personName(x)}`)}${field("Başlangıç", "startDate", "", "datetime-local", true)}${field("Bitiş", "endDate", "", "datetime-local", true)}<label class="span-2">Neden<textarea name="reason" maxlength="500"></textarea></label></div>`;
      break;
    case "movement":
      title = "Giriş / çıkış kaydı"; action = "movement-create";
      body = `<div class="form-grid">${select("Öğrenci", "studentID", refs.students.filter(x => x.studentStatus !== "Departed"), "studentID", x => `${x.studentNumber} · ${personName(x)}`)}<label>Hareket türü<select name="eventType"><option value="Entry">Giriş</option><option value="Exit">Çıkış</option></select></label>${field("Tarih ve saat", "eventDateTime", window.YurtDatePicker.localDateTimeNow(), "datetime-local")}</div><label style="margin-top:12px">Not<textarea name="notes" maxlength="250"></textarea></label><div class="inline-note" style="margin-top:12px">İlk hareket giriş olmalıdır. Sonraki kayıtlar giriş ve çıkış şeklinde sırayla eklenir.</div>`;
      break;
    case "staff":
      title = "Personel ekle"; action = "staff-create";
      body = `<div class="form-grid">${field("Ad", "firstName", "", "text", true, "maxlength=100")}${field("Soyad", "lastName", "", "text", true, "maxlength=100")}${field("E-posta", "email", "", "email", false, "maxlength=254")}${field("Telefon", "phoneNumber", "", "tel", false, "maxlength=30")}</div>`;
      break;
    case "user": {
      title = "Kullanıcı hesabı oluştur"; action = "user-create";
      const roleInputs = refs.roles.map(role => `<label class="role-option"><input name="roles" type="checkbox" value="${esc(role.roleName)}" ${role.roleName === "Dormitory Manager" ? "checked" : ""}><span>${esc(roleNames[role.roleName] || role.roleName)}</span></label>`).join("");
      body = `<div class="form-grid">${field("Kullanıcı adı", "userName", "", "text", true, "minlength=3 maxlength=100 autocomplete=username")}${field("İlk parola", "password", "", "password", true, "minlength=12 autocomplete=new-password")}<label class="span-2">Personel bağlantısı<select name="staffID"><option value="">Bağlantı yok</option>${refs.staff.map(item => `<option value="${item.staffID}">${esc(personName(item))}</option>`).join("")}</select></label></div><div class="role-options">${roleInputs}</div><div class="inline-note" style="margin-top:12px">Parola en az 12 karakter olmalıdır. Kullanıcı ilk girişten sonra yöneticiden parola değişikliği isteyebilir.</div>`;
      break;
    }
    case "user-roles": {
      title = "Kullanıcı rollerini düzenle"; action = "user-roles";
      const roleInputs = refs.roles.map(role => `<label class="role-option"><input name="roles" type="checkbox" value="${esc(role.roleName)}" ${selectedRoles.includes(role.roleName) ? "checked" : ""}><span>${esc(roleNames[role.roleName] || role.roleName)}</span></label>`).join("");
      body = `<input type="hidden" name="userID" value="${id}"><div class="role-options">${roleInputs}</div><div class="inline-note" style="margin-top:12px">En az bir rol seçin. Son etkin yönetici rolü kaldırılamaz.</div>`;
      break;
    }
    case "account-settings":
      title = t("account.passwordTitle"); subtitle = t("account.passwordDescription"); action = "account-password";
      body = `<div class="stack-form">${field(t("account.currentPassword"), "currentPassword", "", "password", true, "autocomplete=current-password")}${field(t("account.newPassword"), "newPassword", "", "password", true, "minlength=12 autocomplete=new-password")}${field(t("account.repeatPassword"), "newPasswordConfirmation", "", "password", true, "minlength=12 autocomplete=new-password")}<p class="form-help">${t("account.passwordHint")}</p></div>`;
      break;
  }

  modal.innerHTML = `<header class="modal-header"><div><h2>${esc(title)}</h2><p>${esc(subtitle)}</p></div><button class="modal-close" type="button" data-close aria-label="Kapat">×</button></header>
    <form class="modal-form" data-action="${action}" autocomplete="off" novalidate>${body}<div class="form-actions"><button class="button button-secondary" type="button" data-close>Vazgeç</button><button class="button button-primary" type="submit">${action === "account-password" ? t("account.savePassword") : "Kaydet"}</button></div></form>`;
  if (type === "user" || type === "user-roles") {
    const css = document.createElement("style");
    css.textContent = ".role-options{display:flex;flex-wrap:wrap;gap:8px;margin-top:15px}.role-option{display:flex;align-items:center;gap:7px;padding:8px 10px;border:1px solid #e6e9f1;border-radius:9px;background:#fafbfe;font-size:10px}.role-option input{width:auto;margin:0;accent-color:#526cf0}";
    modal.append(css);
  }
  modal.querySelectorAll("[data-close]").forEach(button => button.addEventListener("click", () => modal.close()));
  window.YurtDatePicker.attach(modal);
  modal.showModal();
}

function debounce(fn, delay) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), delay); };
}

init();
