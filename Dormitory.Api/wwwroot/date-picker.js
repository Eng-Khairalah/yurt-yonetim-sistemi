(() => {
  "use strict";

  const locale = window.YurtI18n;
  const settings = locale.dateSettings;
  const localeTag = locale.localeTag;
  const numberFormat = new Intl.NumberFormat(localeTag, {
    useGrouping: false,
    numberingSystem: settings.numberingSystem
  });
  const twoDigitFormat = new Intl.NumberFormat(localeTag, {
    useGrouping: false,
    minimumIntegerDigits: 2,
    numberingSystem: settings.numberingSystem
  });
  const yearFormat = new Intl.NumberFormat(localeTag, {
    useGrouping: false,
    minimumIntegerDigits: 4,
    numberingSystem: settings.numberingSystem
  });
  const weekdayFormat = new Intl.DateTimeFormat(localeTag, {
    weekday: "short",
    calendar: "gregory",
    numberingSystem: settings.numberingSystem,
    timeZone: "UTC"
  });
  const monthFormat = new Intl.DateTimeFormat(localeTag, {
    month: "long",
    calendar: "gregory",
    numberingSystem: settings.numberingSystem,
    timeZone: "UTC"
  });
  const timeFormat = new Intl.DateTimeFormat(localeTag, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    calendar: "gregory",
    numberingSystem: settings.numberingSystem
  });

  const translate = key => locale.t("datePicker." + key);
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const localizeNumber = value => numberFormat.format(Number(value));
  const localizeTwoDigits = value => twoDigitFormat.format(Number(value));
  const pad = value => String(value).padStart(2, "0");
  const padYear = value => String(value).padStart(4, "0");

  function normalizeDigits(value) {
    return String(value ?? "")
      .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x06f0));
  }

  function utcDate(year, monthIndex, day) {
    const value = new Date(0);
    value.setUTCHours(0, 0, 0, 0);
    value.setUTCFullYear(year, monthIndex, day);
    return value;
  }

  function isValidDate(year, month, day) {
    if (!Number.isInteger(year) || year < 1 || year > 9999 ||
        !Number.isInteger(month) || month < 1 || month > 12 ||
        !Number.isInteger(day) || day < 1) return false;
    return utcDate(year, month - 1, day).getUTCDate() === day &&
      utcDate(year, month - 1, day).getUTCMonth() === month - 1 &&
      utcDate(year, month - 1, day).getUTCFullYear() === year;
  }

  function parseIsoDate(value) {
    const match = normalizeDigits(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;
    const parts = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
    return isValidDate(parts.year, parts.month, parts.day) ? parts : null;
  }

  function parseDisplayed(value, kind) {
    const text = normalizeDigits(value).trim();
    if (!text) return null;

    const isoDateTime = text.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2})?$/);
    const isoDate = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    let parts = null;

    if (isoDateTime && kind === "datetime-local") {
      parts = {
        year: Number(isoDateTime[1]), month: Number(isoDateTime[2]), day: Number(isoDateTime[3]),
        hour: Number(isoDateTime[4]), minute: Number(isoDateTime[5])
      };
    } else if (isoDate && kind === "date") {
      parts = { year: Number(isoDate[1]), month: Number(isoDate[2]), day: Number(isoDate[3]) };
    } else {
      const match = text.match(/^(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})(?:[ T](\d{1,2}):(\d{2}))?$/);
      if (!match) return null;

      const values = [match[1], match[2], match[3]];
      const mapped = {};
      settings.dateOrder.forEach((part, index) => { mapped[part] = Number(values[index]); });
      parts = { year: mapped.year, month: mapped.month, day: mapped.day };
      if (match[4] !== undefined) {
        parts.hour = Number(match[4]);
        parts.minute = Number(match[5]);
      }
      if ((kind === "date" && match[4] !== undefined) ||
          (kind === "datetime-local" && match[4] === undefined)) return null;
    }

    if (!parts || !isValidDate(parts.year, parts.month, parts.day)) return null;
    if (kind === "datetime-local" &&
        (!Number.isInteger(parts.hour) || parts.hour < 0 || parts.hour > 23 ||
         !Number.isInteger(parts.minute) || parts.minute < 0 || parts.minute > 59)) return null;
    return parts;
  }

  function formatDateParts(parts) {
    const values = {
      day: localizeTwoDigits(parts.day),
      month: localizeTwoDigits(parts.month),
      year: yearFormat.format(parts.year)
    };
    return settings.dateOrder.map(part => values[part]).join(settings.dateSeparator);
  }

  function formatDate(value) {
    if (value === null || value === undefined || value === "") return "—";
    let parts = null;
    if (value instanceof Date) {
      if (!Number.isNaN(value.getTime())) {
        parts = { year: value.getFullYear(), month: value.getMonth() + 1, day: value.getDate() };
      }
    } else if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      parts = parseIsoDate(value);
    } else {
      const date = new Date(value);
      if (!Number.isNaN(date.getTime())) {
        parts = { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
      }
    }
    return parts && isValidDate(parts.year, parts.month, parts.day) ? formatDateParts(parts) : "—";
  }

  function formatDateTime(value) {
    if (value === null || value === undefined || value === "") return "—";
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    const parts = { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
    return formatDateParts(parts) + " " + timeFormat.format(date);
  }

  function displayDate(value, kind) {
    if (value === null || value === undefined || value === "") return "";
    const displayed = parseDisplayed(value, kind);
    if (displayed) return formatDateParts(displayed) +
      (kind === "datetime-local" ? " " + localizeTwoDigits(displayed.hour) + ":" + localizeTwoDigits(displayed.minute) : "");

    if (kind === "date") {
      const parts = parseIsoDate(value);
      return parts ? formatDateParts(parts) : "";
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return formatDateParts({ year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() }) +
      " " + timeFormat.format(date);
  }

  function localDateTimeNow() {
    const now = new Date();
    return formatDateParts({ year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() }) +
      " " + localizeTwoDigits(now.getHours()) + ":" + localizeTwoDigits(now.getMinutes());
  }

  function todayDate() {
    const now = new Date();
    return padYear(now.getFullYear()) + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
  }

  function toApiValue(value, kind) {
    const parts = parseDisplayed(value, kind);
    if (!parts) return "";
    const isoDate = padYear(parts.year) + "-" + pad(parts.month) + "-" + pad(parts.day);
    return kind === "date" ? isoDate : isoDate + "T" + pad(parts.hour) + ":" + pad(parts.minute);
  }

  function localDateTimeToIso(value) {
    const parts = parseDisplayed(value, "datetime-local");
    if (!parts) return null;
    const date = new Date(0);
    date.setFullYear(parts.year, parts.month - 1, parts.day);
    date.setHours(parts.hour, parts.minute, 0, 0);
    if (date.getFullYear() !== parts.year || date.getMonth() !== parts.month - 1 ||
        date.getDate() !== parts.day || date.getHours() !== parts.hour || date.getMinutes() !== parts.minute) return null;
    return date.toISOString();
  }

  function inputValidationMessage(input) {
    if (!input.value.trim()) return input.required ? translate("required") : "";
    if (!parseDisplayed(input.value, input.dataset.dateKind)) {
      return input.dataset.dateKind === "datetime-local" ?
        translate("invalidDateTime") : translate("invalidDate");
    }
    return "";
  }

  function createField(label, name, value, kind, required, attributes) {
    const id = "date-" + name;
    const display = displayDate(value, kind);
    const placeholder = kind === "datetime-local" ?
      settings.dateTimePlaceholder : settings.datePlaceholder;
    const openLabel = translate("openCalendar");
    const calendarLabel = translate("calendarFor") + " " + label;
    return '<div class="date-field">' +
      '<label for="' + escapeHtml(id) + '">' + escapeHtml(label) + '</label>' +
      '<div class="date-picker-control" data-date-picker data-date-kind="' + escapeHtml(kind) + '">' +
      '<input id="' + escapeHtml(id) + '" class="date-picker-input" name="' + escapeHtml(name) +
      '" type="text" dir="ltr" lang="' + escapeHtml(locale.locale) + '" inputmode="numeric" autocomplete="off"' +
      ' placeholder="' + escapeHtml(placeholder) + '" value="' + escapeHtml(display) + '"' +
      ' data-date-input data-date-kind="' + escapeHtml(kind) + '" aria-label="' + escapeHtml(label) + '"' +
      ' aria-haspopup="dialog" aria-expanded="false"' + (required ? ' required' : '') + ' ' + (attributes || '') + '>' +
      '<button class="date-picker-trigger" type="button" data-date-open aria-label="' + escapeHtml(openLabel) +
      '" title="' + escapeHtml(openLabel) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="16" rx="2"></rect><path d="M7.5 3v4M16.5 3v4M3.5 9h17"></path></svg></button>' +
      '<div class="date-picker-popover" data-date-calendar role="dialog" aria-label="' + escapeHtml(calendarLabel) + '" hidden></div>' +
      '</div></div>';
  }

  function weekdayNames() {
    const firstDay = Number(settings.firstDay ?? 1);
    const monday = utcDate(2023, 0, 2);
    const mondayFirst = Array.from({ length: 7 }, (_, index) => {
      const day = new Date(monday.getTime() + index * 86400000);
      return weekdayFormat.format(day);
    });
    const mondayIndex = (firstDay + 6) % 7;
    return mondayFirst.slice(mondayIndex).concat(mondayFirst.slice(0, mondayIndex));
  }

  function monthTitle(year, monthIndex) {
    const month = monthFormat.format(utcDate(year, monthIndex, 1));
    const title = month.charAt(0).toLocaleUpperCase(localeTag) + month.slice(1);
    return title + " " + localizeNumber(year);
  }

  function isoDateParts(parts) {
    return padYear(parts.year) + "-" + pad(parts.month) + "-" + pad(parts.day);
  }

  function renderCalendar(wrapper) {
    const year = Number(wrapper.dataset.calendarYear);
    const monthIndex = Number(wrapper.dataset.calendarMonth);
    if (!Number.isInteger(year) || !Number.isInteger(monthIndex)) return;

    const input = wrapper.querySelector("[data-date-input]");
    const calendar = wrapper.querySelector("[data-date-calendar]");
    const selected = parseDisplayed(input.value, input.dataset.dateKind);
    const selectedIso = selected ? isoDateParts(selected) : "";
    const first = utcDate(year, monthIndex, 1);
    const offset = (first.getUTCDay() - Number(settings.firstDay ?? 1) + 7) % 7;
    const days = utcDate(year, monthIndex + 1, 0).getUTCDate();
    const weekdays = weekdayNames();
    const weekdayCells = weekdays.map(name =>
      '<span class="date-picker-weekday" role="columnheader">' + escapeHtml(name) + '</span>').join("");
    let dayCells = "";

    for (let index = 0; index < offset; index++) {
      dayCells += '<span class="date-picker-day-empty" aria-hidden="true"></span>';
    }
    for (let day = 1; day <= days; day++) {
      const parts = { year, month: monthIndex + 1, day };
      const iso = isoDateParts(parts);
      const selectedClass = iso === selectedIso ? " is-selected" : "";
      const todayClass = iso === todayDate() ? " is-today" : "";
      const accessibleDate = formatDateParts(parts);
      dayCells += '<button class="date-picker-day' + selectedClass + todayClass +
        '" type="button" role="gridcell" data-calendar-day="' + iso + '" aria-label="' +
        escapeHtml(accessibleDate) + '"' + (iso === selectedIso ? ' aria-pressed="true"' : '') + '>' +
        escapeHtml(localizeNumber(day)) + '</button>';
    }

    calendar.innerHTML =
      '<div class="date-picker-header">' +
      '<button class="date-picker-month-button" type="button" data-calendar-previous aria-label="' +
      escapeHtml(translate("previousMonth")) + '">‹</button>' +
      '<strong aria-live="polite">' + escapeHtml(monthTitle(year, monthIndex)) + '</strong>' +
      '<button class="date-picker-month-button" type="button" data-calendar-next aria-label="' +
      escapeHtml(translate("nextMonth")) + '">›</button></div>' +
      '<div class="date-picker-weekdays" role="row">' + weekdayCells + '</div>' +
      '<div class="date-picker-days" role="grid">' + dayCells + '</div>' +
      '<div class="date-picker-footer"><button type="button" data-calendar-today>' +
      escapeHtml(translate("today")) + '</button></div>';
  }

  function close(wrapper, returnFocus) {
    if (!wrapper) return;
    const input = wrapper.querySelector("[data-date-input]");
    const calendar = wrapper.querySelector("[data-date-calendar]");
    const trigger = wrapper.querySelector("[data-date-open]");
    calendar.hidden = true;
    calendar.removeAttribute("data-placement");
    input.setAttribute("aria-expanded", "false");
    wrapper.classList.remove("is-open");
    if (returnFocus) input.focus();
    if (trigger) trigger.setAttribute("aria-expanded", "false");
  }

  function open(wrapper) {
    const input = wrapper.querySelector("[data-date-input]");
    const calendar = wrapper.querySelector("[data-date-calendar]");
    const parsed = parseDisplayed(input.value, input.dataset.dateKind);
    const now = new Date();
    const year = parsed?.year ?? now.getFullYear();
    const month = (parsed?.month ?? now.getMonth() + 1) - 1;
    wrapper.dataset.calendarYear = String(year);
    wrapper.dataset.calendarMonth = String(month);
    renderCalendar(wrapper);
    calendar.hidden = false;
    wrapper.classList.add("is-open");
    input.setAttribute("aria-expanded", "true");
    wrapper.querySelector("[data-date-open]")?.setAttribute("aria-expanded", "true");
    calendar.removeAttribute("data-placement");
    const calendarBounds = calendar.getBoundingClientRect();
    const dialogBounds = wrapper.closest("dialog")?.getBoundingClientRect();
    const lowerEdge = Math.min(window.innerHeight, dialogBounds?.bottom ?? window.innerHeight);
    if (calendarBounds.bottom > lowerEdge - 8) calendar.setAttribute("data-placement", "top");
    const focusTarget = calendar.querySelector('[data-calendar-day="' + (parsed ? isoDateParts(parsed) : "") + '"]') ||
      calendar.querySelector("[data-calendar-day]");
    focusTarget?.focus({ preventScroll: true });
  }

  function changeMonth(wrapper, amount) {
    const next = utcDate(Number(wrapper.dataset.calendarYear), Number(wrapper.dataset.calendarMonth) + amount, 1);
    wrapper.dataset.calendarYear = String(next.getUTCFullYear());
    wrapper.dataset.calendarMonth = String(next.getUTCMonth());
    renderCalendar(wrapper);
    wrapper.querySelector("[data-date-calendar] [data-calendar-day]")?.focus({ preventScroll: true });
  }

  function setSelectedDate(wrapper, isoValue) {
    const input = wrapper.querySelector("[data-date-input]");
    const dateParts = parseIsoDate(isoValue);
    if (!dateParts) return;
    let value = dateParts;
    if (input.dataset.dateKind === "datetime-local") {
      const current = parseDisplayed(input.value, "datetime-local");
      value = { ...dateParts, hour: current?.hour ?? 0, minute: current?.minute ?? 0 };
      input.value = formatDateParts(value) + " " + localizeTwoDigits(value.hour) + ":" + localizeTwoDigits(value.minute);
    } else {
      input.value = formatDateParts(value);
    }
    input.dispatchEvent(new Event("input", { bubbles: true }));
    close(wrapper, true);
  }

  function handleRootClick(event) {
    const trigger = event.target.closest("[data-date-open]");
    if (trigger) {
      event.preventDefault();
      const wrapper = trigger.closest("[data-date-picker]");
      if (wrapper.querySelector("[data-date-calendar]").hidden) open(wrapper);
      else close(wrapper, false);
      return;
    }

    const previous = event.target.closest("[data-calendar-previous]");
    if (previous) { changeMonth(previous.closest("[data-date-picker]"), -1); return; }
    const next = event.target.closest("[data-calendar-next]");
    if (next) { changeMonth(next.closest("[data-date-picker]"), 1); return; }
    const day = event.target.closest("[data-calendar-day]");
    if (day) { setSelectedDate(day.closest("[data-date-picker]"), day.dataset.calendarDay); return; }
    const today = event.target.closest("[data-calendar-today]");
    if (today) {
      const now = new Date();
      setSelectedDate(today.closest("[data-date-picker]"),
        padYear(now.getFullYear()) + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate()));
    }
  }

  function handleRootInput(event) {
    const input = event.target.closest("[data-date-input]");
    if (!input) return;
    if (settings.numberingSystem === "latn") {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const normalized = normalizeDigits(input.value);
      if (normalized !== input.value) {
        input.value = normalized;
        if (start !== null && end !== null) input.setSelectionRange(start, end);
      }
    }
    input.setCustomValidity(inputValidationMessage(input));
  }

  function handleRootChange(event) {
    const input = event.target.closest("[data-date-input]");
    if (!input) return;
    const parts = parseDisplayed(input.value, input.dataset.dateKind);
    if (parts) {
      input.value = formatDateParts(parts) +
        (input.dataset.dateKind === "datetime-local" ?
          " " + localizeTwoDigits(parts.hour) + ":" + localizeTwoDigits(parts.minute) : "");
    }
    input.setCustomValidity(inputValidationMessage(input));
  }

  function handleOutsidePointer(event) {
    if (event.target.closest?.("[data-date-picker]")) return;
    document.querySelectorAll("[data-date-picker].is-open").forEach(wrapper => close(wrapper, false));
  }

  function attach(root) {
    if (!root) return;
    if (root.dataset.datePickerAttached !== "true") {
      root.dataset.datePickerAttached = "true";
      root.addEventListener("click", handleRootClick);
      root.addEventListener("input", handleRootInput);
      root.addEventListener("change", handleRootChange);
      document.addEventListener("pointerdown", handleOutsidePointer);
    }
    root.querySelectorAll("[data-date-input]").forEach(input => {
      const display = displayDate(input.value, input.dataset.dateKind);
      if (display) input.value = display;
      input.setCustomValidity(inputValidationMessage(input));
    });
  }

  function numberInput(value) {
    let text = normalizeDigits(value).trim().replace(/[٬\u00a0\u202f\s]/g, "");
    if (!text) return { empty: true, canonical: "", number: null };
    text = text.replace(/٫/g, ".");
    const hasComma = text.includes(",");
    const hasDot = text.includes(".");
    if (hasComma && hasDot) {
      if (text.lastIndexOf(",") > text.lastIndexOf(".")) {
        text = text.replace(/\./g, "").replace(",", ".");
      } else {
        text = text.replace(/,/g, "");
      }
    } else if (hasComma) {
      text = text.replace(",", ".");
    }
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return { error: translate("invalidNumber") };
    const number = Number(text);
    return Number.isFinite(number) ? { empty: false, canonical: text, number } : { error: translate("invalidNumber") };
  }

  window.YurtDatePicker = Object.freeze({
    attach,
    createField,
    date: formatDate,
    dateTime: formatDateTime,
    displayDate,
    inputValidationMessage,
    localDateTimeToIso,
    localDateTimeNow,
    normalizeDigits,
    numberInput,
    parseDisplayed,
    todayDate,
    toApiValue
  });
})();
