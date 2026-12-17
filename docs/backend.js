import { supabaseUrl, supabasePublishableKey } from "./config.js";

const baseUrl = supabaseUrl.replace(/\/+$/, "");
const sessionKey = `hall-booking:${baseUrl}`;
export const configured = Boolean(baseUrl && supabasePublishableKey);

async function request(path, { method = "GET", body, token, prefer } = {}) {
  const headers = { apikey: supabasePublishableKey };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (prefer) headers.Prefer = prefer;

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw Object.assign(new Error("Supabase request failed"), {
      status: response.status,
      code: result?.code ?? result?.error_code,
    });
  }
  return result;
}

let session;
function saveSession(value) {
  session = value;
  if (value) sessionStorage.setItem(sessionKey, JSON.stringify(value));
  else sessionStorage.removeItem(sessionKey);
}

async function tokenGrant(type, body) {
  const result = await request(`/auth/v1/token?grant_type=${type}`, { method: "POST", body });
  return { ...result, expiresAt: Date.now() + result.expires_in * 1000 };
}

async function withSession(path, options) {
  if (Date.now() + 30000 >= session.expiresAt) {
    try {
      saveSession(await tokenGrant("refresh_token", { refresh_token: session.refresh_token }));
    } catch (error) {
      if ([400, 401, 403].includes(error.status)) saveSession(null);
      throw error;
    }
  }
  return request(path, { ...options, token: session.access_token });
}

export const live = {
  async login(email, password) {
    saveSession(await tokenGrant("password", { email, password }));
  },
  restore() {
    try {
      session = JSON.parse(sessionStorage.getItem(sessionKey));
      return Boolean(session?.access_token && session?.refresh_token);
    } catch {
      return false;
    }
  },
  clear() {
    saveSession(null);
  },
  async logout() {
    try {
      await withSession("/auth/v1/logout?scope=local", { method: "POST" });
    } finally {
      saveSession(null);
    }
  },
  list() {
    return withSession("/rest/v1/rpc/hall_list_bookings", { method: "POST", body: {} });
  },
  book(tableId, comment) {
    return withSession("/rest/v1/hall_bookings", {
      method: "POST",
      body: { table_id: tableId, comment: comment || null },
    });
  },
  async cancel(tableId, bookingId) {
    const rows = await withSession(
      `/rest/v1/hall_bookings?table_id=eq.${encodeURIComponent(tableId)}&id=eq.${encodeURIComponent(bookingId)}`,
      { method: "DELETE", prefer: "return=representation" },
    );
    return rows.length === 1;
  },
};

export function createDemo() {
  const rows = new Map();
  return {
    async list() { return [...rows.values()]; },
    async book(tableId, comment) {
      if (rows.has(tableId)) throw Object.assign(new Error(), { status: 409 });
      rows.set(tableId, { table_id: tableId, id: crypto.randomUUID(), comment });
    },
    async cancel(tableId, bookingId) {
      return rows.get(tableId)?.id === bookingId && rows.delete(tableId);
    },
  };
}
