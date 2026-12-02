import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const appSource = await readFile(new URL("../../Dormitory.Api/wwwroot/app.js", import.meta.url), "utf8");
const htmlSource = await readFile(new URL("../../Dormitory.Api/wwwroot/index.html", import.meta.url), "utf8");

class FakeElement {
  constructor(dataset = {}) {
    this.dataset = dataset;
    this.hidden = false;
    this.textContent = "";
    this.innerHTML = "";
    this.attributes = new Map();
    const classes = new Set();
    this.classList = {
      toggle: (name, force) => force ? classes.add(name) : classes.delete(name),
      add: name => classes.add(name),
      remove: name => classes.delete(name),
      contains: name => classes.has(name)
    };
  }

  addEventListener() {}
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  removeAttribute(name) { this.attributes.delete(name); }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  scrollIntoView() {}
}

function createHarness() {
  const elements = new Map();
  const element = selector => {
    if (!elements.has(selector)) elements.set(selector, new FakeElement());
    return elements.get(selector);
  };
  const navButtons = ["dashboard", "buildings", "rooms", "beds", "students", "assignments", "departures", "finance", "operations", "reports", "staff", "users", "audit"]
    .map(view => new FakeElement({ view }));
  const location = { pathname: "/", search: "" };
  const historyEntries = ["/"];
  let historyIndex = 0;
  const setUrl = url => {
    const parsed = new URL(url, "http://localhost");
    location.pathname = parsed.pathname;
    location.search = parsed.search;
  };
  const history = {
    pushState(_state, _title, url) {
      const parsed = new URL(url, "http://localhost");
      historyEntries.splice(historyIndex + 1);
      historyEntries.push(`${parsed.pathname}${parsed.search}`);
      historyIndex = historyEntries.length - 1;
      setUrl(url);
    },
    replaceState(_state, _title, url) {
      const parsed = new URL(url, "http://localhost");
      historyEntries[historyIndex] = `${parsed.pathname}${parsed.search}`;
      setUrl(url);
    },
    go(delta) {
      historyIndex = Math.max(0, Math.min(historyEntries.length - 1, historyIndex + delta));
      setUrl(historyEntries[historyIndex]);
    }
  };
  const window = {
    location,
    history,
    document: null,
    YurtI18n: { localeTag: "tr-TR", dateSettings: { numberingSystem: "latn" }, t: key => key, observe() {} },
    YurtDatePicker: { date: value => String(value ?? ""), dateTime: value => String(value ?? ""), attach() {} },
    addEventListener() {}
  };
  const document = {
    title: "",
    documentElement: { lang: "tr", dir: "ltr" },
    querySelector: element,
    querySelectorAll: selector => selector === "#main-nav .nav-item[data-view]" ? navButtons : [],
    getElementById: id => element(`#${id}`),
    addEventListener() {},
    createElement: () => new FakeElement()
  };
  window.document = document;

  let fetchImpl = async () => response({});
  const context = vm.createContext({
    AbortController,
    URL,
    URLSearchParams,
    Intl,
    Number,
    String,
    Math,
    Date,
    Object,
    Array,
    Map,
    Set,
    document,
    window,
    fetch: (...args) => fetchImpl(...args),
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    console
  });
  const sourceWithoutAutoInit = appSource.replace(/\ninit\(\);\s*$/, "");
  const hooks = `
    globalThis.__appTest = {
      state, titles, navigate, loadView, restoreLocation, renderBreadcrumbs, api,
      setRenderer(view, renderer) {
        switch (view) {
          case "dashboard": renderDashboard = renderer; break;
          case "buildings": renderBuildings = renderer; break;
          case "rooms": renderRoomsDirectory = renderer; break;
          case "beds": renderBedsDirectory = renderer; break;
          case "students": renderStudents = renderer; break;
          case "assignments": renderAssignments = renderer; break;
          case "departures": renderDepartures = renderer; break;
          case "finance": renderFinance = renderer; break;
          case "operations": renderOperations = renderer; break;
          case "reports": renderReports = renderer; break;
          case "staff": renderStaff = renderer; break;
          case "users": renderUsers = renderer; break;
          case "audit": renderAudit = renderer; break;
          case "profile": renderProfile = renderer; break;
          case "building-detail": renderBuildingDetails = renderer; break;
          case "room-detail": renderRoomDetails = renderer; break;
          case "student-detail": renderStudentDetails = renderer; break;
        }
      },
      setLocation(url) { const parsed = new URL(url, "http://localhost"); window.location.pathname = parsed.pathname; window.location.search = parsed.search; },
      goHistory(delta) { window.history.go(delta); },
      getPage() { return page; },
      getTitleElement() { return currentPageTitle; },
      getNavButtons() { return document.querySelectorAll("#main-nav .nav-item[data-view]"); }
    };
  `;
  vm.runInContext(`${sourceWithoutAutoInit}\n${hooks}`, context, { filename: "app.js" });
  return {
    app: context.__appTest,
    document,
    window,
    setFetch: implementation => { fetchImpl = implementation; }
  };
}

function response(body, status = 200) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: name => name.toLowerCase() === "content-type" ? "application/json" : null },
    json: async () => body,
    text: async () => JSON.stringify(body)
  };
}

function installMarkerRenderers(app) {
  for (const view of ["dashboard", "buildings", "rooms", "beds", "students", "assignments", "departures", "finance", "operations", "reports", "staff", "users", "audit", "profile"]) {
    app.setRenderer(view, async () => { app.getPage().innerHTML = `rendered:${view}`; });
  }
}

test("navigation keeps the breadcrumb title node and opens independent module routes", async () => {
  assert.match(htmlSource, /data-view="rooms"[\s\S]*?<span>Odalar<\/span>/);
  assert.match(htmlSource, /data-view="beds"[\s\S]*?<span>Yataklar<\/span>/);
  const { app } = createHarness();
  installMarkerRenderers(app);
  app.state.user = { roles: ["Admin"] };
  const stableTitle = app.getTitleElement();

  for (const view of ["dashboard", "buildings", "rooms", "beds", "students", "assignments", "departures", "finance", "operations", "reports", "staff", "users", "audit", "profile"]) {
    await app.navigate(view);
    assert.equal(app.state.view, view);
    assert.equal(app.getPage().innerHTML, `rendered:${view}`);
    assert.equal(app.getTitleElement(), stableTitle);
    assert.equal(app.getTitleElement().textContent, app.titles[view]);
    if (view !== "profile") {
      const active = app.getNavButtons().filter(button => button.classList.contains("active"));
      assert.equal(active.length, 1, `${view} should activate one menu item`);
      assert.equal(active[0].dataset.view, view);
    }
  }
});

test("browser history restores routes and role checks still redirect restricted modules", async () => {
  const { app, window } = createHarness();
  installMarkerRenderers(app);
  app.state.user = { roles: ["Admin"] };
  await app.navigate("rooms");
  await app.navigate("beds");
  window.history.go(-1);
  app.restoreLocation();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.state.view, "rooms");
  assert.equal(app.getPage().innerHTML, "rendered:rooms");

  app.state.user = { roles: ["Accounting Staff"] };
  await app.navigate("assignments");
  assert.equal(app.state.view, "dashboard");
  assert.equal(window.location.search, "");
  await app.navigate("finance");
  assert.equal(app.state.view, "finance");
});

test("a late response from an earlier page cannot replace the current page", async () => {
  const { app, setFetch } = createHarness();
  app.state.user = { roles: ["Admin"] };
  let releaseSlowResponse;
  app.setRenderer("students", async () => {
    await app.api("/api/test-slow");
    app.getPage().innerHTML = "stale-students";
  });
  app.setRenderer("reports", async () => {
    await app.api("/api/test-fast");
    app.getPage().innerHTML = "current-reports";
  });
  setFetch(url => url === "/api/test-slow"
    ? new Promise(resolve => { releaseSlowResponse = () => resolve(response({ ok: true })); })
    : Promise.resolve(response({ ok: true })));

  const previousPage = app.navigate("students");
  assert.equal(typeof releaseSlowResponse, "function");
  await app.navigate("reports");
  releaseSlowResponse();
  await previousPage;
  assert.equal(app.getPage().innerHTML, "current-reports");
});

test("a direct room URL retains the selected building, room, and bed context", async () => {
  const { app } = createHarness();
  installMarkerRenderers(app);
  app.setRenderer("room-detail", async () => { app.getPage().innerHTML = "room-detail"; });
  app.state.user = { roles: ["Admin"] };
  app.setLocation("/?view=room-detail&building=4&room=10&bed=2");
  app.restoreLocation(false);
  await app.loadView(app.state.view, { syncHistory: false });
  assert.equal(app.state.view, "room-detail");
  assert.equal(app.state.buildingId, 4);
  assert.equal(app.state.roomId, 10);
  assert.equal(app.state.bedId, 2);
  assert.equal(app.getNavButtons().find(button => button.classList.contains("active")).dataset.view, "beds");
});

test("dashboard uses live summary indicators and role-aware module actions", async () => {
  const { app, setFetch } = createHarness();
  const summary = {
    totalStudents: 18, activeStudents: 16, totalBuildings: 2, totalRooms: 8, totalBeds: 32,
    activeBeds: 30, occupiedBeds: 19, availableBeds: 11, occupancyPercent: 63.3,
    financeAvailable: true, totalPayments: 12500, paymentCount: 7, outstandingBalance: 2300,
    overdueBalance: 900, recentRegistrations: [], recentMovements: [], recentOperations: [], hasOperationalData: true
  };
  const buildings = [{ buildingID: 1, buildingName: "Deneme Yurdu", addressLine: "Test adresi", isActive: true }];
  const rooms = [{ roomID: 10, buildingID: 1, roomNumber: "101", floorNumber: 1, roomType: "Standart", isActive: true, beds: [{ bedID: 2, bedNumber: "A", isActive: true, student: null }] }];
  setFetch(url => Promise.resolve(response(url === "/api/summary" ? summary : url === "/api/buildings/" ? buildings : rooms)));

  app.state.user = { roles: ["Admin"] };
  await app.navigate("dashboard");
  let html = app.getPage().innerHTML;
  for (const label of ["Toplam öğrenci", "Aktif öğrenci", "Bina", "Oda", "Toplam yatak", "Dolu yatak", "Boş yatak", "Genel doluluk"]) {
    assert.ok(html.includes(label), `missing dashboard indicator ${label}`);
  }
  assert.ok(html.includes("Yönetim merkezi"));
  assert.ok(html.includes("data-open=\"building\""));
  assert.ok(html.includes("data-open=\"payment\""));
  assert.ok(html.includes("data-open=\"movement\""));

  app.state.user = { roles: ["Accounting Staff"] };
  await app.navigate("dashboard");
  html = app.getPage().innerHTML;
  assert.ok(html.includes("data-open=\"payment\""));
  assert.ok(!html.includes("data-open=\"building\""));
  assert.ok(!html.includes("data-open=\"student\""));
  assert.ok(!html.includes("data-open=\"movement\""));
});

test("room and bed directories preserve the building-to-room-to-bed hierarchy", async () => {
  const { app, document } = createHarness();
  app.state.user = { roles: ["Admin"] };
  app.state.dormitoryCache = {
    buildings: [{ buildingID: 1, buildingName: "Deneme Yurdu", addressLine: "Test adresi", isActive: true }],
    rooms: [{ roomID: 10, buildingID: 1, roomNumber: "101", floorNumber: 1, roomType: "Standart", isActive: true, beds: [
      { bedID: 2, bedNumber: "A", isActive: true, student: null },
      { bedID: 3, bedNumber: "B", isActive: true, student: { studentID: 9, firstName: "Test", lastName: "Öğrenci", studentNumber: "T0009", startDate: null } }
    ] }]
  };

  await app.navigate("rooms");
  assert.ok(document.querySelector("#room-directory-grid").innerHTML.includes("data-open-room=\"10\""));
  await app.navigate("beds");
  const bedHtml = document.querySelector("#bed-directory-grid").innerHTML;
  assert.ok(bedHtml.includes("data-open-bed-room=\"2\""));
  assert.ok(bedHtml.includes("Test Öğrenci"));

  await app.navigate("room-detail", { buildingId: 1, roomId: 10, bedId: 2 });
  assert.ok(app.getPage().innerHTML.includes("is-selected"));
  assert.equal(app.getTitleElement().textContent, "Oda 101");
});
