// api.js — tiny fetch wrapper + auth-state helpers shared by every page.
const API = {
  base: '/api',

  token() {
    return localStorage.getItem('fs_token');
  },
  user() {
    try { return JSON.parse(localStorage.getItem('fs_user') || 'null'); }
    catch { return null; }
  },
  setSession(token, user) {
    localStorage.setItem('fs_token', token);
    localStorage.setItem('fs_user', JSON.stringify(user));
  },
  clearSession() {
    localStorage.removeItem('fs_token');
    localStorage.removeItem('fs_user');
  },

  async request(path, { method = 'GET', body } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    const token = this.token();
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(this.base + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    let data = null;
    try { data = await res.json(); } catch { /* no body */ }

    if (!res.ok) {
      const message = (data && data.error) || `Request failed (${res.status})`;
      throw new Error(message);
    }
    return data;
  },

  signup(payload) { return this.request('/auth/signup', { method: 'POST', body: payload }); },
  login(payload) { return this.request('/auth/login', { method: 'POST', body: payload }); },
  submitCheckin(payload) { return this.request('/checkins', { method: 'POST', body: payload }); },
  myCheckins() { return this.request('/checkins/me'); },
  alerts(status) { return this.request('/alerts' + (status ? `?status=${status}` : '')); },
  alertStats() { return this.request('/alerts/stats'); },
  updateAlert(id, payload) { return this.request(`/alerts/${id}`, { method: 'PATCH', body: payload }); },
};

// Redirect helper: bounce to the right dashboard, or to login if signed out.
function requireSession(role) {
  const user = API.user();
  if (!user || !API.token()) {
    window.location.href = '/index.html';
    return null;
  }
  if (role && user.role !== role) {
    window.location.href = user.role === 'coordinator' ? '/coordinator.html' : '/dashboard.html';
    return null;
  }
  return user;
}

function logout() {
  API.clearSession();
  window.location.href = '/index.html';
}
