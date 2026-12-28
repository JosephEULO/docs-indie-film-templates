// Talking to the app's own Worker (/api) and, for Collective sign-in only, to the community site.
const KEY = 'ifc_prod_token';

export function getToken() { try { return localStorage.getItem(KEY); } catch { return null; } }
export function setToken(t) { try { t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY); } catch { /* private window */ } }

export class ApiError extends Error {
  constructor(status, data) { super(data?.error || data?.message || 'Something went wrong. Please try again.'); this.status = status; this.data = data; }
}

export async function api(method, path, body) {
  const token = getToken();
  const res = await fetch(path, {
    method,
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (data?.slow) { if (data.slow >= 400) throw new ApiError(data.slow, data.data); return data.data; }   // an answer that took its time carries its own status
  if (!res.ok) {
    if (res.status === 401 && token) setToken(null);
    throw new ApiError(res.status, data);
  }
  return data;
}

export const get = (p) => api('GET', p);
export const post = (p, b = {}) => api('POST', p, b);
export const patch = (p, b) => api('PATCH', p, b);
export const put = (p, b) => api('PUT', p, b);
export const del = (p) => api('DELETE', p);

/** The community site's own sign-in endpoints (emailed code, Google). Its token is handed to /api/auth/community once. */
export async function community(base, path, body) {
  const res = await fetch(base.replace(/\/$/, '') + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}
export const communityToken = (data) => data.token || data.accessToken || data.sessionToken || data.session?.token || null;
