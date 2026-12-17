async function parseResponse(response) {
  const contentType = response.headers.get("content-type") || "";
  const raw = await response.text();
  let data = {};
  if (contentType.includes("application/json")) {
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {}
  }

  if (!contentType.includes("application/json")) {
    const error = new Error(
      `API yanıtı geçersiz (${response.status}). Cloudflare Pages Functions deployment kontrol edilmeli.`,
    );
    error.status = response.status;
    throw error;
  }

  if (!response.ok) {
    const error = new Error(data.error || `Sunucu hatası (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
}

// Yerel geliştirme (wrangler pages dev) ve Cloudflare dal önizlemeleri
// (örn. yeni-tasarim.rehberlikmuhasebe.pages.dev) API'yi kendi origin'inden
// kullanır; aksi halde oturum çerezi gönderilemez. Canlı site ve Android
// uygulaması her zaman üretim API'sini kullanır.
const SAME_ORIGIN_API =
  typeof location !== "undefined" &&
  (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ||
    location.hostname.endsWith(".rehberlikmuhasebe.pages.dev"));
const API_ORIGIN = SAME_ORIGIN_API ? "" : "https://rehberlikmuhasebe.pages.dev";
const request = (url, options = {}) =>
  fetch(`${API_ORIGIN}${url}`, {
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      accept: "application/json",
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...(options.headers || {}),
    },
    ...options,
  }).then(parseResponse);

const AUTH_CACHE_MS = 15000;
let authCache = null;
let authCacheAt = 0;
let authInFlight = null;
const setAuthCache = (data) => {
  if (data && typeof data === "object") {
    authCache = {
      ...data,
      configured:
        data.configured ??
        (data.authenticated ? true : (authCache?.configured ?? false)),
    };
  } else authCache = null;
  authCacheAt = Date.now();
  return authCache ?? data;
};

export const getHealth = () => request("/api/health");
export const getAuthState = (fresh = false) => {
  if (!fresh && authCache && Date.now() - authCacheAt < AUTH_CACHE_MS)
    return Promise.resolve(authCache);
  if (!fresh && authInFlight) return authInFlight;
  authInFlight = request("/api/auth")
    .then(setAuthCache)
    .finally(() => {
      authInFlight = null;
    });
  return authInFlight;
};
export async function getAuthStateWithRetry() {
  let lastError;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      return await getAuthState(attempt > 0);
    } catch (error) {
      lastError = error;
      if (error?.status && error.status < 500 && error.status !== 408 && error.status !== 429) throw error;
      await new Promise((resolve) => setTimeout(resolve, 700 * (attempt + 1)));
    }
  }
  throw lastError || new Error("Sunucuya bağlanılamadı.");
}
export const setupPin = (pin) =>
  request("/api/auth", {
    method: "POST",
    body: JSON.stringify({ action: "setup", pin }),
  }).then(setAuthCache);
export const login = (pin) =>
  request("/api/auth", {
    method: "POST",
    body: JSON.stringify({ action: "login", pin }),
  }).then(setAuthCache);
export const logout = () =>
  request("/api/auth", {
    method: "POST",
    body: JSON.stringify({ action: "logout" }),
  }).then(setAuthCache);
export const changePin = (pin) =>
  request("/api/auth", {
    method: "POST",
    body: JSON.stringify({ action: "change-pin", pin }),
  }).then(setAuthCache);
export const logoutAllSessions = () =>
  request("/api/auth", {
    method: "POST",
    body: JSON.stringify({ action: "logout-all" }),
  }).then(setAuthCache);

export async function loadRecords(trash = false) {
  const data = await request(`/api/records${trash ? "?trash=1" : ""}`);
  return Array.isArray(data.records) ? data.records : [];
}
export async function createRecord(record) {
  const data = await request("/api/records", {
    method: "POST",
    body: JSON.stringify({ record }),
  });
  return data.records?.[0] || record;
}
export async function createRecords(records) {
  const data = await request("/api/records", {
    method: "POST",
    body: JSON.stringify({ records }),
  });
  return Array.isArray(data.records) ? data.records : records;
}
export const updateRecordStatus = (id, status) =>
  request("/api/records", {
    method: "PATCH",
    body: JSON.stringify({ id, status }),
  });
export async function updateRecord(record) {
  const data = await request("/api/records", {
    method: "PATCH",
    body: JSON.stringify({ record }),
  });
  return data.record || record;
}
export const deleteRecord = (id) =>
  request(`/api/records?id=${encodeURIComponent(id)}`, { method: "DELETE" });
export const permanentDeleteRecord = (id) =>
  request(`/api/records?id=${encodeURIComponent(id)}&permanent=1`, {
    method: "DELETE",
  });
export const permanentDeleteAllTrash = () =>
  request("/api/records?permanent=1&all=1", { method: "DELETE" });
export async function restoreRecord(id) {
  const data = await request("/api/records", {
    method: "PATCH",
    body: JSON.stringify({ action: "restore", id }),
  });
  return data.record;
}
export async function deleteRecords(ids) {
  const unique = [...new Set((ids || []).filter(Boolean))];
  for (let i = 0; i < unique.length; i += 12)
    await Promise.all(unique.slice(i, i + 12).map(deleteRecord));
  return unique;
}

export const loadSettings = () => request("/api/settings");
export const loadTaxProfile = () => request("/api/tax-profile").then((d) => d.profile || {});
export const saveTaxProfile = (profile) => request("/api/tax-profile", { method: "PUT", body: JSON.stringify({ profile }) }).then((d) => d.profile || {});
export const loadHomeCash = () => request('/api/home-cash');
export const saveHomeCash = (balances) => request('/api/home-cash',{method:'PUT',body:JSON.stringify({balances})});
export const loadCashMovements = () => request('/api/cash-movements').then(data=>data.movements||[]);
export const createCashMovement = (movement) => request('/api/cash-movements',{method:'POST',body:JSON.stringify(movement)}).then(data=>data.movement);
export const updateCashMovement = (movement) => request('/api/cash-movements',{method:'PATCH',body:JSON.stringify(movement)}).then(data=>data.movement);
export const deleteCashMovement = (id) => request(`/api/cash-movements?id=${encodeURIComponent(id)}`,{method:'DELETE'});
export const loadMonthClosings = () => request('/api/month-closings').then(data=>data.closings||[]);
export const saveMonthClosing = (closing) => request('/api/month-closings',{method:'POST',body:JSON.stringify(closing)}).then(data=>data.closing);
export const deleteMonthClosing = (id) => request(`/api/month-closings?id=${encodeURIComponent(id)}`,{method:'DELETE'});
export const saveRates = (rates) =>
  request("/api/settings", { method: "PUT", body: JSON.stringify({ rates }) });
export const refreshRates = () =>
  request("/api/rates-refresh", { method: "POST" });
export const loadBackups = () => request("/api/backups");
export const createBackup = (title = "Manuel yedek") =>
  request("/api/backups", {
    method: "POST",
    body: JSON.stringify({ action: "create", title }),
  });
export const restoreBackup = (id) =>
  request("/api/backups", {
    method: "POST",
    body: JSON.stringify({ action: "restore", id }),
  });
export const exportBackup = (id) =>
  request("/api/backups", {
    method: "POST",
    body: JSON.stringify({ action: "export", id }),
  });
export const deleteBackup = (id) =>
  request(`/api/backups?id=${encodeURIComponent(id)}`, { method: "DELETE" });
export const deleteAllBackups = () =>
  request("/api/backups?all=1", { method: "DELETE" });
export const loadHistory = (limit = 50) =>
  request(`/api/history?limit=${limit}`);
export const deleteHistory = (id) =>
  request(`/api/history?id=${encodeURIComponent(id)}`, { method: "DELETE" });
export const deleteAllHistory = () =>
  request("/api/history?all=1", { method: "DELETE" });

export async function loadEvents() {
  const data = await request("/api/events");
  return Array.isArray(data.events) ? data.events : [];
}

export async function loadSeasonArchives(id = "") {
  const query = id ? `?id=${encodeURIComponent(id)}` : "";
  return request(`/api/seasons${query}`);
}

export async function archiveSeason(payload) {
  return request("/api/seasons", {
    method: "POST",
    body: JSON.stringify({ action: "archive", ...payload }),
  });
}
export async function loadSeasonArchivesTrash() { return request('/api/seasons?trash=1'); }
export async function deleteSeasonArchive(id) { return request(`/api/seasons?id=${encodeURIComponent(id)}`, { method: 'DELETE' }); }
export async function permanentlyDeleteSeasonArchive(id) { return request(`/api/seasons?id=${encodeURIComponent(id)}&permanent=1`, { method: 'DELETE' }); }
export async function restoreSeasonArchive(id) { return request('/api/seasons', { method: 'POST', body: JSON.stringify({ action: 'restore-archive', id }) }); }
export async function restoreSeason(id) {
  return request("/api/seasons", {
    method: "POST",
    body: JSON.stringify({ action: "restore", id }),
  });
}
export async function createEvent(event) {
  const data = await request("/api/events", {
    method: "POST",
    body: JSON.stringify({ event }),
  });
  return data.event || event;
}
export async function updateEvent(event) {
  const data = await request("/api/events", {
    method: "PATCH",
    body: JSON.stringify({ event }),
  });
  return data.event || event;
}
export const deleteEvent = (id) =>
  request(`/api/events?id=${encodeURIComponent(id)}`, { method: "DELETE" });


