const state = {
  user: null, status: null, view: "dashboard", staffTab: "staff", search: "", studentStatus: "",
  studentPage: 1, studentPageSize: 25, studentSort: "name", studentDirection: "asc"
};
const titles = {
  dashboard: "Genel Bakış", students: "Öğrenciler", rooms: "Odalar ve Yataklar", assignments: "Yatak Atamaları",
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
  const response = await fetch(url, {
    credentials: "same-origin",
    ...options,
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) }
  });
  const isLoginAttempt = url === "/api/auth/login" &&
    String(options.method || "GET").toUpperCase() === "POST";
  if (response.status === 401 && !isLoginAttempt) {
    showAuth();
    throw new Error("Oturumunuz sona erdi. Yeniden giriş yapın.");
  }
  if (response.status === 204) return null;
  const contentType = response.headers.get("content-type") || "";
  const result = contentType.includes("json") ? await response.json() : await response.text();
  if (!response.ok) {
    const validation = result?.errors ? Object.values(result.errors).flat().join(" ") : "";
    throw new Error(validation || result?.detail || result?.title || `İstek tamamlanamadı (${response.status}).`);
  }
  return result;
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
  document.querySelector("#refresh-button").addEventListener("click", () => loadView(state.view));
  document.querySelector("#main-nav").addEventListener("click", event => {
    const target = event.target.closest("[data-view]");
    if (target) loadView(target.dataset.view);
  });
  document.querySelector("#app-shell").addEventListener("click", handleClick);
  document.querySelector("#app-shell").addEventListener("submit", handleSubmit);
  document.querySelector("#auth-screen").addEventListener("submit", handleSubmit);
  modal.addEventListener("submit", handleSubmit);
  modal.addEventListener("click", event => { if (event.target === modal) modal.close(); });
  window.YurtDatePicker.attach(modal);
  modal.addEventListener("input", normalizeNumericInput);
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

function showAuth(extraMessage = "") {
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
  document.querySelectorAll(".admin-only").forEach(node => node.hidden = !isAdmin());
  loadView(state.view);
}

async function logout() {
  try { await api("/api/auth/logout", { method: "POST" }); } catch { /* The cookie may already have expired. */ }
  state.user = null;
  state.view = "dashboard";
  page.replaceChildren();
  showAuth();
}

async function loadView(view) {
  if (view === "finance" && !isFinance()) view = "dashboard";
  if (["assignments", "departures", "operations", "staff"].includes(view) && !isManager()) view = "dashboard";
  if (["users", "audit"].includes(view) && !isAdmin()) view = "dashboard";
  state.view = view;
  document.querySelectorAll("[data-view]").forEach(node => node.classList.toggle("active", node.dataset.view === view));
  document.querySelector("#current-page-title").textContent = titles[view] || titles.dashboard;
  document.querySelector("#sidebar").classList.remove("open");
  page.innerHTML = `<div class="empty-state"><span class="spinner" aria-hidden="true"></span><strong>Bilgiler yükleniyor</strong></div>`;
  try {
    switch (view) {
      case "profile": await renderProfile(); break;
      case "students": await renderStudents(); break;
      case "rooms": await renderRooms(); break;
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
    if (document.querySelector("#app-shell").hidden) return;
    page.innerHTML = `<section class="panel empty-state"><span class="empty-icon">!</span><strong>Bu bölüm yüklenemedi</strong><p>${esc(error.message)}</p><button class="button button-secondary" data-reload>Yeniden dene</button></section>`;
  }
}

const heading = (title, subtitle, action = "") => `<div class="page-heading"><div><p class="section-eyebrow">YURT YÖNETİMİ</p><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div><div class="heading-actions">${action}</div></div>`;
const openButton = (type, label, icon = "+") => `<button class="button button-primary" data-open="${esc(type)}"><span>${icon}</span>${esc(label)}</button>`;
const empty = (label, detail) => `<div class="empty-state"><span class="empty-icon">⌕</span><strong>${esc(label)}</strong><p>${esc(detail)}</p></div>`;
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
  const summary = await api("/api/summary");
  const pct = Math.min(100, Math.max(0, Number(summary.occupancyPercent || 0)));
  if (!summary.hasOperationalData) {
    const actions = isManager()
      ? `${openButton("building", t("dashboard.addBuilding"), "+")} ${openButton("student", t("dashboard.addStudent"), "+")}`
      : "";
    page.innerHTML = `${heading(t("dashboard.title"), t("dashboard.description"))}
      <section class="dashboard-empty panel">
        <span class="empty-icon dashboard-empty-icon">⌂</span>
        <p class="section-eyebrow">YURT YÖNETİMİ</p>
        <h2>${t("dashboard.emptyTitle")}</h2>
        <p>${t("dashboard.emptyDescription")}</p>
        <div class="heading-actions">${actions}</div>
      </section>`;
    return;
  }

  const recentStudents = summary.recentRegistrations || [];
  const studentRows = recentStudents.map(student => `<tr>
    <td><div class="table-name"><span class="mini-avatar">${esc(initials(personName(student)))}</span><span><strong>${esc(personName(student))}</strong><br><small>${esc(student.studentNumber)}</small></span></div></td>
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
  const studentMetric = metric(t("dashboard.students"), number(summary.totalStudents), "♙", "blue",
    `${number(summary.activeStudents)} ${t("dashboard.activeStudents")} · ${number(summary.inactiveStudents)} ${t("dashboard.inactiveStudents")}`);
  const roomMetric = metric(t("dashboard.rooms"), number(summary.totalRooms), "▦", "teal",
    `${number(summary.activeRooms)} ${t("dashboard.activeRooms")}`);
  const bedMetric = metric(t("dashboard.beds"), number(summary.totalBeds), "⌑", "orange",
    `${number(summary.occupiedBeds)} ${t("dashboard.occupiedBeds")} · ${number(summary.availableBeds)} ${t("dashboard.emptyBeds")}`);
  const occupancyMetric = metric(t("dashboard.occupancy"), `%${number(pct)}`, "◉", "blue",
    `${number(summary.occupiedBeds)} / ${number(summary.activeBeds)} ${t("dashboard.beds").toLocaleLowerCase(localeTag)}`);
  const financialMetrics = summary.financeAvailable ? `
    ${metric(t("dashboard.collected"), money(summary.totalPayments), "₺", "teal", `${number(summary.paymentCount)} kayıtlı ödeme`)}
    ${metric(t("dashboard.outstanding"), money(summary.outstandingBalance), "◷", "red", `${money(summary.overdueBalance)} ${t("dashboard.overdue").toLocaleLowerCase(localeTag)} · ${number(summary.overdueCount)} ücret`)}` : "";

  page.innerHTML = `${heading(t("dashboard.title"), t("dashboard.description"))}
    <section class="metric-grid dashboard-metrics">${studentMetric}${roomMetric}${bedMetric}${occupancyMetric}${financialMetrics}</section>
    ${summary.financeAvailable ? "" : `<p class="dashboard-permission-note">${t("dashboard.financeRestricted")}</p>`}
    <section class="dashboard-grid dashboard-panels">
      <div class="panel"><div class="panel-header"><div><h2 class="panel-title">${t("dashboard.occupancy")}</h2><p class="panel-subtitle">${t("dashboard.activeRooms")} ve ${t("dashboard.beds").toLocaleLowerCase(localeTag)}</p></div><button class="text-link" data-view="rooms">Oda planı →</button></div>
        <div class="panel-body">${summary.activeBeds > 0 ? `<div class="occupancy-summary"><div class="donut" style="--occupancy:${pct}%"><div class="donut-hole"><strong>%${number(pct)}</strong><small>DOLULUK</small></div></div><div class="occupancy-data"><div class="legend-row"><span class="legend-dot"></span>${t("dashboard.occupiedBeds")}<strong>${number(summary.occupiedBeds)}</strong></div><div class="legend-row"><span class="legend-dot gray"></span>${t("dashboard.emptyBeds")}<strong>${number(summary.availableBeds)}</strong></div><div class="legend-row"><span>${t("dashboard.beds")}</span><strong>${number(summary.activeBeds)}</strong></div></div></div>` : empty(t("dashboard.noBeds"), t("dashboard.noBeds"))}
          ${isManager() ? `<div class="quick-actions">${openButton("student", t("dashboard.addStudent"), "+")}${openButton("room", "Oda ekle", "+")}</div>` : ""}
        </div>
      </div>
      <div class="panel"><div class="panel-header"><div><h2 class="panel-title">${t("dashboard.recentStudents")}</h2><p class="panel-subtitle">En son oluşturulan öğrenci kayıtları</p></div><button class="text-link" data-view="students">Tüm öğrenciler →</button></div>
        ${recentStudents.length ? table(["ÖĞRENCİ", t("dashboard.registrationDate"), "DURUM"], studentRows, t("dashboard.noStudents")) : `<div class="panel-body">${empty(t("dashboard.noStudents"), t("dashboard.noStudents"))}</div>`}
      </div>
      ${isManager() ? `<div class="panel"><div class="panel-header"><div><h2 class="panel-title">${t("dashboard.recentMovements")}</h2><p class="panel-subtitle">Son öğrenci giriş ve çıkış hareketleri</p></div><button class="text-link" data-view="operations">Hareketleri görüntüle →</button></div>
        ${movementRows.length ? table(["ÖĞRENCİ", "HAREKET", t("dashboard.time")], movementRows, t("dashboard.noMovements")) : `<div class="panel-body">${empty(t("dashboard.noMovements"), t("dashboard.noMovements"))}</div>`}
      </div>` : ""}
      ${isAdmin() ? `<div class="panel"><div class="panel-header"><div><h2 class="panel-title">${t("dashboard.recentOperations")}</h2><p class="panel-subtitle">Denetim geçmişindeki son değişiklikler</p></div><button class="text-link" data-view="audit">İşlem geçmişi →</button></div>
        ${operationRows.length ? table([t("dashboard.record"), t("dashboard.operation"), "Kayıt no", t("dashboard.time")], operationRows, t("dashboard.noOperations")) : `<div class="panel-body">${empty(t("dashboard.noOperations"), t("dashboard.noOperations"))}</div>`}
      </div>` : ""}
    </section>`;
}

function metric(label, value, icon, color, foot) {
  const display = typeof value === "number" ? number(value) : value;
  return `<article class="metric-card"><div class="metric-head"><span>${esc(label)}</span><span class="metric-icon ${color}">${icon}</span></div><div class="metric-value data-value">${esc(display)}</div><div class="metric-foot">${esc(foot)}</div></article>`;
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
  document.querySelector("#student-search").addEventListener("input", debounce(event => { state.search = event.target.value; state.studentPage = 1; renderStudents(); }, 250));
  document.querySelector("#student-status").addEventListener("change", event => { state.studentStatus = event.target.value; state.studentPage = 1; renderStudents(); });
  document.querySelector("#student-sort").addEventListener("change", event => {
    const [sort, direction] = event.target.value.split("-");
    state.studentSort = sort;
    state.studentDirection = direction;
    state.studentPage = 1;
    renderStudents();
  });
}

async function renderRooms() {
  const [buildings, rooms] = await Promise.all([api("/api/buildings/"), api("/api/rooms/")]);
  const actions = isManager() ? `${openButton("building", "Bina ekle", "+")} ${openButton("room", "Oda ekle", "+")} ${openButton("bed", "Yatak ekle", "+")}` : "";
  const cards = rooms.map(room => `<article class="room-card"><div class="room-card-top"><div><h2 class="room-name">${esc(room.roomNumber)} <span class="muted">· ${esc(room.roomType)}</span></h2><p class="room-meta">${esc(room.buildingName)}${room.floorNumber === null ? "" : ` · ${number(room.floorNumber)}. kat`}</p></div><span class="room-capacity">${number(room.occupied)} / ${number(room.capacity)} dolu</span></div>
    <div class="bed-list">${room.beds.map(bed => `<span class="bed-chip ${!bed.isActive ? "inactive" : bed.student ? "occupied" : ""}">${esc(bed.bedNumber)}<small>${bed.student ? esc(`${bed.student.firstName} ${bed.student.lastName}`) : bed.isActive ? "Boş" : "Pasif"}</small></span>`).join("") || `<span class="muted small">Bu odada yatak tanımlanmamış.</span>`}</div>
    <div style="margin-top:14px">${statusPill(room.isActive ? "Active" : "Inactive")}</div></article>`);
  page.innerHTML = `${heading("Odalar ve Yataklar", "Bina, oda ve yatak kapasitesini tek görünümde takip edin.", actions)}
    <div class="toolbar"><span class="muted small">${number(buildings.length)} bina · ${number(rooms.length)} oda</span><span class="muted small">Kapasite yatak sayısından hesaplanır</span></div>
    <section class="room-card-grid">${cards.join("") || empty("Henüz oda eklenmemiş", "Önce bir bina, ardından oda ve yatak ekleyin.")}</section>`;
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
  try {
    const student = await api(`/api/students/${id}`);
    const assignments = (student.assignments || []).map(item => `<tr><td>${esc(item.room || "—")}</td><td>${date(item.startDate)}</td><td>${item.endDate ? date(item.endDate) : statusPill("Active")}</td></tr>`);
    modal.innerHTML = `<header class="modal-header"><div><p class="section-eyebrow">${t("students.studentDetails")}</p><h2>${esc(personName(student))}</h2><p>${esc(student.studentNumber)}</p></div><button class="modal-close" type="button" data-close aria-label="${t("common.close")}">×</button></header>
      <div class="student-detail-body">
        <div class="student-detail-summary">${statusPill(student.studentStatus)}<span>${t("dashboard.registrationDate")}: ${date(student.admissionDate)}</span></div>
        <dl class="detail-grid">
          <div><dt>E-posta</dt><dd>${esc(student.email || "—")}</dd></div><div><dt>Telefon</dt><dd>${esc(student.phoneNumber || "—")}</dd></div>
          <div><dt>Doğum tarihi</dt><dd>${date(student.dateOfBirth)}</dd></div><div><dt>Uyruk</dt><dd>${esc(student.nationality || "—")}</dd></div>
          <div><dt>${t("students.charges")}</dt><dd>${number(student.chargeCount)}</dd></div><div><dt>${t("students.payments")}</dt><dd>${number(student.paymentCount)}</dd></div>
        </dl>
        <h3>${t("students.roomHistory")}</h3>
        ${assignments.length ? `<div class="table-wrap"><table><thead><tr><th>ODA / YATAK</th><th>BAŞLANGIÇ</th><th>BİTİŞ / DURUM</th></tr></thead><tbody>${assignments.join("")}</tbody></table></div>` : empty(t("students.noAssignments"), "")}
        <div class="form-actions"><button class="button button-secondary" type="button" data-close>${t("common.close")}</button>${isManager() && student.studentStatus !== "Departed" ? `<button class="button button-primary" type="button" data-detail-edit="${student.studentID}">Düzenle</button>` : ""}</div>
      </div>`;
    modal.querySelectorAll("[data-close]").forEach(button => button.addEventListener("click", () => modal.close()));
    modal.querySelector("[data-detail-edit]")?.addEventListener("click", event => {
      const studentId = Number(event.currentTarget.dataset.detailEdit);
      modal.close();
      openForm("student", studentId);
    });
    modal.showModal();
  } catch (error) {
    toast(error.message, true);
  }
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
    if (action === "profile") return loadView("profile");
  }
  const view = event.target.closest("[data-view]");
  if (view) return loadView(view.dataset.view);
  if (event.target.closest("[data-reload]")) return loadView(state.view);
  const studentPage = event.target.closest("[data-student-page]");
  if (studentPage) {
    state.studentPage = Number(studentPage.dataset.studentPage);
    return renderStudents();
  }
  const studentDetails = event.target.closest("[data-view-student]");
  if (studentDetails) return renderStudentDetails(Number(studentDetails.dataset.viewStudent));
  const open = event.target.closest("[data-open]");
  if (open) return openForm(open.dataset.open);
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

async function openForm(type, id = null, selectedRoles = []) {
  let reference = {};
  try {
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
  const options = (items, value, label, placeholder = "Seçin") => `<option value="">${esc(placeholder)}</option>${items.map(item => `<option value="${esc(item[value])}">${esc(typeof label === "function" ? label(item) : item[label])}</option>`).join("")}`;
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
  const select = (label, name, items, valueKey, labelKey, required = true, placeholder = "Seçin") => `<label>${esc(label)}<select name="${esc(name)}" ${required ? "required" : ""}>${options(items, valueKey, labelKey, placeholder)}</select></label>`;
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
      body = `<div class="form-grid">${select("Bina", "buildingID", refs.buildings.filter(x => x.isActive), "buildingID", "buildingName")}${field("Oda numarası", "roomNumber", "", "text", true, "maxlength=20")}${field("Kat", "floorNumber", "", "number")}${field("Oda türü", "roomType", "Standart", "text", true, "maxlength=30")}</div>`;
      break;
    case "bed":
      title = "Yatak ekle"; action = "bed-create";
      body = `<div class="form-grid">${select("Oda", "roomID", refs.rooms.filter(x => x.isActive), "roomID", x => `${x.buildingName} / ${x.roomNumber}`)}${field("Yatak numarası", "bedNumber", "", "text", true, "maxlength=20")}</div>`;
      break;
    case "assignment": {
      title = "Yatak ataması"; action = "assignment-create";
      const activeStudents = refs.students.filter(x => x.studentStatus === "Active");
      const freeBeds = refs.beds.filter(x => x.isActive && x.roomIsActive && x.buildingIsActive && !x.student);
      body = `<div class="form-grid">${select("Öğrenci", "studentID", activeStudents, "studentID", x => `${x.studentNumber} · ${personName(x)}`)}${select("Boş yatak", "bedID", freeBeds, "bedID", x => `${x.buildingName} / ${x.roomNumber} / ${x.bedNumber}`)}${field("Atama başlangıcı", "startDate", window.YurtDatePicker.todayDate(), "date", true)}<label class="span-2">Not<textarea name="assignmentNotes" maxlength="500" placeholder="İsteğe bağlı"></textarea></label></div><div class="inline-note" style="margin-top:12px">Aktif atama varsa aynı işlem eski yatağı seçilen tarihte kapatır ve yeni yatağı açar. Tarih aralığı [başlangıç, bitiş) olarak değerlendirilir.</div>`;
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
