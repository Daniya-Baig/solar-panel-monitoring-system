const API_BASE = '/api';
const WS_URL = `ws://${window.location.hostname}:3001`;

// ─── Token Management ───────────────────────────────────────────────────────────

function getToken() {
  return localStorage.getItem('solar_auth_token');
}

function setToken(token) {
  localStorage.setItem('solar_auth_token', token);
}

function removeToken() {
  localStorage.removeItem('solar_auth_token');
}

function getAuthHeaders() {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// ─── Auth API ───────────────────────────────────────────────────────────────────

export async function login(username, password) {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Login failed');
  setToken(data.token);
  return data;
}

export async function verifyToken() {
  const token = getToken();
  if (!token) return null;

  try {
    const res = await fetch(`${API_BASE}/auth/verify`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      removeToken();
      return null;
    }
    return await res.json();
  } catch {
    removeToken();
    return null;
  }
}

export function logout() {
  removeToken();
}

export { getToken };

// ─── Data API (Protected) ───────────────────────────────────────────────────────

export async function fetchPanels() {
  const res = await fetch(`${API_BASE}/panels`, { headers: getAuthHeaders() });
  if (res.status === 401) throw new Error('UNAUTHORIZED');
  if (!res.ok) throw new Error('Failed to fetch panels');
  return res.json();
}

export async function fetchPanelHistory(panelId, limit = 60) {
  const res = await fetch(`${API_BASE}/panels/${panelId}/history?limit=${limit}`, { headers: getAuthHeaders() });
  if (res.status === 401) throw new Error('UNAUTHORIZED');
  if (!res.ok) throw new Error('Failed to fetch panel history');
  return res.json();
}

export async function fetchSummary() {
  const res = await fetch(`${API_BASE}/metrics/summary`, { headers: getAuthHeaders() });
  if (res.status === 401) throw new Error('UNAUTHORIZED');
  if (!res.ok) throw new Error('Failed to fetch summary');
  return res.json();
}

export async function fetchHistorical(limit = 60) {
  const res = await fetch(`${API_BASE}/metrics/historical?limit=${limit}`, { headers: getAuthHeaders() });
  if (res.status === 401) throw new Error('UNAUTHORIZED');
  if (!res.ok) throw new Error('Failed to fetch historical data');
  return res.json();
}

export async function fetchAlerts(resolved) {
  let url = `${API_BASE}/alerts`;
  if (resolved !== undefined) url += `?resolved=${resolved}`;
  const res = await fetch(url, { headers: getAuthHeaders() });
  if (res.status === 401) throw new Error('UNAUTHORIZED');
  if (!res.ok) throw new Error('Failed to fetch alerts');
  return res.json();
}

export async function setWeather(weather) {
  const res = await fetch(`${API_BASE}/simulation/weather`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify({ weather }),
  });
  if (res.status === 401) throw new Error('UNAUTHORIZED');
  if (!res.ok) throw new Error('Failed to set weather');
  return res.json();
}

export async function triggerFault(panelId, faultType) {
  const res = await fetch(`${API_BASE}/simulation/fault`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify({ panelId, faultType }),
  });
  if (res.status === 401) throw new Error('UNAUTHORIZED');
  if (!res.ok) throw new Error('Failed to trigger fault');
  return res.json();
}

export async function fetchForecast() {
  const res = await fetch(`${API_BASE}/metrics/forecast`, { headers: getAuthHeaders() });
  if (res.status === 401) throw new Error('UNAUTHORIZED');
  if (!res.ok) throw new Error('Failed to fetch forecast');
  return res.json();
}

export async function fetchSettings() {
  const res = await fetch(`${API_BASE}/settings`, { headers: getAuthHeaders() });
  if (res.status === 401) throw new Error('UNAUTHORIZED');
  if (!res.ok) throw new Error('Failed to fetch settings');
  return res.json();
}

export async function updateSettings(settings) {
  const res = await fetch(`${API_BASE}/settings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(settings),
  });
  if (res.status === 401) throw new Error('UNAUTHORIZED');
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.error || 'Failed to update settings');
  }
  return res.json();
}

export function createWebSocket(onMessage) {
  let ws = null;
  let reconnectTimer = null;
  const token = getToken();

  function connect() {
    // Attach token as query parameter for WebSocket auth
    const url = token ? `${WS_URL}?token=${token}` : WS_URL;
    ws = new WebSocket(url);

    ws.onopen = () => {
      console.log('WebSocket connected');
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        onMessage(data);
      } catch (err) {
        console.error('WebSocket parse error:', err);
      }
    };

    ws.onclose = (event) => {
      if (event.code === 4001) {
        console.log('WebSocket auth failed — not reconnecting');
        return;
      }
      console.log('WebSocket disconnected, reconnecting in 3s...');
      reconnectTimer = setTimeout(connect, 3000);
    };

    ws.onerror = (err) => {
      console.error('WebSocket error:', err);
      ws.close();
    };
  }

  connect();

  return {
    close: () => {
      clearTimeout(reconnectTimer);
      if (ws) ws.close();
    },
  };
}
