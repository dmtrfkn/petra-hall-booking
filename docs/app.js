import { configured, createDemo, hasLink, live } from "./backend.js";

const fourCorners = ["nw", "ne", "sw", "se"];
const tables = [
  ["1", 90, 39, "round compact", fourCorners], ["2", 90, 49, "round compact", fourCorners],
  ["3", 90, 57, "", ["w"], "e"], ["3.1", 90, 65, "", ["w"], "e"],
  ["4", 90, 73, "", ["w"], "e"], ["4.1", 90, 81, "", ["w"], "e"],
  ["5", 90, 90, "round", [], "curve"],
  ["6", 82, 90], ["6.1", 74, 90], ["7", 66, 90], ["8", 58, 90],
  ["9", 50, 90], ["10", 42, 90], ["10.1", 34, 90],
  ["12", 32.5, 80, "diagonal", ["n", "s"]],
  ["12.1", 25, 79.3, "diagonal", ["n", "s"]],
  ["12.2", 17.5, 78.6, "diagonal", ["n", "s"]],
  ["12.3", 10, 78, "diagonal", ["n", "s"]],
  ...Array.from({ length: 7 }, (_, index) => [String(30 + index), 79, 8 + index * 4.1, "bar-seat", ["w"]]),
  ...Array.from({ length: 7 }, (_, index) => [String(37 + index), 90, 8 + index * 4.1, "bar-seat", ["e"]]),
].map(([id, x, y, shape = "", chairs = ["n"], bench = shape ? "" : "s"]) => (
  { id, x, y, shape, chairs, bench }
));
const tableById = new Map(tables.map((table) => [table.id, table]));
const chairPlural = new Intl.PluralRules("ru");

function describeSeats(table) {
  const count = table.chairs.length;
  const noun = { one: "стул", few: "стула", many: "стульев", other: "стула" }[chairPlural.select(count)];
  if (table.bench === "curve") return "Диван · 2 места";
  return `${count} ${noun}${table.bench ? " и диван" : ""}`;
}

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
let fresh = false;
let busy = false;

for (const { id, x, y, shape, chairs, bench } of tables) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = ["table", shape].filter(Boolean).join(" ");
  button.style.left = `${x}%`;
  button.style.top = `${y}%`;
  for (const direction of chairs) {
    const seat = document.createElement("span");
    seat.className = `seat seat-${direction}`;
    seat.setAttribute("aria-hidden", "true");
    button.append(seat);
  }
  if (bench) {
    const row = document.createElement("span");
    row.className = `bench bench-${bench}`;
    row.setAttribute("aria-hidden", "true");
    button.append(row);
  }
  const number = document.createElement("span");
  number.className = "table-number";
  number.textContent = id;
  button.append(number);
  button.addEventListener("click", () => selectTable(id, true));
  $("map").append(button);
  buttons.set(id, button);
  $("table-picker").add(new Option(`Стол ${id}`, id));
}

function selectTable(id, fromMap = false) {
  selected = id;
  $("notice").textContent = "";
  $("comment").value = drafts.get(id) ?? "";
  render();
  if (fromMap && matchMedia("(max-width: 880px)").matches) {
    $("table-picker").focus({ preventScroll: true });
    $("table-picker").scrollIntoView({ block: "center" });
  }
}

function render() {
  const booking = bookings.get(selected);
  $("table-picker").value = selected;
  $("map").dataset.unknown = String(!fresh && !bookings.size);
  $("free-count").textContent = fresh ? tables.length - bookings.size : "—";
  $("booked-count").textContent = fresh ? bookings.size : "—";
  for (const [id, button] of buttons) {
    const booked = bookings.has(id);
    button.dataset.booked = String(booked);
    button.setAttribute("aria-label", `Стол ${id}, ${describeSeats(tableById.get(id))}${fresh ? booked ? ", забронирован" : ", свободен" : ""}`);
    button.setAttribute("aria-pressed", String(selected === id));
  }

  $("selection").hidden = !selected;
  $("placeholder").hidden = Boolean(selected);
  $("table-heading").textContent = `Стол ${selected}`;
  $("table-seats").textContent = selected ? describeSeats(tableById.get(selected)) : "";
  $("table-state").textContent = fresh ? booking ? "Забронирован" : "Свободен" : "Статус уточняется";
  $("book-form").hidden = Boolean(booking) || !fresh;
  $("reservation").hidden = !booking;
  $("saved-comment").textContent = booking?.comment || "Без комментария";
  $("connection").textContent = api && api !== live ? "Демонстрационный режим" :
    fresh ? "" : "Ожидаем данные";
  for (const id of ["book", "cancel"]) $(id).disabled = busy || !fresh;
  for (const id of ["refresh", "logout"]) $(id).disabled = busy;
}

async function loadBookings() {
  const rows = await api.list();
  bookings = new Map(rows.filter((row) => tableById.has(row.table_id)).map((row) => [row.table_id, row]));
  fresh = true;
}

function returnToLogin(message = "") {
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

function loadFailed(error) {
  if (error.status === 401 || error.status === 403 || error.code === "42501") {
    returnToLogin("Эта ссылка больше не даёт доступ к залу. Откройте актуальную рабочую ссылку.");
    return;
  }
  fresh = false;
  $("notice").textContent = "Не удалось обновить зал. Повторите попытку.";
}

async function refresh() {
  if (!api || busy) return;
  busy = true;
  render();
  try {
    await loadBookings();
    if ($("notice").textContent.startsWith("Не удалось обновить зал.")) $("notice").textContent = "";
  } catch (error) {
    loadFailed(error);
  } finally {
    busy = false;
    if (api) render();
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
  busy = true;
  $("notice").textContent = "";
  render();
  try {
    $("notice").textContent = await action();
  } catch (error) {
    $("notice").textContent = error.status === 409
      ? "Этот стол уже забронировали."
      : "Операцию не удалось подтвердить. Проверяем состояние стола.";
  }
  try {
    await loadBookings();
  } catch (error) {
    loadFailed(error);
  } finally {
    busy = false;
    if (api) render();
  }
}

$("table-picker").addEventListener("change", (event) => selectTable(event.target.value));
$("comment").addEventListener("input", (event) => drafts.set(selected, event.target.value));
$("refresh").addEventListener("click", refresh);
$("zoom").addEventListener("click", () => {
  const enlarged = $("map").classList.toggle("enlarged");
  $("zoom").textContent = enlarged ? "Уместить" : "Увеличить";
  if (!enlarged) $("map-scroll").scrollLeft = 0;
});
$("book-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const id = selected;
  const comment = $("comment").value.trim();
  mutate(async () => {
    await api.book(id, comment);
    drafts.delete(id);
    if (selected === id) $("comment").value = "";
    return `Стол ${id} забронирован.`;
  });
});
$("cancel").addEventListener("click", () => {
  const id = selected;
  const booking = bookings.get(id);
  if (!booking) return;
  mutate(async () => await api.cancel(id, booking.id)
    ? `Бронь стола ${id} отменена.`
    : `Бронь стола ${id} уже изменилась.`);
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

setInterval(() => {
  if (api === live && document.visibilityState === "visible") refresh();
}, 5000);
document.addEventListener("visibilitychange", () => {
  if (api === live && document.visibilityState === "visible") refresh();
});
window.addEventListener("hashchange", () => location.reload());
