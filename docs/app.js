import { configured, createDemo, live } from "./backend.js";

const tables = [
  ["1", 90, 37, "round"], ["2", 90, 46, "round"],
  ["3", 90, 57], ["3.1", 90, 65], ["4", 90, 73],
  ["4.1", 90, 81], ["5", 90, 90, "round"],
  ["6", 82, 90], ["6.1", 74, 90], ["7", 66, 90], ["8", 58, 90],
  ["9", 50, 90], ["10", 42, 90], ["10.1", 34, 90],
  ["11", 55, 74, "round"],
  ["12", 25, 87], ["12.1", 18, 86], ["12.2", 11, 85], ["12.3", 4, 84],
  ...Array.from({ length: 7 }, (_, index) => [String(30 + index), 79, 8 + index * 4.1, "bar-seat"]),
];

const $ = (id) => document.getElementById(id);
const buttons = new Map();
const drafts = new Map();
let api;
let bookings = new Map();
let selected = "";
let fresh = false;
let busy = false;

for (const [id, x, y, shape] of tables) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = ["table", shape].filter(Boolean).join(" ");
  button.style.left = `${x}%`;
  button.style.top = `${y}%`;
  button.textContent = id;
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
  if (fromMap && matchMedia("(max-width: 800px)").matches) {
    $("table-picker").focus();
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
    button.setAttribute("aria-label", `Стол ${id}${fresh ? booked ? ", забронирован" : ", свободен" : ""}`);
    button.setAttribute("aria-pressed", String(selected === id));
  }

  $("selection").hidden = !selected;
  $("placeholder").hidden = Boolean(selected);
  $("table-heading").textContent = `Стол ${selected}`;
  $("table-state").textContent = fresh ? booking ? "Забронирован" : "Свободен" : "Статус уточняется";
  $("book-form").hidden = Boolean(booking) || !fresh;
  $("reservation").hidden = !booking;
  $("saved-comment").textContent = booking?.comment || "Без комментария";
  $("connection").textContent = api && api !== live ? "Демонстрационный режим" :
    fresh ? "Общее хранилище подключено" : "Ожидаем данные";
  for (const id of ["book", "cancel"]) $(id).disabled = busy || !fresh;
  for (const id of ["refresh", "logout"]) $(id).disabled = busy;
}

async function loadBookings() {
  const rows = await api.list();
  bookings = new Map(rows.map((row) => [row.table_id, row]));
  fresh = true;
}

function returnToLogin(message = "") {
  if (api === live) live.clear();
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
  $("login").reset();
  $("notice").textContent = "";
}

function loadFailed(error) {
  if (error.status === 401 || error.status === 403 || error.code === "42501" ||
      ["refresh_token_not_found", "refresh_token_already_used", "session_not_found"].includes(error.code)) {
    returnToLogin("Доступ к залу закрыт или сеанс закончился. Войдите снова.");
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
  $("logout").hidden = false;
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
$("logout").addEventListener("click", async () => {
  if (busy) return;
  busy = true;
  render();
  try {
    if (api === live) await live.logout();
  } catch {
    // Local session is cleared even when the network is unavailable.
  } finally {
    returnToLogin();
    busy = false;
  }
});
$("login").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector("button");
  if (!configured || submit.disabled) return;
  submit.disabled = true;
  $("auth-message").textContent = "";
  const fields = new FormData(form);
  try {
    await live.login(fields.get("email").trim(), fields.get("password"));
    form.reset();
    await openWorkspace(live);
  } catch (error) {
    live.clear();
    $("auth-message").textContent = [400, 401, 403].includes(error.status)
      ? "Проверьте электронную почту и пароль."
      : "Вход временно недоступен. Повторите попытку.";
  } finally {
    submit.disabled = false;
  }
});

if (configured) {
  if (live.restore()) openWorkspace(live);
} else {
  $("login").hidden = true;
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  $("auth-message").textContent = local
    ? "Демо позволяет проверить схему и кнопки. Брони доступны в этой вкладке до выхода."
    : "Подключение к общему хранилищу ещё не настроено.";
  $("demo").hidden = !local;
  $("demo").addEventListener("click", () => openWorkspace(createDemo()));
}

setInterval(() => {
  if (api === live && document.visibilityState === "visible") refresh();
}, 5000);
document.addEventListener("visibilitychange", () => {
  if (api === live && document.visibilityState === "visible") refresh();
});
