import { configured, createDemo, hasLink, live } from "./backend.js?v=seats";

const fourCorners = ["nw", "ne", "sw", "se"];
const tables = [
  ["1", 90, 39, "round compact", fourCorners], ["2", 90, 49, "round compact", fourCorners],
  ["3", 90, 57, "", ["w"], "e"], ["3.1", 90, 65, "", ["w"], "e"],
  ["4", 90, 73, "", ["w"], "e"], ["4.1", 90, 81, "", ["w"], "e"],
  ["5", 90, 90, "round", [], "curve"],
  ["6", 82, 90], ["6.1", 74, 90], ["7", 66, 90], ["8", 58, 90],
  ["9", 50, 90], ["10", 42, 90], ["10.1", 34, 90],
  ["12", 32.5, 77, "diagonal", ["n", "s"]],
  ["12.1", 25, 76.3, "diagonal", ["n", "s"]],
  ["12.2", 17.5, 75.6, "diagonal", ["n", "s"]],
  ["12.3", 10, 75, "diagonal", ["n", "s"]],
  ...Array.from({ length: 7 }, (_, index) => [String(30 + index), 79, 5.5 + index * 3.65, "bar-seat", ["w"]]),
  ...Array.from({ length: 8 }, (_, index) => [String(37 + index), 90, 5.5 + index * 3.65, "bar-seat", ["e"]]),
].map(([id, x, y, shape = "", chairs = ["n"], bench = shape ? "" : "s"]) => (
  { id, x, y, shape, chairs, bench }
));
const tableById = new Map(tables.map((table) => [table.id, table]));
function placesFor({ shape, chairs, bench }) {
  if (shape === "bar-seat") return [{ no: 0, label: "Место у бара", marker: `seat seat-${chairs[0]}` }];
  if (bench === "curve") return [
    { no: 1, label: "Диван 1", marker: "bench bench-curve bench-curve-first" },
    { no: 2, label: "Диван 2", marker: "bench bench-curve bench-curve-second" },
  ];
  const places = chairs.map((direction, index) => ({
    no: index + 1,
    label: chairs.length === 1 ? "Стул" : `Стул ${index + 1}`,
    marker: `seat seat-${direction}`,
  }));
  if (bench) places.push({ no: places.length + 1, label: "Диван", marker: `bench bench-${bench}` });
  return places;
}

const placesByTable = new Map(tables.map((table) => [table.id, placesFor(table)]));

const $ = (id) => document.getElementById(id);
const systemTheme = matchMedia("(prefers-color-scheme: dark)");
const themeKey = "petra-color-theme";
let theme = localStorage.getItem(themeKey);

function renderTheme() {
  const dark = theme ? theme === "dark" : systemTheme.matches;
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  $("theme").textContent = dark ? "Светлая тема" : "Тёмная тема";
}

$("theme").addEventListener("click", () => {
  theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem(themeKey, theme);
  renderTheme();
});
systemTheme.addEventListener("change", renderTheme);
renderTheme();

const buttons = new Map();
const drafts = new Map();
let api;
let bookings = new Map();
let selected = "";
let selectedSeat = 0;
let fresh = false;
let busy = false;
let backgroundRequest;

for (const { id, x, y, shape } of tables) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = ["table", shape].filter(Boolean).join(" ");
  button.style.left = `${x}%`;
  button.style.top = `${y}%`;
  for (const place of placesByTable.get(id)) {
    const marker = document.createElement("span");
    marker.className = place.marker;
    marker.dataset.seat = String(place.no);
    marker.setAttribute("aria-hidden", "true");
    button.append(marker);
  }
  const number = document.createElement("span");
  number.className = "table-number";
  number.textContent = id;
  button.append(number);
  button.addEventListener("click", (event) => {
    const marker = event.target.closest("[data-seat]");
    selectTable(id, true, marker ? Number(marker.dataset.seat) : undefined);
  });
  $("map").append(button);
  buttons.set(id, button);
  $("table-picker").add(new Option(`Стол ${id}`, id));
}

function bookingFor(id, seat) {
  const rows = bookings.get(id);
  return rows?.get(0) ?? rows?.get(seat);
}

function draftKey(id, seat) {
  return `${id}:${seat}`;
}

function selectTable(id, fromMap = false, seat = placesByTable.get(id)?.[0].no ?? 0) {
  selected = id;
  selectedSeat = seat;
  $("notice").textContent = "";
  $("comment").value = drafts.get(draftKey(id, seat)) ?? "";
  render();
  if (fromMap && matchMedia("(max-width: 880px)").matches) {
    const picker = placesByTable.get(id).length > 1 ? $("seat-picker") : $("table-picker");
    picker.focus({ preventScroll: true });
    picker.scrollIntoView({ block: "center" });
  }
}

function render() {
  const booking = bookingFor(selected, selectedSeat);
  $("table-picker").value = selected;
  $("map").dataset.unknown = String(!fresh && !bookings.size);
  let free = 0;
  let partial = 0;
  let full = 0;
  for (const [id, button] of buttons) {
    const places = placesByTable.get(id);
    let used = 0;
    for (const marker of button.querySelectorAll("[data-seat]")) {
      const occupied = Boolean(bookingFor(id, Number(marker.dataset.seat)));
      marker.dataset.occupied = String(occupied);
      if (occupied) used++;
    }
    const status = used === places.length ? "Забронирован" : used ? "Частично занят" : "Свободен";
    if (used === places.length) full++;
    else if (used) partial++;
    else free++;
    button.dataset.booked = String(used === places.length);
    button.dataset.partial = String(used > 0 && used < places.length);
    button.style.setProperty("--occupied-share", `${used / places.length * 100}%`);
    button.setAttribute("aria-label", `Стол ${id}${fresh ? `, ${status.toLowerCase()}` : ""}`);
    button.setAttribute("aria-pressed", String(selected === id));
  }
  $("free-count").textContent = fresh ? free : "—";
  $("partial-count").textContent = fresh ? partial : "—";
  $("booked-count").textContent = fresh ? full : "—";

  const places = placesByTable.get(selected) ?? [];
  const picker = $("seat-picker");
  $("seat-field").hidden = places.length < 2;
  const labels = places.map(({ no, label }) => {
    if (!fresh) return label;
    const occupied = bookingFor(selected, no);
    return `${label} · ${occupied ? "занято" : "свободно"}`;
  });
  const signature = JSON.stringify([selected, labels]);
  if (picker.dataset.options !== signature) {
    picker.replaceChildren(...places.map(({ no }, index) => new Option(labels[index], no)));
    picker.dataset.options = signature;
  }
  picker.value = selectedSeat;
  $("selection").hidden = !selected;
  $("placeholder").hidden = Boolean(selected);
  $("table-heading").textContent = `Стол ${selected}`;
  $("table-state").textContent = !fresh ? "Статус уточняется" : booking?.seat_no === 0 && places.length > 1
    ? "Забронирован весь стол" : booking ? "Забронировано" : "Свободно";
  $("book-form").hidden = Boolean(booking) || !fresh;
  $("reservation").hidden = !booking;
  $("saved-comment").textContent = booking?.comment || "Без комментария";
  $("connection").textContent = api && api !== live ? "Демонстрационный режим" :
    fresh ? "" : "Ожидаем данные";
  for (const id of ["book", "cancel"]) $(id).disabled = busy || !fresh;
  for (const id of ["refresh", "logout"]) $(id).disabled = busy;
}

function updateBookings(rows) {
  const byTable = new Map();
  for (const row of rows) {
    if (!tableById.has(row.table_id)) continue;
    if (!byTable.has(row.table_id)) byTable.set(row.table_id, new Map());
    byTable.get(row.table_id).set(row.seat_no ?? 0, row);
  }
  const changed = !fresh || byTable.size !== bookings.size || [...byTable].some(([id, seats]) => {
    const previous = bookings.get(id);
    return previous?.size !== seats.size || [...seats].some(([seat, row]) => {
      const old = previous.get(seat);
      return old?.id !== row.id || old?.comment !== row.comment;
    });
  });
  bookings = byTable;
  fresh = true;
  return changed;
}

function returnToLogin(message = "") {
  backgroundRequest = undefined;
  api = undefined;
  bookings.clear();
  drafts.clear();
  selected = "";
  fresh = false;
  $("workspace").hidden = true;
  $("auth").hidden = false;
  $("logout").hidden = true;
  $("connection").textContent = "";
  $("auth-message").textContent = message;
  $("notice").textContent = "";
}

function loadFailed(error, silent = false) {
  if (error.status === 401 || error.status === 403 || error.code === "42501") {
    returnToLogin("Эта ссылка больше не даёт доступ к залу. Откройте актуальную рабочую ссылку.");
    return;
  }
  if (silent) return;
  fresh = false;
  $("notice").textContent = "Не удалось обновить зал. Повторите попытку.";
}

async function refresh() {
  if (!api || busy) return;
  backgroundRequest = undefined;
  busy = true;
  render();
  try {
    updateBookings(await api.list());
    if ($("notice").textContent.startsWith("Не удалось обновить зал.")) $("notice").textContent = "";
  } catch (error) {
    loadFailed(error);
  } finally {
    busy = false;
    if (api) render();
  }
}

async function refreshInBackground() {
  if (api !== live || busy || backgroundRequest || document.visibilityState !== "visible") return;
  const request = live.list();
  backgroundRequest = request;
  try {
    const rows = await request;
    if (backgroundRequest !== request) return;
    if ($("notice").textContent.startsWith("Не удалось обновить зал.")) $("notice").textContent = "";
    if (updateBookings(rows)) render();
  } catch (error) {
    if (backgroundRequest === request) loadFailed(error, true);
  } finally {
    if (backgroundRequest === request) backgroundRequest = undefined;
  }
}

async function openWorkspace(backend) {
  api = backend;
  $("auth").hidden = true;
  $("workspace").hidden = false;
  $("logout").hidden = backend === live;
  $("comment").value = "";
  await refresh();
}

async function mutate(action) {
  if (!api || busy || !fresh) return;
  backgroundRequest = undefined;
  busy = true;
  $("notice").textContent = "";
  render();
  try {
    $("notice").textContent = await action();
  } catch (error) {
    $("notice").textContent = error.status === 409
      ? "Это место уже забронировали. Выберите другое."
      : "Операцию не удалось подтвердить. Проверяем состояние стола.";
  }
  try {
    updateBookings(await api.list());
  } catch (error) {
    loadFailed(error);
  } finally {
    busy = false;
    if (api) render();
  }
}

$("table-picker").addEventListener("change", (event) => selectTable(event.target.value));
$("seat-picker").addEventListener("change", (event) => selectTable(selected, false, Number(event.target.value)));
$("comment").addEventListener("input", (event) => drafts.set(draftKey(selected, selectedSeat), event.target.value));
$("refresh").addEventListener("click", refresh);
$("zoom").addEventListener("click", () => {
  const enlarged = $("map").classList.toggle("enlarged");
  $("zoom").textContent = enlarged ? "Уместить" : "Увеличить";
  if (!enlarged) $("map-scroll").scrollLeft = 0;
});
$("book-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const id = selected;
  const seat = selectedSeat;
  const comment = $("comment").value.trim();
  mutate(async () => {
    await api.book(id, seat, comment);
    drafts.delete(draftKey(id, seat));
    if (selected === id && selectedSeat === seat) $("comment").value = "";
    return "Место забронировано.";
  });
});
$("cancel").addEventListener("click", () => {
  const id = selected;
  const booking = bookingFor(id, selectedSeat);
  if (!booking) return;
  mutate(async () => await api.cancel(id, booking.id)
    ? "Бронь отменена."
    : "Бронь уже изменилась.");
});
$("logout").addEventListener("click", () => returnToLogin());

const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
if (configured && hasLink) {
  openWorkspace(live);
} else {
  $("auth-message").textContent = local
    ? "Демо позволяет проверить схему и кнопки. Брони доступны в этой вкладке до выхода."
    : "Откройте рабочую ссылку команды, чтобы перейти к плану зала.";
  $("demo").hidden = !local;
  $("demo").addEventListener("click", () => openWorkspace(createDemo()));
}

setInterval(refreshInBackground, 5000);
document.addEventListener("visibilitychange", refreshInBackground);
window.addEventListener("hashchange", () => location.reload());
