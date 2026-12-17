import { supabaseUrl, supabasePublishableKey } from "./config.js";

const baseUrl = supabaseUrl.replace(/\/+$/, "");
const linkKey = new URLSearchParams(location.hash.slice(1)).get("key");
export const configured = Boolean(baseUrl && supabasePublishableKey);
export const hasLink = /^[\w-]{43}$/.test(linkKey ?? "");

async function rpc(name, payload = {}) {
  const response = await fetch(`${baseUrl}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: supabasePublishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ link_key: linkKey, ...payload }),
    signal: AbortSignal.timeout(10000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw Object.assign(new Error("Supabase request failed"), { status: response.status, code: result?.code });
  }
  return result;
}

export const live = {
  list() { return rpc("hall_link_list"); },
  book(tableId, seatNo, comment) {
    const payload = { target_table: tableId, note: comment };
    if (seatNo === 0) return rpc("hall_link_book", payload);
    return rpc("hall_link_book_seat", { ...payload, target_seat: seatNo });
  },
  cancel(tableId, bookingId) { return rpc("hall_link_cancel", { target_table: tableId, booking_id: bookingId }); },
};

export function createDemo() {
  const rows = new Map();
  return {
    async list() { return [...rows.values()]; },
    async book(tableId, seatNo, comment) {
      if ([...rows.values()].some((row) => row.table_id === tableId && row.seat_no === seatNo)) {
        throw Object.assign(new Error(), { status: 409 });
      }
      const id = crypto.randomUUID();
      rows.set(id, { table_id: tableId, seat_no: seatNo, id, comment });
    },
    async cancel(tableId, bookingId) {
      return rows.get(bookingId)?.table_id === tableId && rows.delete(bookingId);
    },
  };
}
